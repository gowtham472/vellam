package org.vellam.android.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.vellam.android.VellamApp
import org.vellam.android.core.GeoPoint
import org.vellam.android.core.SosFacts
import org.vellam.android.core.SosDepth
import org.vellam.android.data.ApiException
import org.vellam.android.data.Grid
import org.vellam.android.data.LocalSos
import org.vellam.android.data.PlaceView
import org.vellam.android.data.SavedPlace
import org.vellam.android.data.SendOutcome
import java.io.IOException

sealed interface PlaceState {
    data object NeedsLocation : PlaceState
    data object Loading : PlaceState
    /** `offlineSince` is set when the answer is the copy kept on the phone, not a fresh one. */
    data class Ready(val view: PlaceView, val offlineSince: Long? = null) : PlaceState
    data class Failed(val message: String) : PlaceState
}

data class UiState(
    val location: GeoPoint? = null,
    val place: PlaceState = PlaceState.NeedsLocation,
    val grid: Grid? = null,
    val gridOffline: Boolean = false,
    val form: SosFacts = SosFacts(depth = SosDepth.KNEE),
    val sending: Boolean = false,
    val lastOutcome: SendOutcome? = null,
    val requests: List<LocalSos> = emptyList(),
)

class AppViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application as VellamApp
    private val _state = MutableStateFlow(UiState(requests = app.sos.requests(), grid = app.store.grid(), gridOffline = app.store.grid() != null))
    val state: StateFlow<UiState> = _state.asStateFlow()

    fun onLocationPermission(granted: Boolean) {
        if (!granted) {
            _state.update { it.copy(place = PlaceState.Failed("Location is off. Vellam needs it to assess your street and to send an SOS.")) }
            return
        }
        refresh()
    }

    fun refresh() = viewModelScope.launch {
        _state.update { it.copy(place = PlaceState.Loading) }
        val point = app.device.location() ?: _state.value.location
        if (point == null) {
            _state.update { it.copy(place = PlaceState.Failed("No location fix yet. Step outside or near a window and try again.")) }
            return@launch
        }
        _state.update { it.copy(location = point) }
        loadPlace(point)
        loadGrid()
    }

    private suspend fun loadPlace(point: GeoPoint) {
        try {
            val view = app.api.assess(point.lat, point.lon)
            app.store.savePlace(SavedPlace(point.lat, point.lon, System.currentTimeMillis(), view))
            _state.update { it.copy(place = PlaceState.Ready(view)) }
        } catch (error: IOException) {
            // The answer last fetched for the nearest saved place, clearly marked as old.
            val saved = app.store.places().minByOrNull { (it.lat - point.lat) * (it.lat - point.lat) + (it.lon - point.lon) * (it.lon - point.lon) }
            _state.update {
                it.copy(
                    place = if (saved != null) PlaceState.Ready(saved.view, offlineSince = saved.savedAt)
                    else PlaceState.Failed(if (error is ApiException) error.message ?: "Server error" else "No network, and no saved answer for this place yet."),
                )
            }
        }
    }

    private suspend fun loadGrid() {
        try {
            val grid = app.api.grid()
            app.store.saveGrid(grid)
            _state.update { it.copy(grid = grid, gridOffline = false) }
        } catch (_: IOException) {
            _state.update { it.copy(gridOffline = it.grid != null) }
        }
    }

    fun updateForm(transform: (SosFacts) -> SosFacts) = _state.update { it.copy(form = transform(it.form)) }

    fun sendSos() = viewModelScope.launch {
        val facts = _state.value.form.copy(batteryPercent = app.device.batteryPercent())
        if (facts.problem() != null) return@launch
        _state.update { it.copy(sending = true) }
        val point = app.device.location() ?: _state.value.location
        if (point == null) {
            _state.update { it.copy(sending = false, lastOutcome = SendOutcome.Refused("No location fix. Call 112 and describe where you are.")) }
            return@launch
        }
        val outcome = app.sos.send(point, facts)
        _state.update { it.copy(sending = false, lastOutcome = outcome, requests = app.sos.requests(), location = point) }
    }

    fun refreshRequest(request: LocalSos) = viewModelScope.launch {
        runCatching { app.sos.refresh(request) }
        _state.update { it.copy(requests = app.sos.requests()) }
    }

    fun cancelRequest(request: LocalSos) = viewModelScope.launch {
        runCatching { app.sos.cancel(request) }
        _state.update { it.copy(requests = app.sos.requests()) }
    }

    fun retryQueued(request: LocalSos) = viewModelScope.launch {
        val outcome = app.sos.deliver(request)
        _state.update { it.copy(lastOutcome = outcome, requests = app.sos.requests()) }
    }

    fun smsIntent(request: LocalSos) = app.sos.smsIntent(request)

    fun smsCode(request: LocalSos) = app.sos.smsCode(request)

    fun meshIntent(request: LocalSos) = app.sos.meshIntent(request)
}
