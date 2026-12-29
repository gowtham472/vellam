"""Exercise the local desk over real UDP with a synthetic button. No cloud or RF."""
import argparse
import ipaddress
import json
from pathlib import Path
import socket
import time
from wire import packet, receipt, STATES

BASE = Path(__file__).resolve().parent / "local"


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--drop-first", action="store_true", help="discard first reply to force a retry")
    parser.add_argument("--seconds", type=int, default=120)
    parser.add_argument("--seq", type=int, help="repeat an earlier incident number instead of a new press")
    parser.add_argument("--desk", default="127.0.0.1", help="same isolated address as the desk's UDP bind")
    args = parser.parse_args()
    if not (BASE / "bench.json").exists():
        parser.error("Start npm run offline first.")
    button = json.loads((BASE / "bench.json").read_text())
    seq = args.seq if args.seq is not None else int(time.time())
    if not 1 <= seq <= 0xffffffff:
        parser.error("Counter must be in 1..4294967295.")
    addr = ipaddress.IPv4Address(args.desk)
    if not addr.is_private or addr.is_unspecified or addr.is_link_local or addr.is_reserved:
        parser.error("Use a loopback or isolated LAN address.")
    desk = (str(addr), 8791)
    print(f"DRILL bench #{seq}  UNCONFIRMED", flush=True)
    state = 0
    start = time.monotonic()
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(1)
        while time.monotonic() - start < args.seconds:
            try:
                s.sendto(packet(button, seq), desk)
                data, _ = s.recvfrom(128)
            except OSError:
                print("No reply. Retrying the same incident.", flush=True)
                time.sleep(0.5)
                continue
            result = receipt(button, seq, data)
            if args.drop_first:
                args.drop_first = False
                print("Discarded reply for this test.", flush=True)
            elif result and result >= state:
                if result != state:
                    print(f"+{time.monotonic()-start:.2f}s  {STATES[result]}", flush=True)
                state = result
                try:
                    s.sendto(packet(button, seq, 0x80 + state), desk)
                except OSError:
                    print("Echo failed. Retrying.", flush=True)
                    time.sleep(1)
                    continue
                if state == 4:
                    break
            time.sleep(1)
    print("Stopped polling. Last verified status:", STATES[state])
    return 0 if state else 1


if __name__ == "__main__":
    raise SystemExit(run())
