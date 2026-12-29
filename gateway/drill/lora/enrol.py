"""Create a new numbered drill roster once, without overwriting registrations."""
import argparse
import json
import os
from pathlib import Path
import secrets

LOCAL = Path(os.environ.get("VELLAM_DRILL_DIR", Path(__file__).resolve().parents[1] / "local"))


def create_roster(folder, count):
    if not 1 <= count <= 50:
        raise ValueError("Choose 1 to 50 drill houses")
    folder = Path(folder)
    existing = [json.loads((folder / (label + ".json")).read_text())
                for label in ("bench", "button", "lora")]
    # ESP32 NVS stores the low 31 bits for the device binding.
    ids = {item["id"] & 0x7fffffff for item in existing}
    keys = {item["key"] for item in existing}
    homes = folder / "homes"
    homes.mkdir(mode=0o700, exist_ok=False)
    for number in range(1, count + 1):
        label = f"H{number:03d}"
        device = secrets.randbelow(0x7fffffff) + 1
        while device in ids:
            device = secrets.randbelow(0x7fffffff) + 1
        key = secrets.token_hex(32)
        while key in keys:
            key = secrets.token_hex(32)
        ids.add(device)
        keys.add(key)
        with open(homes / (label + ".json"), "x", encoding="ascii",
                  opener=lambda path, flags: os.open(path, flags, 0o600)) as file:
            json.dump(dict(label=label, id=device, key=key), file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("count", type=int, help="1 to 50 synthetic house codes")
    args = parser.parse_args()
    try:
        create_roster(LOCAL, args.count)
    except FileExistsError:
        parser.error("Roster directory exists. Preserve it and verify the original list.")
    except FileNotFoundError:
        parser.error("Start the desk once first, then stop it before enrolment.")
    except ValueError as exc:
        parser.error(str(exc))
    print(f"Created H001 through H{args.count:03d}. Restart the desk and verify the count.")
