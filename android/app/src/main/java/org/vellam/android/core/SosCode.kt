package org.vellam.android.core

import java.util.Locale

/**
 * A port of engine/src/core/sos-code.ts: a whole SOS in one SMS.
 *
 *   VL1 #k3f9a2c1 13.04180,80.23410 D3 P5 C1 E2 X0 FMR B23
 *
 * The same text travels by SMS and by phone-to-phone relay, and carries the id this phone
 * made, so the server counts a request that arrives twice once.
 */
data class GeoPoint(val lat: Double, val lon: Double)

data class SosMessage(val id: String, val point: GeoPoint, val facts: SosFacts)

const val SOS_CODE_VERSION = "VL1"
private val ID = Regex("^[A-Za-z0-9-]{8,36}$")

fun formatSosCode(message: SosMessage): String {
    val f = message.facts
    val flags = buildString {
        if (f.medical) append('M')
        if (f.injured) append('I')
        if (f.rising) append('R')
        if (f.canMoveUp) append('U')
    }
    val parts = mutableListOf(
        SOS_CODE_VERSION,
        "#${message.id}",
        String.format(Locale.ROOT, "%.5f,%.5f", message.point.lat, message.point.lon),
        "D${f.depth.ordinal}",
        "P${f.people}",
        "C${f.children}",
        "E${f.elderly}",
        "X${f.disabled}",
        "F${flags.ifEmpty { "-" }}",
    )
    f.batteryPercent?.let { parts += "B$it" }
    return parts.joinToString(" ")
}

sealed interface ParsedSos {
    data class Ok(val message: SosMessage) : ParsedSos
    data class Invalid(val reason: String) : ParsedSos
}

fun parseSosCode(text: String): ParsedSos {
    val tokens = text.trim().split(Regex("\\s+"))
    val start = tokens.indexOfFirst { it.equals(SOS_CODE_VERSION, ignoreCase = true) }
    if (start < 0) return ParsedSos.Invalid("No $SOS_CODE_VERSION code in the message")
    val parts = tokens.drop(start + 1)
    val idToken = parts.getOrNull(0)
    if (idToken == null || !idToken.startsWith("#") || !ID.matches(idToken.drop(1))) {
        return ParsedSos.Invalid("The request id is missing or malformed")
    }
    val coords = parts.getOrNull(1)?.split(",")
    val lat = coords?.getOrNull(0)?.toDoubleOrNull()
    val lon = coords?.getOrNull(1)?.toDoubleOrNull()
    if (coords?.size != 2 || lat == null || lon == null) return ParsedSos.Invalid("The location is missing or malformed")
    val fields = mutableMapOf<Char, String>()
    for (token in parts.drop(2)) {
        if (token.isEmpty()) continue
        val key = token[0].uppercaseChar()
        if (key in fields) return ParsedSos.Invalid("Field $key appears twice")
        fields[key] = token.drop(1)
    }
    fun number(key: Char, fallback: Int?): Int? {
        val raw = fields[key] ?: return fallback
        return if (Regex("^\\d{1,3}$").matches(raw)) raw.toInt() else -1
    }
    val depth = number('D', null)?.let { SosDepth.entries.getOrNull(it) }
        ?: return ParsedSos.Invalid("The depth must be D0 to D5")
    val people = number('P', 1)!!
    val children = number('C', 0)!!
    val elderly = number('E', 0)!!
    val disabled = number('X', 0)!!
    val battery = number('B', null)
    if (listOf(people, children, elderly, disabled).any { it < 0 } || (battery != null && (battery < 0 || battery > 100))) {
        return ParsedSos.Invalid("A count is not a number")
    }
    if (people < 1 || children + elderly + disabled > people) return ParsedSos.Invalid("The people counts do not add up")
    val flags = (fields['F'] ?: "-").uppercase(Locale.ROOT)
    if (!Regex("^(-|[MIRU]{1,4})$").matches(flags)) return ParsedSos.Invalid("Flags must be letters from MIRU, or -")
    return ParsedSos.Ok(
        SosMessage(
            id = idToken.drop(1),
            point = GeoPoint(Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5),
            facts = SosFacts(
                depth = depth,
                people = people,
                children = children,
                elderly = elderly,
                disabled = disabled,
                medical = 'M' in flags,
                injured = 'I' in flags,
                rising = 'R' in flags,
                canMoveUp = 'U' in flags,
                batteryPercent = battery,
            ),
        ),
    )
}
