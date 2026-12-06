package org.vellam.android.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** The server answered, with a status the caller should act on. */
class ApiException(val status: Int, message: String) : IOException(message)

/**
 * A small client over HttpURLConnection: five endpoints do not justify an HTTP library, and
 * every dependency is a download on a weak connection and a supply-chain risk.
 *
 * Timeouts are short on purpose. In a flood a hanging request is worse than a failed one:
 * the app falls back to its offline copy or the SMS path instead of spinning.
 */
class ApiClient(private val baseUrl: String) {
    val json = Json { ignoreUnknownKeys = true; explicitNulls = false; encodeDefaults = true }

    suspend fun assess(lat: Double, lon: Double): PlaceView = get("/assess", mapOf("lat" to lat.toString(), "lon" to lon.toString()))

    suspend fun grid(): Grid = get("/grid", emptyMap())

    suspend fun sendSos(body: SosRequestBody): SosReceipt = post("/sos", json.encodeToString(SosRequestBody.serializer(), body))

    suspend fun sosStatus(id: String, token: String): SosReceipt = get("/sos/$id", emptyMap(), mapOf("x-sos-token" to token))

    suspend fun cancelSos(id: String, token: String): SosReceipt =
        post("/sos/$id/cancel", json.encodeToString(CancelBody.serializer(), CancelBody(token)))

    private suspend inline fun <reified T> get(path: String, query: Map<String, String>, headers: Map<String, String> = emptyMap()): T =
        json.decodeFromString(request("GET", path + queryString(query), null, headers))

    private suspend inline fun <reified T> post(path: String, body: String): T = json.decodeFromString(request("POST", path, body, emptyMap()))

    private fun queryString(query: Map<String, String>): String =
        if (query.isEmpty()) "" else "?" + query.entries.joinToString("&") { "${it.key}=${URLEncoder.encode(it.value, "UTF-8")}" }

    suspend fun request(method: String, path: String, body: String?, headers: Map<String, String>): String = withContext(Dispatchers.IO) {
        val connection = URL(baseUrl.trimEnd('/') + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 8_000
            connection.readTimeout = 20_000
            connection.setRequestProperty("accept", "application/json")
            headers.forEach { (name, value) -> connection.setRequestProperty(name, value) }
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("content-type", "application/json")
                connection.outputStream.use { it.write(body.toByteArray()) }
            }
            val status = connection.responseCode
            val text = (if (status in 200..299) connection.inputStream else connection.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            if (status !in 200..299) {
                val message = runCatching { json.decodeFromString(ApiMessage.serializer(), text).message }.getOrNull()
                throw ApiException(status, message ?: "The server answered $status")
            }
            text
        } finally {
            connection.disconnect()
        }
    }
}
