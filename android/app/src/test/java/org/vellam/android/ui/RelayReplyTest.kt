package org.vellam.android.ui

import org.junit.Assert.*
import org.junit.Test

class RelayReplyTest {
    @Test fun staleOrMalformedRepliesCannotAcknowledge() {
        for (v in listOf("WAIT", "INVALID", "fedcbaH0013", "abcdefH0003", "abcdefH0016", "abcdefH0013x"))
            assertNull(relayReply(v, "abcdef"))
    }

    @Test fun echoOnlyWardStates() {
        val cases = (0..5).map { relayReply("12cdefH001$it", "12cdef")!! }
        assertEquals(listOf("Q", "Q", "1", "2", "3", "4"), cases.map { it.next })
        assertEquals(1, cases.count { it.idle })
        assertEquals("H001 · Operator acknowledged", cases[3].display)
    }
}
