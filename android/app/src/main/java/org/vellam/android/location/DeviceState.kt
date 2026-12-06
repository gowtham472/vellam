package org.vellam.android.location

import android.annotation.SuppressLint
import android.content.Context
import android.os.BatteryManager
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.suspendCancellableCoroutine
import org.vellam.android.core.GeoPoint
import kotlin.coroutines.resume

/**
 * Where the phone is and how much battery it has left. A fix comes from the fused provider
 * at high accuracy; when none arrives, the last known one is used, because a location a few
 * minutes old is far better than none in an SOS.
 */
class DeviceState(private val context: Context) {
    private val fused = LocationServices.getFusedLocationProviderClient(context)

    /** Call only after the location permission is granted. */
    @SuppressLint("MissingPermission")
    suspend fun location(): GeoPoint? {
        val current = suspendCancellableCoroutine { continuation ->
            val cancel = CancellationTokenSource()
            fused.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cancel.token)
                .addOnSuccessListener { continuation.resume(it?.let { l -> GeoPoint(l.latitude, l.longitude) }) }
                .addOnFailureListener { continuation.resume(null) }
            continuation.invokeOnCancellation { cancel.cancel() }
        }
        if (current != null) return current
        return suspendCancellableCoroutine { continuation ->
            fused.lastLocation
                .addOnSuccessListener { continuation.resume(it?.let { l -> GeoPoint(l.latitude, l.longitude) }) }
                .addOnFailureListener { continuation.resume(null) }
        }
    }

    fun batteryPercent(): Int? {
        val manager = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager ?: return null
        return manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).takeIf { it in 0..100 }
    }
}
