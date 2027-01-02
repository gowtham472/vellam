"""Both ESP32 roles. Run on dedicated drill boards only."""
import json
import time
import machine
from radio import Radio
from shared import Relay, to_usb, from_usb


def ward(radio):
    import sys, select
    usb = select.poll()
    usb.register(sys.stdin, select.POLLIN)
    pending = None
    answer = None
    line = ""
    while True:
        now = time.ticks_ms()
        for frame in radio.frames():
            message = to_usb(frame)
            if message:
                print(message.decode().strip())
                if frame[1] == 0:
                    pending, answer, since = frame, None, now
        if pending and time.ticks_diff(now, since) > 2500:
            pending = answer = None
        while usb.poll(0):
            ch = sys.stdin.read(1)
            if not ch:
                break
            if ch == "\n":
                candidate = from_usb(line.encode(), pending)
                if candidate:
                    answer = candidate
                line = ""
            elif ch != "\r":
                line = (line + ch)[-60:]
        if answer and time.ticks_diff(now, since) > 150 and radio.send(answer, now):
            answer = pending = None
        time.sleep_ms(8)


def neighbourhood(radio):
    import esp32, random
    from access import Wifi, Ble
    with open("private.json") as f:
        cfg = json.load(f)
    store = esp32.NVS("vellam220")
    if store.get_i32("binding") != cfg["binding"]:
        raise ValueError("Wrong drill registration")
    relay = Relay(cfg["roster"], store)
    mode = store.get_i32("ble")
    adapter = Ble(relay) if mode else Wifi(relay, cfg["password"])
    print("BLE VELLAM" if mode else "Wi-Fi VELLAM-DRILL http://192.168.4.1/")
    boot = machine.Pin(0, machine.Pin.IN, machine.Pin.PULL_UP)
    led = machine.Pin(2, machine.Pin.OUT)
    pressed = None
    due = time.ticks_add(time.ticks_ms(), max(5000, radio.interval))
    while True:
        now = time.ticks_ms()
        led.value((now % 1000 < 300) if mode else 1)
        if not boot.value():
            if pressed is None:
                pressed = now
        elif pressed is not None:
            if time.ticks_diff(now, pressed) >= 2000:
                store.set_i32("ble", 1 - mode)
                store.commit()
                machine.reset()
            pressed = None
        for frame in radio.frames():
            relay.receive(frame)
        adapter.step()
        if time.ticks_diff(now, due) >= 0 and radio.ready(now):
            frame = relay.outgoing()
            if frame:
                radio.send(frame, now)
                due = time.ticks_add(now, radio.interval + random.getrandbits(10))
            else:
                due = time.ticks_add(now, 150)
        time.sleep_ms(12)


with open("role.json") as f:
    role = json.load(f)
radio = Radio(role)
print("Radio enabled" if radio.enabled else "Radio disabled. No ward transmission.")
if role["role"] == "ward":
    ward(radio)
elif role["role"] == "relay":
    neighbourhood(radio)
