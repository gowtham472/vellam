"""Raspberry Pi, USB UART to loopback only. No Internet, no radio keys here."""
import argparse
import socket
import time


def relay(line, desk, drop=False):
    if not line.startswith(b"RX ") or len(line) != 55:
        return None
    try:
        data = bytes.fromhex(line[3:].decode("ascii"))
    except (ValueError, UnicodeError):
        return None
    if len(data) != 26 or data[0] != 1 or data[1] not in (0, 129, 130, 131, 132):
        return None
    desk.send(data)
    if data[1] != 0:
        return None
    reply = desk.recv(128)
    if (len(reply) != 26 or reply[0] != 1 or not 1 <= reply[1] <= 4
            or reply[2:10] != data[2:10]):
        return None
    if drop:
        print("TEST: first desk reply deliberately withheld", flush=True)
        return b""
    return b"TX " + reply.hex().encode("ascii") + b"\n"


def main():
    import serial
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", help="ward ESP32 USB serial device")
    parser.add_argument("--drop-first", action="store_true", help="withhold one reply per run")
    args = parser.parse_args()
    while True:
        try:
            with serial.Serial(args.port, 115200, timeout=0.4, write_timeout=0.4) as port:
                print("Listening on", args.port, "for ward radio", flush=True)
                while True:
                    line = port.read_until(b"\n", size=160).strip()
                    if not line:
                        continue
                    if not line.startswith(b"RX "):
                        print(line.decode("ascii", "replace"), flush=True)
                        continue
                    try:
                        # New socket for each exchange prevents delayed UDP
                        # replies from an earlier request being used again.
                        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as desk:
                            desk.connect(("127.0.0.1", 8791))
                            desk.settimeout(1.2)
                            out = relay(line, desk, args.drop_first)
                    except OSError as exc:
                        print("No local desk receipt:", exc, flush=True)
                        continue
                    if out:
                        port.write(out)
                        print("Desk reply passed to ward radio", flush=True)
                    elif out == b"":
                        args.drop_first = False
        except serial.SerialException as exc:
            print("Check USB and serial permissions:", exc, flush=True)
            time.sleep(3)


if __name__ == "__main__":
    main()
