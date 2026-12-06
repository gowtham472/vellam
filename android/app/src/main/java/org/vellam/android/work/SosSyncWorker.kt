package org.vellam.android.work

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import org.vellam.android.VellamApp
import org.vellam.android.data.SendOutcome

/**
 * Sends every SOS still waiting on this phone once a network is back. Runs under a
 * network constraint with exponential backoff, and WorkManager keeps it across app kills
 * and reboots. A request already delivered by SMS is recognised by the server by its id.
 */
class SosSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val sos = (applicationContext as VellamApp).sos
        val waiting = sos.requests().filterNot { it.delivered }
        var retry = false
        for (request in waiting) {
            if (sos.deliver(request) is SendOutcome.Queued) retry = true
        }
        return if (retry) Result.retry() else Result.success()
    }

    companion object {
        const val NAME = "vellam-sos-sync"
    }
}
