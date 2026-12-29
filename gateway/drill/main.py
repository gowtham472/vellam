"""Bench only. Classic ESP32, MicroPython, powered continuously. No LoRa."""
import esp32
import json
import machine
import network
import os
import socket
import time
from wire import packet, receipt, STATES

with open("button.json") as f:
    button = json.load(f)
with open("wifi.json") as f:
    wifi = json.load(f)
desk = (wifi["desk"], 8791)
switch = machine.Pin(27, machine.Pin.IN, machine.Pin.PULL_UP)
lamps = [machine.Pin(n, machine.Pin.OUT, value=0) for n in (25, 26, 33, 32)]
nv = esp32.NVS("vellam")
# Single signed word: positive = active sequence, negative = ended, zero = fresh.
# Provision once, never silently fall back to zero after a storage error.
counter = nv.get_i32("call")
sta = network.WLAN(network.STA_IF)
sta.active(True)
sta.connect(wifi["ssid"], wifi["password"])
udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
udp.settimeout(0.2)


def remember(value):
    nv.set_i32("call", value)
    nv.commit()


def display(state, elapsed):
    # Red flashes while sending, steady after 10s unconfirmed. One lamp per state.
    for i, lamp in enumerate(lamps):
        lamp.value(int(i == state and (state != 0 or elapsed > 10000 or elapsed % 600 < 300)))


def exchange(seq, state):
    if not sta.isconnected():
        return state
    try:
        udp.sendto(packet(button, seq), desk)
        data, _ = udp.recvfrom(128)
        reply = receipt(button, seq, data)
        if reply and reply >= state:
            state = reply
            udp.sendto(packet(button, seq, 0x80 + state), desk)
    except OSError:
        pass  # A retry reuses the same counter even if only the echo was lost.
    return state


held = None
armed = False
state = 0
started = due = time.ticks_ms()
attempt = 0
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
                remember(counter)
                state = attempt = 0
                started = now
            due = now  # Another hold requests status while this drill remains open.
    if counter > 0:
        display(state, time.ticks_diff(now, started))
        if time.ticks_diff(now, due) >= 0:
            state = exchange(counter, state)
            print(counter, STATES[state])
            attempt += 1
            delay = 5000 if state else min(30000, 500 * (2 ** min(attempt, 6)))
            due = time.ticks_add(now, delay + os.urandom(1)[0] * 4)
            if state == 4:
                counter = -counter
                remember(counter)
                for lamp in lamps:
                    lamp.off()
    time.sleep_ms(40)
