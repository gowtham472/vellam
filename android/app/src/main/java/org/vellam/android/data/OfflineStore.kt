package org.vellam.android.data

import android.content.Context
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import org.vellam.android.core.SosFacts
import java.io.File

/** An SOS this phone made: kept until the server has it, then kept with its token to follow it. */
@Serializable
data class LocalSos(
    val id: String,
    val lat: Double,
    val lon: Double,
    val facts: SosFacts,
    val createdAt: Long,
    /** Set once the server accepted it. */
    val token: String? = null,
    val receipt: SosReceipt? = null,
) {
    val delivered: Boolean get() = token != null
}

@Serializable
data class SavedPlace(val lat: Double, val lon: Double, val savedAt: Long, val view: PlaceView)

/**
 * What the app keeps on the phone, as small JSON files written atomically (write a temporary
 * file, then rename), so a battery dying mid-write never leaves a half file.
 *
 * Kept: the last few assessments (so the answer opens without a network), the last grid,
 * and this phone's SOS requests. A request is the one thing that must never be lost, so it
 * is written here before any attempt to send it.
 */
class OfflineStore(context: Context) {
    private val dir = File(context.filesDir, "vellam").apply { mkdirs() }
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val lock = Any()

    fun sosRequests(): List<LocalSos> = read("sos.json", ListSerializer(LocalSos.serializer())) ?: emptyList()

    fun saveSos(request: LocalSos) = synchronized(lock) {
        val others = sosRequests().filterNot { it.id == request.id }
        write("sos.json", ListSerializer(LocalSos.serializer()), (others + request).sortedByDescending { it.createdAt }.take(20))
    }

    fun places(): List<SavedPlace> = read("places.json", ListSerializer(SavedPlace.serializer())) ?: emptyList()

    fun savePlace(place: SavedPlace) = synchronized(lock) {
        val others = places().filterNot { same(it, place) }
        write("places.json", ListSerializer(SavedPlace.serializer()), (listOf(place) + others).take(KEEP_PLACES))
    }

    fun grid(): Grid? = read("grid.json", Grid.serializer())

    fun saveGrid(grid: Grid) = synchronized(lock) { write("grid.json", Grid.serializer(), grid) }

    private fun same(a: SavedPlace, b: SavedPlace) = "%.4f,%.4f".format(a.lat, a.lon) == "%.4f,%.4f".format(b.lat, b.lon)

    private fun <T> read(name: String, serializer: kotlinx.serialization.KSerializer<T>): T? =
        runCatching { json.decodeFromString(serializer, File(dir, name).readText()) }.getOrNull()

    private fun <T> write(name: String, serializer: kotlinx.serialization.KSerializer<T>, value: T) {
        val target = File(dir, name)
        val temporary = File(dir, "$name.tmp")
        temporary.writeText(json.encodeToString(serializer, value))
        if (!temporary.renameTo(target)) {
            target.delete()
            temporary.renameTo(target)
        }
    }

    companion object {
        const val KEEP_PLACES = 5
    }
}
