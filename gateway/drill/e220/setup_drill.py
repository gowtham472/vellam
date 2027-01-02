"""Provision a fresh fictional roster and load dedicated MicroPython boards."""
import argparse
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
LOCAL = Path(os.environ.get("VELLAM_DRILL_DIR", HERE.parent / "local" / "e220")).resolve()


def create(folder, count):
    if not 1 <= count <= 50:
        raise ValueError("Choose 1 to 50 tickets")
    folder.mkdir(mode=0o700, parents=True, exist_ok=False)
    homes = folder / "homes"
    homes.mkdir(mode=0o700)
    roster = {}
    ids = set()
    for i in range(count):
        label = "H%03d" % (i + 1)
        code = secrets.token_hex(6).upper()
        identity = secrets.randbelow(0x7fffffff) + 1
        if identity in ids or code in roster:
            raise ValueError("Collision, use a fresh drill folder")
        ids.add(identity)
        item = dict(label=label, id=identity, key=secrets.token_hex(32))
        (homes / (label + ".json")).write_text(json.dumps(item))
        roster[code] = item
    private = dict(binding=1 + secrets.randbelow(0x7fffffff), roster=roster,
                   password=secrets.token_hex(8))
    (folder / "private.json").write_text(json.dumps(private))
    cards = ["house,ticket,wifi_password"] + [
        "%s,%s,%s" % (b["label"], code, private["password"]) for code, b in roster.items()]
    (folder / "cards.csv").write_text("\n".join(cards) + "\n")
    (folder / "radio.json").write_text(json.dumps(
        dict(reviewed=False, registers="", interval_ms=0), indent=2))
    return private


def load(role, port):
    def mp(*args):
        subprocess.run([sys.executable, "-m", "mpremote", "connect", port, *args], check=True)

    def copy(path):
        mp("fs", "cp", str(path), ":" + path.name)

    cfg = json.loads((LOCAL / "radio.json").read_text())
    path = LOCAL / "role.json"
    path.write_text(json.dumps(dict(role=role, registers=cfg["registers"],
                                    interval_ms=cfg["interval_ms"], reviewed=cfg["reviewed"])))
    if role == "relay":
        info = json.loads((LOCAL / "private.json").read_text())
        labels = [v["label"] for v in info["roster"].values()]
        if not 1 <= len(labels) <= 50 or labels != ["H%03d" % (i+1) for i in range(len(labels))]:
            raise ValueError("Unexpected roster")
        for item in info["roster"].values():
            if item != json.loads((LOCAL / "homes" / (item["label"] + ".json")).read_text()):
                raise ValueError("Desk registration mismatch")
        mp("exec", """import esp32
n=esp32.NVS('vellam220')
try:
    old=n.get_i32('binding')
except OSError as e:
    if e.args[0] not in (-4354,4354,-2,2): raise
    n.set_i32('ble',0)
    for label in %r: n.set_i32(label,0)
    n.set_i32('binding',%d)
    n.commit()
else:
    if old != %d: raise ValueError('Use the original roster on this relay')
""" % (labels, info["binding"], info["binding"]))
        copy(LOCAL / "private.json")
        copy(HERE / "access.py")
        copy(HERE / "phone.html")
    mp("mip", "install", "hmac")
    copy(HERE.parent / "wire.py")
    copy(HERE / "shared.py")
    copy(HERE / "radio.py")
    copy(path)
    # Exercise the board's HMAC implementation with public test data only.
    sys.path.insert(0, str(HERE.parent))
    from wire import packet
    sample = dict(id=0xfedcba98, key="5a" * 32)
    mp("exec", """import shared, radio, wire, binascii
b = %r
assert wire.packet(b,1) == binascii.unhexlify('%s')
assert wire.receipt(b,1,binascii.unhexlify('%s')) == 2
print('Ward protocol check passed')
""" % (sample, packet(sample, 1).hex(), packet(sample, 1, 2).hex()))
    copy(HERE / "main.py")
    mp("reset")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["init", "relay", "ward", "desk"])
    parser.add_argument("value", nargs="?")
    args = parser.parse_args()
    if args.action == "init":
        create(LOCAL, int(args.value or 2))
        print("Keep private:", LOCAL / "cards.csv")
    elif args.action == "desk":
        if not (LOCAL / "private.json").is_file():
            parser.error("Run init first")
        subprocess.run(["node", "engine/scripts/offline/start.ts"], cwd=ROOT,
                       env={**os.environ, "VELLAM_DRILL_DIR": str(LOCAL)}, check=True)
    elif not args.value:
        parser.error("Provide the board USB port")
    else:
        load(args.action, args.value)
