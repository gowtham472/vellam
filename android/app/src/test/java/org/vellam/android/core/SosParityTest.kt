package org.vellam.android.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The same cases as tests/production.test.ts in the engine. If one side changes a weight or
 * the code format, these fail until the other side matches.
 */
class SosParityTest {
    private val calm = SosFacts(depth = SosDepth.ANKLE, people = 2)

    @Test fun ranksFactsNotWhatTheSenderWouldPick() {
        assertEquals(Priority.P4, triage(calm).priority)
        assertEquals(Priority.P3, triage(calm.copy(depth = SosDepth.KNEE, elderly = 1)).priority)
        assertEquals(Priority.P2, triage(calm.copy(depth = SosDepth.KNEE, elderly = 1, rising = true)).priority)
        assertEquals(Priority.P1, triage(calm.copy(depth = SosDepth.KNEE, elderly = 1, rising = true, canMoveUp = false)).priority)
    }

    @Test fun decidingFactsAreP1WhateverTheScore() {
        assertEquals(Priority.P1, triage(calm.copy(depth = SosDepth.ROOF)).priority)
        assertEquals(Priority.P1, triage(calm.copy(depth = SosDepth.CHEST, children = 1)).priority)
        assertEquals(Priority.P1, triage(calm.copy(depth = SosDepth.WAIST, medical = true)).priority)
    }

    @Test fun namesEveryPointItAdds() {
        val result = triage(calm.copy(depth = SosDepth.WAIST, rising = true, batteryPercent = 10))
        assertEquals(listOf("+4 waist-deep water", "+2 water still rising", "+1 battery at 10%"), result.reasons)
        assertEquals(7, result.score)
    }

    @Test fun codeMatchesTheEngineByteForByte() {
        val message = SosMessage(
            "k3f9a2c1",
            GeoPoint(13.0418, 80.2341),
            calm.copy(depth = SosDepth.WAIST, elderly = 1, medical = true, rising = true, batteryPercent = 23),
        )
        val code = formatSosCode(message)
        assertEquals("VL1 #k3f9a2c1 13.04180,80.23410 D3 P2 C0 E1 X0 FMRU B23", code)
        assertEquals(ParsedSos.Ok(message), parseSosCode("Forwarded: $code"))
    }

    @Test fun explainsAMalformedCode() {
        assertTrue(parseSosCode("help me") is ParsedSos.Invalid)
        assertEquals(ParsedSos.Invalid("The depth must be D0 to D5"), parseSosCode("VL1 #k3f9a2c1 13.0,80.2 D9"))
        assertEquals(ParsedSos.Invalid("The people counts do not add up"), parseSosCode("VL1 #k3f9a2c1 13.0,80.2 D2 P1 E3"))
    }
}
