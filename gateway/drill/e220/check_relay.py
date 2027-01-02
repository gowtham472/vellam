"""Run real relay logic, USB bridge and SQLite desk without a physical radio."""
import socket
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from check import ADDRESS, desk, http
from lora.bridge import relay as usb_bridge
from setup_drill import create
from shared import Relay, Decoder, encode, to_usb, from_usb
from access import Ble, request
from radio import approved
from wire import packet


class Flash:
    def __init__(self, roster):
        self.saved = {b["label"]: 0 for b in roster.values()}

    def get_i32(self, label):
        return self.saved[label]

    def set_i32(self, label, value):
        self.pending = (label, value)

    def commit(self):
        self.saved[self.pending[0]] = self.pending[1]


class Gatt:
    FLAG_READ = 2
    FLAG_WRITE = 8

    def BLE(self):
        return self

    def active(self, enabled):
        assert enabled

    def UUID(self, uuid):
        return bytes.fromhex(uuid.replace("-", ""))[::-1]

    def gatts_register_services(self, services):
        return ((5, 6),)

    def irq(self, handler):
        self.event = handler

    def gap_advertise(self, interval, adv_data):
        assert len(adv_data) <= 31

    def gatts_read(self, handle):
        assert handle == 5
        return self.value

    def gatts_write(self, handle, value):
        assert handle == 6
        self.reply = value

    def exchange(self, adapter, message):
        self.event(1, (3,))
        self.value = message
        self.event(3, (3, 5))
        adapter.step()
        response = self.reply
        self.event(2, (3,))
        assert self.reply == b"WAIT"
        return response


HEAD = (b"POST /case HTTP/1.1\r\nHost: 192.168.4.1\r\n"
        b"Origin: http://192.168.4.1\r\nContent-Length: 19")


def fragmented(frame):
    payload = encode(frame)
    decoder = Decoder()
    assert not list(decoder.feed(b"noise!00" + payload[:12]))
    result, = decoder.feed(payload[12:])
    return result


def exchange(relay, udp, drop=False):
    frame = relay.outgoing()
    assert frame
    usb = to_usb(fragmented(frame))
    line = usb_bridge(usb.strip(), udp, drop)
    if line:
        response = from_usb(line.strip(), frame)
        assert response and relay.receive(fragmented(response))


def exercise():
    # Synthetic register replies only. No hardware is touched.
    response = bytes.fromhex("c10006000062030f00")
    config = dict(reviewed=True, registers=response[3:].hex(), interval_ms=5000)
    assert approved(response, config)
    assert not approved(response, dict(config, reviewed=False))
    assert not approved(response[:-1], config)
    default = response[:-2] + bytes([23, 0])
    assert not approved(default, dict(config, registers=default[3:].hex()))
    with tempfile.TemporaryDirectory() as tmp, socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as udp:
        folder = Path(tmp) / "exercise"
        roster = create(folder, 2)["roster"]
        flash = Flash(roster)
        a, b = roster
        udp.connect(ADDRESS)
        udp.settimeout(2)

        def wifi(action, ticket):
            return request(r, HEAD, (action + ticket + "abc123").encode(), b"")[1]

        def ble(action, ticket):
            gatt = Gatt()
            return gatt.exchange(Ble(r, gatt), (action + ticket + "12cdef").encode())

        r = Relay(roster, flash)
        assert request(r, HEAD.replace(b"http:", b"https:"), b"S"*19, b"")[0] == 403
        assert ble("S", "?"*12) == b"INVALID"
        assert wifi("Q", a) == b"abc123H0010" and not r.outgoing()
        assert wifi("S", a) == b"abc123H0011"
        assert ble("S", a) == b"12cdefH0011"
        assert not r.receive(packet(roster[b], 1, 2))
        assert not r.receive(packet(roster[a], 2, 2))
        fake = bytearray(packet(roster[a], 1, 2))
        fake[-1] ^= 1
        assert not r.receive(fake)
        with desk(str(folder)):
            exchange(r, udp, drop=True)
            assert ble("Q", a).endswith(b"H0011") and len(http()) == 1
        with desk(str(folder)):
            r = Relay(roster, flash)
            exchange(r, udp)
            assert ble("Q", a) == b"12cdefH0012"
            assert http()[0]["echo"] == 0
            ble("1", a)
            exchange(r, udp)
            assert http()[0]["echo"] == 1
            http(dict(device=roster[a]["id"], seq=1, action="seen"))
            exchange(r, udp)
            assert not r.receive(packet(roster[a], 1, 1))
            assert wifi("Q", a) == b"abc123H0013"
            assert ble("Q", a) == b"12cdefH0013"
            wifi("2", a)
            exchange(r, udp)
            assert http()[0]["echo"] == 2
            assert ble("S", b) == b"12cdefH0021"
            for _ in range(4):
                exchange(r, udp)
            assert wifi("Q", b) == b"abc123H0022"
            assert len(http()) == 2
            http(dict(device=roster[b]["id"], seq=1, action="seen"))
            http(dict(device=roster[a]["id"], seq=1, action="team", team="T1"))
            for _ in range(5):
                exchange(r, udp)
            r = Relay(roster, flash)
            assert ble("Q", a).endswith(b"H0014")
            assert wifi("Q", b).endswith(b"H0023")
            assert ble("Q", b).endswith(b"H0023")
            ble("2", b)
            http(dict(device=roster[a]["id"], seq=1, action="end"))
            for _ in range(4):
                exchange(r, udp)
            assert {row["label"]: row["echo"] for row in http()} == {"H001": 2, "H002": 2}
            assert wifi("S", a).endswith(b"H0015") and len(http()) == 2
        print("PASS: Wi-Fi and BLE adapters, dropped reply, two restarts, duplicate and stale frames,")
        print("two distinct ward cases, operator acknowledgement, phone echo, team update and closure.")


if __name__ == "__main__":
    exercise()
