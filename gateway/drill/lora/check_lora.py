"""Host checks. Run directly. SPI, clock, UART and RF are simulated; the desk is real."""
import io
import json
from pathlib import Path
import socket
import sys
import tempfile
import types
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import check
from wire import packet, receipt
from bridge import relay
from load import ENROL


class Timer:
    now = 0

    def ticks_ms(self):
        return self.now

    def sleep_ms(self, ms):
        self.now += ms

    def ticks_diff(self, a, b):
        return a-b

    def ticks_add(self, a, b):
        return a+b


class Pin:
    OUT = 1

    def __init__(self, *args, **kwargs):
        pass

    def on(self):
        pass

    def off(self):
        pass


class Registers:
    def __init__(self, *args, **kwargs):
        self.reg = bytearray(128)
        self.reg[0x42] = 0x12
        self.sent = []
        self.tx_done = True

    def write(self, data):
        self.addr = data[0] & 127
        if data[0] == 0x80:
            self.sent.append(data[1:])
        elif data[0] == 0x92:
            self.reg[0x12] &= ~data[1]
        elif data[0] & 128:
            self.reg[self.addr] = data[1]
            if data == b"\x81\x8b" and self.tx_done:
                self.reg[0x12] |= 8

    def read(self, n, _):
        return self.fifo if self.addr == 0 else bytes([self.reg[self.addr]])

    def inject(self, data, flags=0x40, crc=0x40):
        self.reg[0x12], self.reg[0x1c], self.reg[0x13] = flags, crc, len(data)
        self.fifo = data


class SerialInput:
    def poll(self, ms):
        timer.sleep_ms(ms if sys.stdin.tell() == len(sys.stdin.getvalue()) else 1)
        return sys.stdin.tell() < len(sys.stdin.getvalue())


class NVS(dict):
    def get_i32(self, key):
        if key not in self:
            raise OSError
        return self[key]

    def set_i32(self, key, value):
        self[key] = value

    def commit(self):
        pass


timer = Timer()
nvs = NVS()
with patch.dict(sys.modules, {"machine": types.SimpleNamespace(Pin=Pin, SPI=Registers),
                              "esp32": types.SimpleNamespace(NVS=lambda name: nvs)}):
    import home
    import radio433
    import relay as repeater
    import ward
    radio433.time = home.time = ward.time = repeater.time = timer
    exec(ENROL, {"identity": 123})
    nvs["call"] = 7
    exec(ENROL, {"identity": 123})
    try:
        exec(ENROL, {"identity": 124})
    except ValueError:
        pass
    else:
        raise AssertionError("Board re-binding accepted")
    assert nvs == {"device": 123, "call": 7}


def check_registers():
    r = radio433.Radio()
    regs = r.spi.reg
    assert regs[1] == 0x8D and regs[9] == 0x83 and regs[0x1d:0x1f] == b"\x72\x94"
    frequency = int.from_bytes(regs[6:9], "big") * 32000000 / 524288
    assert abs(frequency - 433920000) < 31
    r.send(bytes(26))
    initial = timer.now
    r.send(bytes(26))
    assert timer.now - initial >= 3200 and len(r.spi.sent) == 2
    for flags, crc, size in [(0x60, 0x40, 26), (0x40, 0, 26), (0x40, 0x40, 25)]:
        r.spi.inject(bytes(size), flags, crc)
        assert r.receive() is None
    r.spi.inject(bytes(26))
    assert r.receive() == bytes(26) and r.receive() is None
    r.spi.tx_done = False
    try:
        r.send(bytes(26))
    except OSError:
        assert regs[1] == 0x8D
    else:
        raise AssertionError("TX timeout expected")
    print("Register profile, CRC, length, TX spacing and timeout recovery passed.")


class Link:
    def __init__(self):
        self.drop = True
        self.next_reply = None

    def send(self, frame):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(0.15)
            sock.connect(check.ADDRESS)
            try:
                reply = relay(b"RX " + frame.hex().encode(), sock, self.drop)
            except OSError:
                reply = None
        if reply == b"":
            self.drop = False
        with patch("sys.stdin", io.StringIO((reply or b"").decode())):
            self.next_reply = ward.listen_for_desk(SerialInput(), frame)

    def receive(self):
        data, self.next_reply = self.next_reply, None
        return data


class RepeatLink:
    """Simulate one relay's radio using a real desk behind a mock USB endpoint."""
    def __init__(self):
        self.ward = Link()
        self.ward.drop = False
        self.air = radio433.Radio()
        self.delivered = []
        timer.sleep_ms(3300)

    def send(self, data):
        self.air.send(data)
        if len(data) == 27:
            assert ward.unwrap(data, False) is None
            original = ward.unwrap(data, True)
            assert original == data[1:]
            self.ward.send(original)
        else:
            self.delivered.append(data)

    def receive(self):
        reply = self.ward.receive()
        if reply:
            timer.sleep_ms(350)
            self.air.spi.inject(b"R" + reply)
            return self.air.receive()


def exercise():
    link = Link()
    with tempfile.TemporaryDirectory() as folder:
        with check.desk(folder):
            key = json.loads((Path(folder) / "lora.json").read_text())
            call = {"device": key["id"], "seq": 7}
            assert not home.round_trip(link, key, 7, 0)  # intentionally dropped
            assert home.round_trip(link, key, 7, 0) == 1
            assert len(check.http()) == 1
            link.send(packet(key, 7, 129))
            assert link.receive() is None
            assert check.http()[0]["echo"] == 1
            assert not home.round_trip(link, {**key, "key": "11"*32}, 8, 0)
            assert len(check.http()) == 1
        assert not home.round_trip(link, key, 7, 1)  # desk process is down
        with check.desk(folder):
            for state, action in enumerate(("seen", "team", "end"), 2):
                check.http(dict(call, action=action, team="D1"))
                level = home.round_trip(link, key, 7, state-1)
                assert level == state
                link.send(packet(key, 7, 128 + level))
            assert len(check.http()) == 1 and check.http()[0]["echo"] == 4
            stale = packet(key, 6, 3)
            assert not receipt(key, 7, stale)
            with patch("sys.stdin", io.StringIO("TX " + stale.hex() + "\n")):
                assert ward.listen_for_desk(SerialInput(), packet(key, 7)) is None
            rf = RepeatLink()
            press = packet(key, 8)
            assert ward.unwrap(press, True) is None and ward.unwrap(press, False) == press
            began = timer.now
            repeater.forward(rf, press)
            assert 3200 < timer.now-began < 8000
            assert len(rf.delivered) == 1 and receipt(key, 8, rf.delivered[0]) == 1
            repeater.forward(rf, b"R"+press)
            repeater.forward(rf, rf.delivered[0])
            assert len(rf.air.spi.sent) == 2
            repeater.forward(rf, packet(key, 8, 129))
            assert len(rf.air.spi.sent) == 3 and check.http()[0]["echo"] == 1
        repeater.forward(rf, packet(key, 9))
        assert len(rf.delivered) == 1  # no desk, no reply
        print("Relay encapsulation, turnaround, echo, loop suppression and desk outage passed.")
    print("USB framing, retry, wrong key, desk outage, restart, status returns and echoes passed.")


if __name__ == "__main__":
    check_registers()
    exercise()
