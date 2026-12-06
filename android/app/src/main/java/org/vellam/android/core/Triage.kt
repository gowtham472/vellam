package org.vellam.android.core

import kotlinx.serialization.Serializable

/**
 * A port of engine/src/core/triage.ts. The server computes the priority that rescuers see;
 * the app computes the same one so the sender sees it before sending, and so a request
 * queued offline can be shown with its priority. Both are tested against the same cases.
 */
@Serializable
enum class SosDepth(val label: String) {
    NONE("No water inside"),
    ANKLE("Ankle"),
    KNEE("Knee"),
    WAIST("Waist"),
    CHEST("Chest"),
    ROOF("On roof / above head"),
}

@Serializable
data class SosFacts(
    val depth: SosDepth,
    val rising: Boolean = false,
    val people: Int = 1,
    val children: Int = 0,
    val elderly: Int = 0,
    val disabled: Int = 0,
    val medical: Boolean = false,
    val injured: Boolean = false,
    val canMoveUp: Boolean = true,
    val batteryPercent: Int? = null,
) {
    val vulnerable: Int get() = children + elderly + disabled

    /** Null when the facts are consistent, otherwise what is wrong, fit to show. */
    fun problem(): String? = when {
        people < 1 -> "At least one person"
        people > MAX_PEOPLE -> "At most $MAX_PEOPLE people"
        children < 0 || elderly < 0 || disabled < 0 -> "Counts cannot be negative"
        vulnerable > people -> "Children, elderly and disabled cannot be more than people"
        else -> null
    }
}

enum class Priority(val label: String) {
    P1("Life-threatening"),
    P2("Urgent"),
    P3("Needs help"),
    P4("Stable"),
}

data class Triage(val priority: Priority, val score: Int, val reasons: List<String>)

const val P1_SCORE = 9
const val P2_SCORE = 6
const val P3_SCORE = 3
const val LOW_BATTERY_PERCENT = 15
const val LARGE_GROUP = 6
const val MAX_PEOPLE = 200

private val DEPTH_POINTS = mapOf(
    SosDepth.NONE to 0, SosDepth.ANKLE to 1, SosDepth.KNEE to 2,
    SosDepth.WAIST to 4, SosDepth.CHEST to 6, SosDepth.ROOF to 9,
)

private val DEPTH_WORDS = mapOf(
    SosDepth.NONE to "no water inside",
    SosDepth.ANKLE to "ankle-deep water",
    SosDepth.KNEE to "knee-deep water",
    SosDepth.WAIST to "waist-deep water",
    SosDepth.CHEST to "chest-deep water",
    SosDepth.ROOF to "trapped on a roof or water above head height",
)

fun triage(facts: SosFacts): Triage {
    val reasons = mutableListOf<String>()
    var score = 0
    fun add(points: Int, reason: String) {
        if (points == 0) return
        score += points
        reasons += "+$points $reason"
    }

    add(DEPTH_POINTS.getValue(facts.depth), DEPTH_WORDS.getValue(facts.depth))
    if (facts.rising) add(2, "water still rising")
    if (!facts.canMoveUp && facts.depth >= SosDepth.KNEE) add(2, "cannot move to a higher floor")
    if (facts.elderly > 0) add(3, "${facts.elderly} elderly")
    if (facts.disabled > 0) add(3, "${facts.disabled} with a disability")
    if (facts.children > 0) add(2, "${facts.children} children")
    if (facts.medical) add(4, "urgent medical need")
    if (facts.injured) add(4, "someone injured")
    if (facts.people >= LARGE_GROUP) add(1, "${facts.people} people")
    val battery = facts.batteryPercent
    if (battery != null && battery <= LOW_BATTERY_PERCENT) add(1, "battery at $battery%")

    val override = when {
        facts.depth == SosDepth.ROOF -> "P1: trapped on a roof or above head height"
        facts.depth >= SosDepth.CHEST && facts.vulnerable > 0 -> "P1: chest-deep water with a child, elderly or disabled person"
        facts.depth >= SosDepth.WAIST && (facts.medical || facts.injured) -> "P1: waist-deep water with an injury or medical need"
        else -> null
    }
    if (override != null) reasons += override

    val priority = when {
        override != null || score >= P1_SCORE -> Priority.P1
        score >= P2_SCORE -> Priority.P2
        score >= P3_SCORE -> Priority.P3
        else -> Priority.P4
    }
    return Triage(priority, score, reasons)
}
