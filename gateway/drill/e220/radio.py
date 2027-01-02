"""E220-900T22D. Read-only radio configuration check before entering normal mode."""
import binascii
from shared import Decoder, encode


def approved(data, config):
    if len(data) != 9 or data[:3] != b"\xc1\x00\x06":
        return False
    reg = data[3:]
    return (config.get("reviewed") is True
            and 5000 <= config.get("interval_ms", 0) <= 3600000
            and binascii.hexlify(reg).decode() == config.get("registers")
            and reg[2] & 0xf8 == 0x60  # 9600 8N1
            and reg[3] & 0xc0 != 0xc0  # at least 64 byte subpackets
            and reg[4] in (15, 16)  # exclude 873.125 MHz factory channel
            and reg[5] & 0xc0 == 0)  # transparent, no appended RSSI


class Radio:
    def __init__(self, config):
        from machine import Pin, UART
        import time
        m0, m1 = Pin(25, Pin.OUT, value=1), Pin(26, Pin.OUT, value=1)
        self.aux = Pin(27, Pin.IN, Pin.PULL_DOWN)
        self.uart = UART(2, 9600, bits=8, parity=None, stop=1, tx=17, rx=16,
                         timeout=200, timeout_char=30, rxbuf=1024)
        self.decoder = Decoder()
        self.enabled = False
        self.sent = None
        self.interval = config.get("interval_ms", 0)
        time.sleep_ms(500)
        if not self.aux.value():
            return
        self.uart.read()
        self.uart.write(b"\xc1\x00\x06")
        data = self.uart.read(9) or b""
        if not approved(data, config):
            print("RF LOCKED. Register read:", binascii.hexlify(data).decode())
            return
        m0.off()
        m1.off()
        time.sleep_ms(200)
        self.enabled = bool(self.aux.value())
        self.sent = time.ticks_ms()

    def frames(self):
        if self.enabled and self.uart.any():
            return self.decoder.feed(self.uart.read() or b"")
        return ()

    def ready(self, now):
        import time
        return self.enabled and self.aux.value() and (
            self.sent is None or time.ticks_diff(now, self.sent) >= self.interval)

    def send(self, frame, now):
        if self.ready(now):
            self.sent = now
            payload = encode(frame)
            return self.uart.write(payload) == len(payload)
        return False
