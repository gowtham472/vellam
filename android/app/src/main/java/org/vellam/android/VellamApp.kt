package org.vellam.android

import android.app.Application
import org.maplibre.android.MapLibre
import org.vellam.android.data.ApiClient
import org.vellam.android.data.OfflineStore
import org.vellam.android.data.SosRepository
import org.vellam.android.location.DeviceState

/** Holds the app's single instances. Small enough that a DI framework would cost more than it saves. */
class VellamApp : Application() {
    lateinit var api: ApiClient
        private set
    lateinit var store: OfflineStore
        private set
    lateinit var sos: SosRepository
        private set
    lateinit var device: DeviceState
        private set

    override fun onCreate() {
        super.onCreate()
        MapLibre.getInstance(this)
        api = ApiClient(BuildConfig.API_URL)
        store = OfflineStore(this)
        sos = SosRepository(this, api, store)
        device = DeviceState(this)
    }
}
