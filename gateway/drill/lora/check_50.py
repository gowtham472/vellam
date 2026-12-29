"""Exercise 50 independent SOS identities against the local desk. No radios or RF timing."""
from contextlib import ExitStack
import json
from pathlib import Path
import socket
import sys
import tempfile
import time

from enrol import create_roster
from burst50 import pack_group, verify

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import check
from wire import packet, receipt


def check_groups(buttons, rows):
    # Exercise the proposed format with actual committed rows on the host only.
    for group in range(5):
        ten = buttons[group*10:group*10+10]
        committed = {}
        for slot, button in enumerate(ten):
            row = rows[button["label"]]
            committed[slot] = button, row["seq"], row["state"]
        frame = pack_group(group, 8, committed)
        assert len(frame) == 176
        for j, button in enumerate(ten):
            state = committed[j][2]
            assert verify(button, 1, 1, group, 8, j, frame) == state
            assert not verify(button, 1, state+1, group, 8, j, frame)
            assert not verify(button, 2, 1, group, 8, j, frame)
            assert not verify(button, 1, 1, group, 9, j, frame)
            assert not verify(button, 1, 1, group, 8, (j+1) % 10, frame)
            assert not verify(ten[(j+1) % 10], 1, 1, group, 8, j, frame)
            assert not verify(button, 1, 1, group, 8, j, frame[:-1])
            damaged = bytearray(frame)
            damaged[6 + j*17 + 1] ^= 1
            assert not verify(button, 1, 1, group, 8, j, damaged)
        del committed[0]
        assert not verify(ten[0], 1, 1, group, 8, 0, pack_group(group, 8, committed))
    print("Host-only grouped receipts passed, including missing entries, stale rounds and wrong slots.")


def exercise():
    with tempfile.TemporaryDirectory() as folder, ExitStack() as stack:
        with check.desk(folder):
            assert check.http() == []
        create_roster(folder, 50)
        try:
            create_roster(folder, 50)
        except FileExistsError:
            pass
        else:
            raise AssertionError("Attempted to replace the roster")
        buttons = [json.loads(path.read_text()) for path in sorted((Path(folder) / "homes").glob("*.json"))]
        assert len(buttons) == len({b["id"] for b in buttons}) == len({b["key"] for b in buttons}) == 50
        sockets = []
        for button in buttons:
            sock = stack.enter_context(socket.socket(socket.AF_INET, socket.SOCK_DGRAM))
            sock.settimeout(10)
            sock.connect(check.ADDRESS)
            sockets.append(sock)

        def read(i, level):
            data = sockets[i].recv(128)
            assert receipt(buttons[i], 1, data) == level
            assert not receipt(buttons[i], 2, data)
            return data

        def records():
            rows = check.http()
            assert len(rows) == 50 and all(row["seq"] == 1 for row in rows)
            assert {r["device"]: r["label"] for r in rows} == {b["id"]: b["label"] for b in buttons}
            return {r["label"]: r for r in rows}

        with check.desk(folder):
            # Queue a burst before reading any replies. No deliberate sleep between sends.
            for sock, button in zip(sockets, buttons):
                sock.send(packet(button, 1))
            replies = [read(i, 1) for i in range(50)]
            for i, data in enumerate(replies):
                for j, other in enumerate(buttons):
                    if i != j:
                        assert not receipt(other, 1, data)
                if i % 5:
                    sockets[i].send(packet(buttons[i], 1, 0x81))
            # Ten buttons behave as if the first reply never reached them.
            for i in range(0, 50, 5):
                sockets[i].send(packet(buttons[i], 1))
                assert read(i, 1) == replies[i]
                sockets[i].send(packet(buttons[i], 1, 0x81))
            for _ in range(40):
                rows = records()
                if all(row["echo"] == 1 for row in rows.values()):
                    break
                time.sleep(0.05)
            assert all(r["state"] == r["echo"] == 1 for r in rows.values())
            print("Loopback only: 50 homes on call #1, 10 ignored replies retried, 50 rows and 50 echoes.")
            print("Rejected 2450 wrong-home and 50 wrong-counter receipt checks.")
            case = dict(device=buttons[16]["id"], seq=1)
            check.http(dict(case, action="seen"))
            check.http(dict(case, action="team", team="DRILL-17"))

        with check.desk(folder):
            for sock, button in zip(sockets, buttons):
                sock.send(packet(button, 1))
            for i in range(50):
                read(i, 3 if i == 16 else 1)
            rows = records()
            assert [label for label, r in rows.items() if r["team"]] == ["H017"]
            assert rows["H017"]["team"] == "DRILL-17" and rows["H017"]["echo"] == 1
            print("After restart, only H017 got TEAM_CONFIRMED. No team echo assumed.")
            check_groups(buttons, rows)


if __name__ == "__main__":
    exercise()
