"""Home ESP32, physical hold button. Uses the same desk protocol as the wired test."""
import esp32
import json
import os
import time
from machine import Pin
from radio433 import Radio
from wire import packet, receipt, STATES


def round_trip(radio, button, seq, state):
    radio.send(packet(button, seq))
    started = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), started) < 8000:
        data = radio.receive()
        if data:
            level = receipt(button, seq, data)
            if level and level >= state:
                return level
        time.sleep_ms(8)
    return 0


def show(lamps, level):
    for i, lamp in enumerate(lamps):
        lamp.value(int(i == level))


def run():
    switch = Pin(27, Pin.IN, Pin.PULL_UP)
    lamps = [Pin(n, Pin.OUT, value=0) for n in (25, 26, 33, 32)]
    try:
        with open("button.json") as f:
            button = json.load(f)
        nv = esp32.NVS("vellam")
        counter = nv.get_i32("call")
        if nv.get_i32("device") != (button["id"] & 0x7fffffff):
            raise ValueError("Button registration mismatch")
        radio = Radio()
        print("READY HOME 433920 SF9")
        held = None
        armed = False
        state = misses = 0
        due = time.ticks_ms()
        lamps[0].on()
        time.sleep_ms(350)
        lamps[0].off()
        while True:
            now = time.ticks_ms()
            if switch.value():
                held = None
                armed = True
            elif armed:
                if held is None:
                    held = now
                elif time.ticks_diff(now, held) >= 3000:
                    armed = False
                    if counter <= 0:
                        counter = 1 - counter
                        nv.set_i32("call", counter)
                        nv.commit()  # never transmit a new ID before persisting it
                        due = now
                        state = misses = 0
                        show(lamps, 0)
                    else:
                        print("Existing call, waiting for next poll", counter)
            if counter > 0 and time.ticks_diff(now, due) >= 0:
                level = round_trip(radio, button, counter, state)
                if level:
                    state, misses = level, 0
                    show(lamps, state)
                    print(counter, STATES[state])
                    # One-way evidence, never an ACK of an ACK loop. The radio
                    # enforces the minimum gap even on this second transmission.
                    time.sleep_ms(150)
                    radio.send(packet(button, counter, 0x80 + state))
                    if state == 4:
                        counter = -counter
                        nv.set_i32("call", counter)
                        nv.commit()
                else:
                    misses += 1
                    lamps[0].on()  # last known state stays on too if contact was lost
                    print(counter, "NO CURRENT REPLY", misses)
                delay = 12000 if level else min(60000, 5000 * (2 ** min(4, misses - 1)))
                due = time.ticks_add(time.ticks_ms(), delay + os.urandom(1)[0] * 8)
            time.sleep_ms(35)
    except Exception:
        show(lamps, 0)
        raise


if __name__ == "__main__":
    run()
