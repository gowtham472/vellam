package org.vellam.android.ui

internal data class RelayReply(val display: String, val next: String, val idle: Boolean)

internal fun relayReply(reply: String, nonce: String): RelayReply? {
    if (nonce.length != 6 || !reply.startsWith(nonce) ||
        !reply.matches(Regex("[a-f0-9]{6}H0(0[1-9]|[1-4][0-9]|50)[0-5]"))) return null
    val state = reply.last().digitToInt()
    val names = listOf("No request", "Queued locally. Ward unconfirmed",
        "Saved at ward. Awaiting operator", "Operator acknowledged", "Team confirmed in drill", "Drill ended")
    return RelayReply(reply.substring(6, 10) + " · " + names[state],
        if (state >= 2) (state - 1).toString() else "Q", state == 0)
}
