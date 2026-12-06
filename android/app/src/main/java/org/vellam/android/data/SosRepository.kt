package org.vellam.android.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import org.vellam.android.BuildConfig
import org.vellam.android.core.GeoPoint
import org.vellam.android.core.SosFacts
import org.vellam.android.core.SosMessage
import org.vellam.android.core.formatSosCode
import org.vellam.android.work.SosSyncWorker
import java.io.IOException
import java.util.UUID
import java.util.concurrent.TimeUnit

sealed interface SendOutcome {
    /** The server has it. */
    data class Delivered(val request: LocalSos) : SendOutcome

    /** No network: kept on the phone and sent automatically when a network returns. The SMS path is offered. */
    data class Queued(val request: LocalSos, val smsCode: String) : SendOutcome

    /** The server refused it, for a reason the sender should read. */
    data class Refused(val message: String) : SendOutcome
}

/**
 * The SOS send path, in the order the channels degrade:
 *
 *   1. write to the phone           never lost, whatever happens next
 *   2. POST /sos                    if any network works
 *   3. queue with WorkManager       retried with backoff whenever a network appears,
 *                                   surviving app restarts and reboots
 *   4. SMS with the compact code    offered at once when 2 fails, because SMS often works
 *                                   when data does not. The phone's own SMS app sends it,
 *                                   so the app needs no SMS permission (which Play restricts).
 *
 * The id is made here, so the server recognises the same request arriving by API, by SMS
 * and from the queue as one.
 */
class SosRepository(private val context: Context, private val api: ApiClient, private val store: OfflineStore) {

    companion object {
        /** The Meshtastic Android app's package. */
        const val MESHTASTIC_PACKAGE = "com.geeksville.mesh"
        const val FALLBACK = "org.vellam.android.FALLBACK"
    }

    fun requests(): List<LocalSos> = store.sosRequests()

    suspend fun send(point: GeoPoint, facts: SosFacts): SendOutcome {
        val request = LocalSos(UUID.randomUUID().toString(), point.lat, point.lon, facts, System.currentTimeMillis())
        store.saveSos(request)
        return deliver(request)
    }

    suspend fun deliver(request: LocalSos): SendOutcome = try {
        val receipt = api.sendSos(SosRequestBody.of(request.id, request.lat, request.lon, request.facts, request.token))
        val delivered = request.copy(token = receipt.token ?: request.token, receipt = receipt)
        store.saveSos(delivered)
        SendOutcome.Delivered(delivered)
    } catch (error: ApiException) {
        if (error.status in 500..599 || error.status == 429) queue(request) else SendOutcome.Refused(error.message ?: "Refused")
    } catch (error: IOException) {
        queue(request)
    }

    suspend fun refresh(request: LocalSos): LocalSos {
        val token = request.token ?: return request
        val receipt = api.sosStatus(request.id, token)
        return request.copy(receipt = receipt).also(store::saveSos)
    }

    suspend fun cancel(request: LocalSos): LocalSos {
        val token = request.token ?: return request
        return request.copy(receipt = api.cancelSos(request.id, token)).also(store::saveSos)
    }

    fun smsCode(request: LocalSos): String = formatSosCode(SosMessage(request.id, GeoPoint(request.lat, request.lon), request.facts))

    /** Opens the phone's SMS app with the code filled in, or null when no gateway number is configured. */
    fun smsIntent(request: LocalSos): Intent? {
        if (BuildConfig.SMS_NUMBER.isBlank()) return null
        return Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:${BuildConfig.SMS_NUMBER}")).putExtra("sms_body", smsCode(request))
    }

    /**
     * Hands the code to the Meshtastic app, which sends it through the LoRa radio paired to
     * this phone. The mesh carries it to a Vellam gateway (gateway/), which answers over the
     * radio. Falls back to the share sheet when Meshtastic is not installed.
     */
    fun meshIntent(request: LocalSos): Intent {
        val share = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, smsCode(request))
        return Intent(share).setPackage(MESHTASTIC_PACKAGE).also { it.putExtra(FALLBACK, Intent.createChooser(share, "Send SOS code with")) }
    }

    private fun queue(request: LocalSos): SendOutcome {
        val work = OneTimeWorkRequestBuilder<SosSyncWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(SosSyncWorker.NAME, ExistingWorkPolicy.REPLACE, work)
        return SendOutcome.Queued(request, smsCode(request))
    }
}
