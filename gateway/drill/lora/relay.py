"""One optional, half-duplex intermediate ESP32. Does not decide or sign status."""
import time
from radio433 import Radio


def forward(radio, frame):
    # Ignore already wrapped traffic and status frames. One relay only.
    if len(frame) != 26 or frame[0] != 1 or frame[1] not in (0, 129, 130, 131, 132):
        return
    time.sleep_ms(120)
    radio.send(b"R" + frame)
    if frame[1]:
        return
    start = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), start) < 2700:
        answer = radio.receive()
        if (answer and len(answer) == 27 and answer[:2] == b"R\x01"
                and 1 <= answer[2] <= 4 and answer[3:11] == frame[2:10]):
            # send() observes the same TX gap as every other board. Only
            # the home can authenticate the unchanged inner desk receipt.
            radio.send(answer[1:])
            return
        time.sleep_ms(8)


def run():
    radio = Radio()
    print("READY RELAY 433920 SF9")
    while True:
        frame = radio.receive()
        if frame:
            forward(radio, frame)
        time.sleep_ms(6)


if __name__ == "__main__":
    run()
