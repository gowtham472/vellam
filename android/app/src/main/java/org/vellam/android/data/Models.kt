package org.vellam.android.data

import kotlinx.serialization.Serializable
import org.vellam.android.core.SosFacts

/**
 * The parts of the engine's responses the app reads. Field names match the engine's types
 * (engine/src/core/types.ts); unknown fields are ignored, so the engine can add fields
 * without breaking installed apps.
 */
@Serializable
enum class Level { LOW, WATCH, HIGH, SEVERE }

@Serializable
data class Evidence(val source: String, val statement: String, val link: String? = null)

@Serializable
data class RainWindow(
    val start: String,
    val end: String,
    val rainMm: Double,
    val trailing24hMm: Double,
    val burst3hMm: Double = 0.0,
    val rainClass: String,
    val level: Level,
    val burst: Boolean = false,
    val tideLocked: Boolean = false,
)

@Serializable
data class LevelChances(val WATCH: Double, val HIGH: Double, val SEVERE: Double)

@Serializable
data class Outlook(val model: String, val members: Int, val overall: LevelChances)

@Serializable
data class DataQuality(val forecast: String, val forecastFetchedAt: String? = null, val missing: List<String> = emptyList())

@Serializable
data class Factor(val id: String, val title: String, val weight: Int)

@Serializable
data class Assessment(
    val from: String,
    val basis: String,
    val level: Level,
    val windows: List<RainWindow>,
    val factors: List<Factor> = emptyList(),
    val evidence: List<Evidence>,
    val mapped: Boolean,
    val outlook: Outlook? = null,
    val quality: DataQuality? = null,
    val raisedByReports: Boolean = false,
)

@Serializable
data class Guidance(val headline: String, val actions: List<String>)

@Serializable
data class Helpline(val number: String, val en: String)

@Serializable
data class PlaceView(val assessment: Assessment, val guidance: Guidance, val helplines: List<Helpline>)

@Serializable
data class GridCell(val lat: Double, val lon: Double, val level: Level, val timeline: List<Level>)

@Serializable
data class Grid(
    val from: String,
    val generatedAt: String,
    val stepDegrees: Double,
    val windowStarts: List<String>,
    val cells: List<GridCell>,
    val stale: Boolean = false,
)

@Serializable
data class SosReceipt(
    val id: String,
    val priority: String,
    val priorityLabel: String,
    val status: String,
    val updatedAt: String,
    val revision: Int,
    val note: String? = null,
    val token: String? = null,
)

/** Body of POST /sos: the facts flattened next to the id and place, as the engine reads them. */
@Serializable
data class SosRequestBody(
    val id: String,
    val lat: Double,
    val lon: Double,
    val depth: String,
    val rising: Boolean,
    val people: Int,
    val children: Int,
    val elderly: Int,
    val disabled: Int,
    val medical: Boolean,
    val injured: Boolean,
    val canMoveUp: Boolean,
    val batteryPercent: Int? = null,
    val token: String? = null,
    val relayed: Boolean = false,
) {
    companion object {
        fun of(id: String, lat: Double, lon: Double, facts: SosFacts, token: String? = null) = SosRequestBody(
            id = id, lat = lat, lon = lon, depth = facts.depth.name, rising = facts.rising, people = facts.people,
            children = facts.children, elderly = facts.elderly, disabled = facts.disabled, medical = facts.medical,
            injured = facts.injured, canMoveUp = facts.canMoveUp, batteryPercent = facts.batteryPercent, token = token,
        )
    }
}

@Serializable
data class CancelBody(val token: String)

@Serializable
data class ApiMessage(val message: String)
