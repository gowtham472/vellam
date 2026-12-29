"""Reproduce the planning tables in docs/offline-research.md. Standard library, no radio I/O."""
import json
import math
import random
from pathlib import Path


def airtime(size, sf):
    # Semtech SX1276 data sheet §4.1.1.7. BW125, CR4/5, explicit, CRC, preamble 8.
    symbol = 2**sf / 125000
    de = int(symbol > 0.016)
    blocks = math.ceil((8 * size - 4 * sf + 28 + 16) / (4 * (sf - 2 * de)))
    return (8 + 4.25 + 8 + 5 * max(0, blocks)) * symbol


def grid():
    source = Path(__file__).resolve().parents[1] / "engine/src/data/chennai-flooded-2015.json"
    data = json.loads(source.read_text(encoding="utf8"))
    south, west, north, _ = data["bounds"]
    scale = 111320 * math.cos(math.radians((south + north) / 2))
    points = [((lon - west) * scale, (lat - south) * 111320) for lat, lon in data["points"]]
    print(len(points), "2015 samples,", data["streets"], "street features")
    for size in (200, 300, 500):
        counts = []
        for dx in range(4):
            for dy in range(4):
                cells = {(math.floor(x / size + dx / 4), math.floor(y / size + dy / 4))
                         for x, y in points}
                counts.append(len(cells))
        print(f"{size} m: {min(counts)}-{max(counts)} occupied cells, "
              f"centre-to-corner {size / math.sqrt(2):.1f} m")


def burst(nodes, mode, rng, loss, drift=0):
    """Three 20-second rounds. A half-duplex desk replies after each decoded request.

    A collision destroys all overlapping uplinks. A downlink preempts later uplinks
    and is lost if any other home transmits over it. No capture or carrier sensing.
    A receipt, not the desk's transmit action, stops a home's retries.
    """
    t = airtime(26, 9)
    turnaround = 0.040
    saved, confirmed = set(), set()
    tx = 0
    # Fixed per-node timing error relative to a common frame anchor.
    offsets = [rng.uniform(-drift, drift) for _ in range(nodes)]
    for attempt in range(1 if mode == "once" else 3):
        starts = []
        for i in range(nodes):
            if i in confirmed:
                continue
            if mode == "slots" and attempt > 0:
                # Enrolled slots, no re-packing after a success. Fits 40 x 0.5 s.
                start = min(20 - 2*t - turnaround, max(0, i * 0.5 + 0.025 + offsets[i]))
            else:
                start = rng.uniform(0, 20 - 2*t - turnaround)
            starts.append((start, i))
        starts.sort()
        busy_until = 0
        for j, (start, i) in enumerate(starts):
            prev = starts[j-1][0] if j else -math.inf
            nxt = starts[j+1][0] if j+1 < len(starts) else math.inf
            if start < busy_until or start - prev < t or nxt - start < t:
                continue
            if rng.random() < loss:
                continue
            saved.add(i)
            tx += 1
            busy_until = start + 2*t + turnaround
            if nxt >= busy_until and rng.random() >= loss:
                confirmed.add(i)
    return len(saved), len(confirmed), tx * t


def stress():
    for sf in (7, 9, 12):
        print(f"SF{sf}, 26 B: {airtime(26,sf)*1000:.1f} ms, 40 request+reply pairs "
              f"{80*airtime(26,sf):.2f} s, 40 replies alone {40*airtime(26,sf):.2f} s")
    for n in (10, 40):
        for mode, drift in (("once", 0), ("random", 0), ("slots", 0), ("slots", 0.1)):
            rng = random.Random(20261228)
            trials = 1000
            rows = [burst(n, mode, rng, 0.1, drift) for _ in range(trials)]
            stored, confirmed, down = (sum(c)/trials for c in zip(*rows))
            all_back = sum(row[1] == n for row in rows) / trials
            print(f"{n:2} {mode:6} +/-{drift*1000:2.0f}ms: saved {stored/n:.1%}, "
                  f"confirmed {confirmed/n:.1%}, all confirmed {all_back:.1%}, "
                  f"mean desk TX {down:.2f}s")


def cost(homes, dedicated, shared_sites, desks, button=1500, shared=8000,
         desk=25000, overhead=0.25, annual=0.18, annual_staff=0):
    # Scenarios only. Maintenance on installed capex, simple undiscounted 3-year cost.
    capital = (dedicated * button + shared_sites * shared + desks * desk) * (1 + overhead)
    recurring = capital * annual + annual_staff
    total = capital + 3 * recurring
    return capital, recurring, total, total / (36 * homes)


if __name__ == "__main__":
    grid()
    stress()
    for scenario, params in [
        ("40 direct", (40, 40, 0, 1)),
        ("200 direct", (200, 200, 0, 2)),
        ("200 mixed", (200, 40, 8, 2)),
        ("200 with 8 bridges AND 200 buttons", (200, 200, 8, 2)),
    ]:
        for staff in (0, 120000):
            print(f"{scenario}, INR {staff}/yr labour: capex %.0f, annual %.0f, "
                  "3-year %.0f, per home/month %.2f" % cost(*params, annual_staff=staff))
