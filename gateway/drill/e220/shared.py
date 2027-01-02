"""Common MicroPython/CPython state machine. One incident per drill ticket."""
import binascii
import struct
from wire import packet, receipt

SERVICE = "8a781640-96b8-43c6-9c84-731e9402b310"
CHAR = "8a781641-96b8-43c6-9c84-731e9402b310"
REPLY = "8a781642-96b8-43c6-9c84-731e9402b310"


class Relay:
    def __init__(self, roster, store):
        self.store = store
        self.roster = roster
        self.ids = {b["id"]: code for code, b in roster.items()}
        self.rows = {}
        self.echoes = {}
        self.schedule = []
        self.cursor = 0
        if len(self.ids) != len(roster) or not 1 <= len(roster) <= 50:
            raise ValueError("Invalid roster")
        for code, b in roster.items():
            # 0 idle, 1 queued, 2..5 ward states + 1. Tens digit = phone echo.
            value = store.get_i32(b["label"])
            state, echo = value % 10, value // 10
            if state > 5 or not 0 <= echo <= max(0, state - 1):
                raise ValueError("Invalid queue")
            self.rows[code] = (state, echo)
            self.echoes[code] = 3 if echo else 0
            self.schedule.extend(((code, False), (code, True)))

    def save(self, code, state, echo):
        self.store.set_i32(self.roster[code]["label"], state + 10 * echo)
        self.store.commit()
        self.rows[code] = (state, echo)

    def command(self, raw):
        # S send, Q query, 1..4 confirm display of a particular ward state.
        # 19 ASCII bytes fit a default BLE write. Never return the ticket.
        if len(raw) != 19:
            return b"INVALID"
        try:
            msg = raw.decode()
        except UnicodeError:
            return b"INVALID"
        action, code, nonce = msg[0], msg[1:13], msg[13:]
        if (len(msg) != 19 or action not in "SQ1234" or code not in self.rows
                or any(c not in "0123456789abcdef" for c in nonce)):
            return b"INVALID"
        state, echo = self.rows[code]
        if action == "S" and not state:
            self.save(code, 1, 0)
        elif action in "1234" and echo < int(action) < state:
            self.save(code, state, int(action))
            self.echoes[code] = 3
        return (nonce + self.roster[code]["label"] + str(self.rows[code][0])).encode()

    def outgoing(self):
        # Cycle through active polls and actual phone echoes. Repeat echoes
        # because the desk intentionally sends no acknowledgement of an echo.
        for _ in self.schedule:
            code, returning = self.schedule[self.cursor]
            self.cursor = (self.cursor + 1) % len(self.schedule)
            state, echo = self.rows[code]
            if returning and self.echoes[code]:
                self.echoes[code] -= 1
                return packet(self.roster[code], 1, 128 + echo)
            if not returning and 1 <= state < 5:
                return packet(self.roster[code], 1)
        return None

    def receive(self, frame):
        if len(frame) != 26:
            return False
        code = self.ids.get(struct.unpack(">I", frame[2:6])[0])
        if not code:
            return False
        state, echo = self.rows[code]
        kind = receipt(self.roster[code], 1, frame)
        if not state or not kind or kind + 1 < state:
            return False
        if kind + 1 > state:
            self.save(code, kind + 1, echo)
        return True


def encode(frame):
    return b"!" + binascii.hexlify(frame) + b"\n"


class Decoder:
    def __init__(self):
        self.buf = None

    def feed(self, data):
        for byte in data:
            if byte == 33:
                self.buf = bytearray()
            elif self.buf is not None:
                if byte == 10 and len(self.buf) == 52:
                    frame = binascii.unhexlify(bytes(self.buf))
                    self.buf = None
                    yield frame
                elif len(self.buf) < 52 and byte in b"0123456789abcdef":
                    self.buf.append(byte)
                else:
                    self.buf = None


def to_usb(frame):
    if len(frame) == 26 and frame[0] == 1 and frame[1] in (0,129,130,131,132):
        return b"RX " + binascii.hexlify(frame) + b"\n"


def from_usb(line, pending):
    if pending and line.startswith(b"TX ") and len(line) == 55:
        try:
            frame = binascii.unhexlify(line[3:])
        except (ValueError, TypeError):
            return
        if frame[0] == 1 and 1 <= frame[1] <= 4 and frame[2:10] == pending[2:10]:
            return frame
