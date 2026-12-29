"""Isolated blackout exercise. Starts and kills only its own test desk; uses ports 8790/8791."""
from contextlib import contextmanager
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from wire import packet, receipt

ROOT = Path(__file__).resolve().parents[2]
ADDRESS = ("127.0.0.1", 8791)


@contextmanager
def desk(folder):
    with subprocess.Popen(
        ["node", "engine/scripts/offline/start.ts"], cwd=ROOT,
        env={**os.environ, "VELLAM_DRILL_DIR": folder}, stdout=subprocess.PIPE, text=True
    ) as proc:
        try:
            if "DRILL ONLY" not in proc.stdout.readline():
                raise RuntimeError("Stop the interactive desk first. Test needs 8790 and 8791.")
            yield json.loads((Path(folder) / "bench.json").read_text())
        finally:
            proc.kill()


def http(action=None, origin="http://127.0.0.1:8790", expected=None):
    conn = HTTPConnection("127.0.0.1", 8790, timeout=4)
    try:
        if action:
            conn.request("POST", "/act", json.dumps(action),
                         {"Origin": origin, "Content-Type": "application/json"})
        else:
            conn.request("GET", "/calls")
        response = conn.getresponse()
        assert response.status == (expected or (204 if action else 200)), response.status
        return json.loads(response.read()) if not action else None
    finally:
        conn.close()


def exercise():
    with tempfile.TemporaryDirectory() as folder, socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as udp:
        udp.settimeout(2)

        def ask(seq, expected):
            udp.sendto(packet(button, seq), ADDRESS)
            raw, sender = udp.recvfrom(128)
            assert sender == ADDRESS and receipt(button, seq, raw) == expected
            assert not receipt(button, seq + 1, raw)
            return raw

        with desk(folder) as button:
            assert http() == []
            for seq in range(1, 501):
                answer = ask(seq, 1)
                if seq % 5 == 0:
                    # Discard the first reply, then retransmit one identical request.
                    assert ask(seq, 1) == answer
                if seq != 500:
                    udp.sendto(packet(button, seq, 0x81), ADDRESS)
            rows = http()
            assert len(rows) == 500 and sum(r["echo"] for r in rows) == 499
            print("500 distinct calls, 100 discarded first replies, 500 saved, 499 echoes.")
        with desk(folder) as button:
            ask(500, 1)
            call = {"device": button["id"], "seq": 500}
            http(dict(call, action="seen"), origin="http://other.invalid", expected=403)
            http(dict(call, action="seen"))
            ask(500, 2)
            udp.sendto(packet(button, 500, 0x82), ADDRESS)
            http(dict(call, action="team", team="DRILL-1"))
            ask(500, 3)
            udp.sendto(packet(button, 500, 0x83), ADDRESS)
            http(dict(call, action="end"))
            ask(500, 4)
            udp.sendto(packet(button, 500, 0x84), ADDRESS)
            for _ in range(20):
                rows = http()
                if rows[-1]["echo"] == 4:
                    break
                time.sleep(0.05)
            assert len(rows) == 500 and rows[-1]["team"] == "DRILL-1" and rows[-1]["echo"] == 4
            print("Restart, retry, cross-origin rejection, operator review, team, close and receipt echo passed.")


if __name__ == "__main__":
    exercise()
