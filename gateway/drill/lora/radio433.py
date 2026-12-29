"""26-byte frames plus optional relay prefix, Ai-Thinker Ra-02 / SX1278 + classic ESP32.
Semtech SX1276/77/78/79 data sheet, LoRa register map. No DIO wiring.
"""
import time
from machine import Pin, SPI

FRAME = 26
MIN_GAP_MS = 3200  # after previous TX finishes; 205.824 or 226.304 ms airtime


class Radio:
    def __init__(self):
        self.cs = Pin(21, Pin.OUT, value=1)
        self.reset = Pin(22, Pin.OUT, value=1)
        self.spi = SPI(2, baudrate=1000000, polarity=0, phase=0,
                       sck=Pin(18), miso=Pin(19), mosi=Pin(23))
        self.reset.off()
        time.sleep_ms(2)
        self.reset.on()
        time.sleep_ms(15)
        if self.get(0x42) != 0x12:
            raise OSError("No SX1278. Check 3V3, GND, NSS, RST and SPI")
        self.put(0x01, 0x00)  # enter sleep before selecting LoRa
        time.sleep_ms(2)
        self.put(0x01, 0x88)  # LoRa, LF band, sleep
        time.sleep_ms(2)
        # 433.92 MHz, 32 MHz crystal. Normal PA_DAC, PA_BOOST +5 dBm nominal.
        frf = (433920000 * 524288 + 16000000) // 32000000
        profile = (
            (0x06, frf >> 16), (0x07, (frf >> 8) & 255), (0x08, frf & 255),
            (0x4D, 0x84), (0x09, 0x83),
            (0x0E, 0x80), (0x0F, 0x00),  # TX/RX FIFO bases
            (0x1D, 0x72), (0x1E, 0x94), (0x26, 0x04),  # 125k, 4/5, explicit, SF9, CRC, AGC
            (0x20, 0), (0x21, 8), (0x23, FRAME + 1), (0x39, 0x12),
        )
        for address, value in profile:
            self.put(address, value)
            if self.get(address) != value:
                raise OSError("SX1278 register readback failed at " + hex(address))
        self.next_tx = time.ticks_add(time.ticks_ms(), MIN_GAP_MS)
        self.listen()

    def put(self, address, value):
        self.cs.off()
        try:
            self.spi.write(bytes((address | 0x80, value)))
        finally:
            self.cs.on()

    def get(self, address):
        self.cs.off()
        try:
            self.spi.write(bytes((address,)))
            return self.spi.read(1, 0)[0]
        finally:
            self.cs.on()

    def listen(self):
        self.put(0x01, 0x89)  # standby
        self.put(0x12, 0xFF)  # clear IRQ flags
        self.put(0x01, 0x8D)  # continuous RX

    def send(self, data):
        if len(data) not in (FRAME, FRAME + 1):
            raise ValueError("Expected 26 or 27 bytes")
        wait = time.ticks_diff(self.next_tx, time.ticks_ms())
        if wait > 0:
            time.sleep_ms(wait)
        self.put(0x01, 0x89)
        self.put(0x12, 0xFF)
        self.put(0x0D, 0x80)
        self.cs.off()
        try:
            self.spi.write(b"\x80" + data)
        finally:
            self.cs.on()
        self.put(0x22, len(data))
        self.put(0x01, 0x8B)
        start = time.ticks_ms()
        try:
            while not self.get(0x12) & 0x08:
                if time.ticks_diff(time.ticks_ms(), start) > 900:
                    raise OSError("SX1278 TxDone timeout")
                time.sleep_ms(3)
        finally:
            self.next_tx = time.ticks_add(time.ticks_ms(), MIN_GAP_MS)
            self.listen()

    def receive(self):
        flags = self.get(0x12)
        if not flags & 0x40:
            return None
        self.put(0x01, 0x89)
        try:
            # In explicit mode the received header determines CRC presence.
            size = self.get(0x13)
            if flags & 0x20 or not self.get(0x1C) & 0x40 or size not in (FRAME, FRAME + 1):
                return None
            self.put(0x0D, self.get(0x10))
            self.cs.off()
            try:
                self.spi.write(b"\x00")
                return self.spi.read(size, 0)
            finally:
                self.cs.on()
        finally:
            self.listen()
