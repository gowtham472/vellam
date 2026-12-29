"""Ward ESP32. Radio to the Pi over the board's USB serial bridge at 115200.
No button credentials and no locally generated acknowledgements.
"""
import binascii
import select
import sys
import time
from radio433 import Radio


def listen_for_desk(poller, request):
    start = time.ticks_ms()
    line = ""
    while time.ticks_diff(time.ticks_ms(), start) < 1800:
        if not poller.poll(20):
            continue
        ch = sys.stdin.read(1)
        if ch == "\n":
            if len(line) == 55 and line.startswith("TX "):
                try:
                    answer = binascii.unhexlify(line[3:])
                except (ValueError, TypeError):
                    answer = b""
                if (len(answer) == 26 and answer[0] == 1 and 1 <= answer[1] <= 4
                        and answer[2:10] == request[2:10]):
                    return answer
            line = ""
        elif ch and ch != "\r":
            line = (line + ch)[-60:]


def unwrap(frame, via):
    if via:
        if len(frame) != 27 or frame[:1] != b"R":
            return None
        frame = frame[1:]
    if len(frame) == 26 and frame[0] == 1 and (frame[1] == 0 or 129 <= frame[1] <= 132):
        return frame


def run(via=False):
    poller = select.poll()
    poller.register(sys.stdin, select.POLLIN)
    radio = Radio()
    report = time.ticks_ms()
    while True:
        if time.ticks_diff(time.ticks_ms(), report) >= 0:
            print("READY WARD 433920 SF9 RX", "RELAY" if via else "DIRECT")
            report = time.ticks_add(time.ticks_ms(), 15000)
        frame = radio.receive()
        if frame is None:
            time.sleep_ms(6)
            continue
        frame = unwrap(frame, via)
        if not frame:
            continue
        print("RX " + binascii.hexlify(frame).decode())
        if frame[1] != 0:
            continue
        reply = listen_for_desk(poller, frame)
        if reply:
            # Give the button time to switch back to RX. Do not queue stale TX.
            time.sleep_ms(120)
            if time.ticks_diff(radio.next_tx, time.ticks_ms()) <= 0:
                radio.send(b"R" + reply if via else reply)
                print("WARD TX DONE")


if __name__ == "__main__":
    run()
