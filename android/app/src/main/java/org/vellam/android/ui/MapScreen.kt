package org.vellam.android.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.expressions.Expression
import org.maplibre.android.style.layers.FillLayer
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.sources.GeoJsonSource
import org.vellam.android.core.GeoPoint
import org.vellam.android.data.Grid
import org.vellam.android.data.Level

/** OpenFreeMap: open vector tiles with no per-load billing, the same base the web app uses. */
private const val STYLE_URL = "https://tiles.openfreemap.org/styles/liberty"
private const val GRID_SOURCE = "vellam-grid"
private const val GRID_LAYER = "vellam-grid-fill"
private val CHENNAI = GeoPoint(13.05, 80.22)

/**
 * The city grid over a tilted vector map. Each cell is a square coloured by its level for
 * the next 48 hours. The grid comes from one cached request (GET /grid) and is kept on the
 * phone, so the map still shows the last grid without a network; base tiles the phone has
 * not seen are blank offline until offline regions are added (docs, "Offline maps").
 */
@Composable
fun MapScreen(grid: Grid?, gridOffline: Boolean, location: GeoPoint?) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val mapView = remember { MapView(context).apply { onCreate(null) } }
    var style by remember { mutableStateOf<Style?>(null) }

    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> mapView.onStart()
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                Lifecycle.Event.ON_STOP -> mapView.onStop()
                Lifecycle.Event.ON_DESTROY -> mapView.onDestroy()
                else -> Unit
            }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(mapView) {
        mapView.getMapAsync { map: MapLibreMap ->
            val centre = location ?: CHENNAI
            map.cameraPosition = CameraPosition.Builder().target(LatLng(centre.lat, centre.lon)).zoom(12.0).tilt(45.0).build()
            map.setStyle(Style.Builder().fromUri(STYLE_URL)) { loaded ->
                loaded.addSource(GeoJsonSource(GRID_SOURCE, "{\"type\":\"FeatureCollection\",\"features\":[]}"))
                // Below the base style's 3D buildings when there are any, so buildings stand on the colour.
                val layer = FillLayer(GRID_LAYER, GRID_SOURCE).withProperties(
                    PropertyFactory.fillColor(Expression.get("colour")),
                    PropertyFactory.fillOpacity(0.38f),
                )
                if (loaded.getLayer("building-3d") != null) loaded.addLayerBelow(layer, "building-3d") else loaded.addLayer(layer)
                style = loaded
            }
        }
    }

    LaunchedEffect(style, grid) {
        val loaded = style ?: return@LaunchedEffect
        (loaded.getSource(GRID_SOURCE) as? GeoJsonSource)?.setGeoJson(grid?.let(::gridGeoJson) ?: "{\"type\":\"FeatureCollection\",\"features\":[]}")
    }

    Box(Modifier.fillMaxSize()) {
        AndroidView(factory = { mapView }, modifier = Modifier.fillMaxSize())
        when {
            grid == null -> Box(Modifier.align(Alignment.TopCenter).padding(12.dp)) { Notice("The city grid is not available yet.") }
            gridOffline || grid.stale -> Box(Modifier.align(Alignment.TopCenter).padding(12.dp)) {
                Notice("Showing the grid from ${grid.generatedAt.take(16).replace('T', ' ')} UTC. It may be out of date.")
            }
        }
    }
}

private fun hex(level: Level): String = when (level) {
    Level.LOW -> "#2E7D32"
    Level.WATCH -> "#F9A825"
    Level.HIGH -> "#EF6C00"
    Level.SEVERE -> "#C62828"
}

/** Squares centred on each cell, built as a string: a few hundred features need no geometry library. */
internal fun gridGeoJson(grid: Grid): String {
    val half = grid.stepDegrees / 2
    val features = grid.cells.joinToString(",") { cell ->
        val w = cell.lon - half
        val e = cell.lon + half
        val s = cell.lat - half
        val n = cell.lat + half
        "{\"type\":\"Feature\",\"properties\":{\"colour\":\"${hex(cell.level)}\",\"level\":\"${cell.level}\"}," +
            "\"geometry\":{\"type\":\"Polygon\",\"coordinates\":[[[${w},${s}],[${e},${s}],[${e},${n}],[${w},${n}],[${w},${s}]]]}}"
    }
    return "{\"type\":\"FeatureCollection\",\"features\":[$features]}"
}
