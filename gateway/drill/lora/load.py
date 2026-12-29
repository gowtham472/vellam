"""Load a dedicated MicroPython board over USB from the Pi. Does not erase flash."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
from enrol import LOCAL

HERE = Path(__file__).resolve().parent
RADIO_CHECK = """from radio433 import Radio
r = Radio()
print("SX1278 SPI OK, version", hex(r.get(0x42)))"""
ENROL = """import esp32
n = esp32.NVS('vellam')
try:
    existing = n.get_i32('device')
except OSError:
    try:
        n.get_i32('call')
    except OSError:
        n.set_i32('call', 0)
        n.set_i32('device', identity)
        n.commit()
    else:
        raise ValueError('Other button counter exists. Use a dedicated board.')
else:
    if existing != identity:
        raise ValueError('Already bound to another button. Use the original registration.')
    n.get_i32('call')
print('Button counter ready')"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("role", choices=["home", "ward", "relay", "ward-via"])
    parser.add_argument("port", help="USB serial device on this machine")
    parser.add_argument("--house", help="optional numbered home registration, H001 through H050")
    parser.add_argument("--check-only", action="store_true", help="copy the driver and check SPI only")
    args = parser.parse_args()
    if args.house is not None and (args.role != "home" or not re.fullmatch(r"H0(0[1-9]|[1-4]\d|50)", args.house)):
        parser.error("--house requires role home and a label H001 through H050")
    if args.role == "home" and not args.check_only:
        label = args.house or "lora"
        registration = (LOCAL / "homes" if args.house else LOCAL) / (label + ".json")
        if not registration.exists():
            parser.error("Missing registration. Start the desk once and enrol numbered homes if needed.")
        info = json.loads(registration.read_text())
        if (info["label"] != label or not re.fullmatch(r"[a-f0-9]{64}", info["key"])
                or type(info["id"]) is not int or not 1 <= info["id"] <= 0xffffffff):
            parser.error("Wrong desk registration")

    def mp(*words):
        subprocess.run([sys.executable, "-m", "mpremote", "connect", args.port, *words], check=True)

    def copy(src, dest):
        mp("fs", "cp", str(src), ":" + dest)

    copy(HERE / "radio433.py", "radio433.py")
    mp("exec", RADIO_CHECK)
    if args.check_only:
        return
    if args.role == "home":
        # Refuse a different device before copying a key to a previously bound board.
        mp("exec", "identity = %d\n" % (info["id"] & 0x7fffffff) + ENROL)
        mp("mip", "install", "hmac")
        copy(HERE.parent / "wire.py", "wire.py")
        # Confirm the board's HMAC implementation against CPython before use.
        sys.path.insert(0, str(HERE.parent))
        from wire import packet
        copy(registration, "button.json")
        sample = {"id": 0xfedcba98, "key": "5a" * 32}
        verify = ("import wire, binascii\n"
                  "b=" + repr(sample) + "\n"
                  "assert wire.packet(b,42)==binascii.unhexlify('" + packet(sample, 42).hex() + "')\n"
                  "print('Packet compatibility OK')")
        mp("exec", verify)
    if args.role == "ward-via":
        copy(HERE / "ward.py", "ward.py")
    copy(HERE / (args.role + ".py"), "main.py")
    mp("reset")
    print("Loaded", args.house or args.role, "on", args.port)


if __name__ == "__main__":
    main()
