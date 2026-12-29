"""Select a low-cost set of independently powered listener sites for a small drill.

One CSV row per home, site and condition, with disjoint counts from that test.
A success is a round trip to a durable desk within the agreed deadline.
No inference from RSSI, one-way packets, retries, or missing measurements.
"""
import argparse
import csv
from itertools import combinations
from pathlib import Path


def plan(rows, conditions, minimum, threshold):
    sites, homes, good, seen = {}, set(), set(), set()
    for row in rows:
        h, s, condition, group = (row[k].strip() for k in ("home", "site", "condition", "failure_group"))
        cost, n, ok = (int(row[k]) for k in ("installed_inr", "presses", "round_trips_in_time"))
        key = (h, s, condition)
        if not all(key) or not group or cost < 1 or not 0 <= ok <= n or key in seen:
            raise ValueError(f"Invalid counts, label, price or duplicate measurement at {key}")
        if sites.setdefault(s, (cost, group)) != (cost, group):
            raise ValueError(f"Inconsistent price or failure group for {s}")
        seen.add(key)
        homes.add(h)
        if n >= minimum and 100 * ok >= threshold * n:
            good.add(key)
    if not homes or len(sites) > 16:
        raise ValueError("Supply measurements for 1 to 16 sites per planning area")
    eligible = {h: {s for s in sites if all((h, s, c) in good for c in conditions)} for h in homes}
    groups = {s: sites[s][1] for s in sites}

    def independent(h, chosen):
        return len({groups[s] for s in eligible[h].intersection(chosen)}) >= 2

    gaps = sorted(h for h in homes if not independent(h, sites))
    if gaps:
        return gaps, None
    best = None
    for count in range(2, len(sites)+1):
        for chosen in combinations(sorted(sites), count):
            price = sum(sites[s][0] for s in chosen)
            if best and price >= best[0]:
                continue
            if all(independent(h, chosen) for h in homes):
                best = price, chosen
    return [], best


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--conditions", nargs="+", default=["normal", "backup"])
    parser.add_argument("--minimum", type=int, default=30)
    parser.add_argument("--percent", type=float, default=95)
    args = parser.parse_args()
    if args.minimum < 1 or not 0 < args.percent <= 100:
        parser.error("Minimum must be positive and percent must be in (0,100].")
    with args.csv.open(encoding="utf-8-sig", newline="") as data:
        missing, answer = plan(csv.DictReader(data), args.conditions, args.minimum, args.percent)
    if missing:
        print("No qualifying plan. Survey or redesign coverage for:", ", ".join(missing))
        raise SystemExit(1)
    print("Minimum installed listener cost INR", answer[0], "using", ", ".join(answer[1]))
    print("Applies only to measured homes, conditions and declared failure groups.")
