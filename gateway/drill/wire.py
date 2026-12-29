"""Shared by the CPython bench and the MicroPython ESP32. Drill protocol v1."""
import binascii
import hashlib
import hmac
import struct

STATES = ("UNCONFIRMED", "SAVED", "SEEN", "TEAM_CONFIRMED", "DRILL_ENDED")


def packet(button, seq, kind=0):
    body = struct.pack(">BBII", 1, kind, button["id"], seq)
    key = binascii.unhexlify(button["key"])
    return body + hmac.new(key, body, hashlib.sha256).digest()[:16]


def receipt(button, seq, data):
    if len(data) != 26 or not 1 <= data[1] <= 4:
        return 0
    expected = packet(button, seq, data[1])
    # MicroPython's hmac has no compare_digest.
    diff = 0
    for i in range(26):
        diff |= data[i] ^ expected[i]
    return data[1] if diff == 0 else 0
