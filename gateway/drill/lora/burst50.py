"""Host-only proposal for 50 scheduled homes. No device access or radio transmissions."""
import hashlib
import hmac
import math
import random
import struct

GROUPS, WIDTH = 5, 10
N = GROUPS * WIDTH
PERIOD, GROUP_TIME = 50.0, 10.0
FIRST, SLOT, REPLY = 0.60, 0.45, 5.60
HEADER = struct.Struct(">BBI")  # version, group index, monotonically increasing round
ENTRY = 17  # one state byte and a 16-byte per-home tag
SIZE = HEADER.size + WIDTH * ENTRY


def airtime(size):
    # Semtech SX1276/7/8/9 section 4.1.1.7, SF9 BW125 CR4/5, CRC, explicit, preamble 8.
    blocks = math.ceil((8 * size - 4 * 9 + 28 + 16) / (4 * 9))
    return (8 + 4.25 + 8 + 5 * blocks) * (2 ** 9 / 125000)


SHORT, LONG = airtime(26), airtime(SIZE)


def entry(button, sequence, state, header, position):
    body = b"Vellam-2-receipt" + header + struct.pack(">BIIB", position, button["id"], sequence, state)
    tag = hmac.new(bytes.fromhex(button["key"]), body, hashlib.sha256).digest()[:16]
    return bytes([state]) + tag


def pack_group(group, cycle, saved):
    """At the desk only. Caller supplies only committed (button, sequence, state) by slot."""
    header = HEADER.pack(2, group, cycle)
    return header + b"".join(
        entry(*saved[i], header, i) if i in saved else bytes(ENTRY)
        for i in range(WIDTH))


def verify(button, sequence, minimum, group, cycle, position, frame):
    """Model what one enrolled home checks using only its own credential."""
    header = HEADER.pack(2, group, cycle)
    if len(frame) != SIZE or frame[:HEADER.size] != header or not 0 <= position < WIDTH:
        return 0
    start = HEADER.size + ENTRY * position
    state = frame[start]
    if not 1 <= state <= 4 or state < minimum:
        return 0
    expected = entry(button, sequence, state, header, position)
    return state if hmac.compare_digest(expected, frame[start:start + ENTRY]) else 0


def timing():
    # No other downlinks, relay, or v1 status traffic. Check gaps across the wrap.
    down = [(0, SHORT)] + [(g * GROUP_TIME + REPLY, LONG) for g in range(GROUPS)]
    assert all(t + length + 3.2 <= next_t
               for (t, length), (next_t, _) in zip(down, down[1:] + [(PERIOD, SHORT)]))
    assert SHORT < FIRST and FIRST + (WIDTH - 1) * SLOT + SHORT < REPLY
    assert REPLY + LONG < GROUP_TIME
    tx = sum(d for _, d in down)
    print(f"v1: {SHORT:.6f}s per frame, 50 replies need {N * SHORT:.4f}s TX, "
          f"first reply start to last end >= {N * SHORT + (N - 1) * 3.2:.4f}s.")
    print(f"Proposal: {SIZE} B = {LONG:.6f}s. Ward TX {tx:.6f}s/{PERIOD:g}s = {tx/PERIOD:.3%}. "
          f"Last receipt at {down[-1][0]+LONG:.6f}s for aligned presses and zero losses.")


def simulate(trials, loss, group_loss, drift):
    """All requests ready at the first beacon. Track first verified reply for 3 cycles.
    loss applies independently to a home's beacon, request and return reception.
    group_loss wipes a whole group broadcast. Desk commits in time by assumption.
    A home missing a beacon skips that cycle. No capture. Only unresolved homes retry.
    """
    rng = random.Random(20261229)
    sums = [[0, 0, 0] for _ in range(3)]
    for _ in range(trials):
        saved, back = set(), set()
        for cycle in range(3):
            for g in range(GROUPS):
                starts = []
                for j in range(WIDTH):
                    i = WIDTH * g + j
                    if i in back or rng.random() < loss:
                        continue
                    starts.append((FIRST + j * SLOT + rng.uniform(-drift, drift), i))
                starts.sort()
                blocked = rng.random() < group_loss
                for k, (t, i) in enumerate(starts):
                    if ((k and t - starts[k-1][0] < SHORT)
                            or (k+1 < len(starts) and starts[k+1][0] - t < SHORT)):
                        continue
                    if rng.random() < loss:
                        continue
                    saved.add(i)
                    if not blocked and rng.random() >= loss:
                        back.add(i)
            sums[cycle][0] += len(saved)
            sums[cycle][1] += len(back)
            sums[cycle][2] += int(len(back) == N)
    print(f"Synthetic loss per reception {loss:.0%}, extra whole-group loss {group_loss:.0%}, "
          f"timing +/-{drift*1000:g}ms")
    for cycle, (saved, back, complete) in enumerate(sums, 1):
        print(f"  by {cycle * PERIOD:g}s: saved {saved / (N * trials):.2%}, "
              f"confirmed {back / (N * trials):.2%}, all 50 confirmed {complete}/{trials}")
    return sums


if __name__ == "__main__":
    timing()
    assert simulate(1, 0, 0, 0.05)[0] == [50, 50, 1]
    assert simulate(1, 0, 1, 0.05)[-1] == [50, 0, 0]
    for params in ((0.01, 0, 0.05), (0.05, 0.05, 0.05), (0.05, 0.05, 0.20)):
        simulate(1000, *params)
