"""Local HTTP test. Stop the interactive desk first. Uses a temporary synthetic roster."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import csv
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import subprocess
import tempfile
import check


@contextmanager
def server(folder, second=None):
    args = ["127.0.0.1", "--also", second] if second else []
    with subprocess.Popen(["node","engine/scripts/offline/start.ts","--phones",*args],
                          cwd=check.ROOT, env={**os.environ, "VELLAM_DRILL_DIR": folder},
                          stdout=subprocess.PIPE, text=True) as proc:
        try:
            ready = [proc.stdout.readline() for _ in range(3 if second else 2)]
            assert sum("Resident drill" in line for line in ready) == (2 if second else 1)
            assert any("DRILL ONLY" in line for line in ready)
            with (Path(folder)/"phone-cards.csv").open() as f:
                yield list(csv.DictReader(f))
        finally:
            proc.kill()


def ask(card, action="check", echo=0, path="/case", expected=200, *, ip="127.0.0.1", origin=None, host=None):
    conn = HTTPConnection(ip,8792,timeout=10)
    try:
        conn.request("POST",path,json.dumps(dict(code=card["code"], action=action, echo=echo)),
                     {"Content-Type":"application/json","Origin":f"http://{origin or ip}:8792",
                      "Host":f"{host or ip}:8792"})
        res = conn.getresponse()
        assert res.status == expected
        if expected == 200:
            body = json.loads(res.read())
            assert set(body)=={"label","state"} and body["label"]==card["label"]
            return body["state"]
    finally:
        conn.close()


with tempfile.TemporaryDirectory() as folder:
    with server(folder) as cards:
        assert len(cards)==50 and ask(cards[0])==0 and check.http()==[]
        ask({"code":"invalid"},expected=403)
        for route in ("/act","/calls"):
            ask(cards[0],path=route,expected=403)
        with ThreadPoolExecutor(max_workers=50) as pool:
            assert list(pool.map(lambda c:ask(c,"send"), cards*2))==[1]*100
        rows=check.http()
        assert len(rows)==50
        case=next(r for r in rows if r["label"]=="Phone-H017")
        check.http(dict(device=case["device"],seq=1,action="seen"))
        assert ask(cards[16])==2 and ask(cards[17])==1
        assert ask(cards[16],echo=2)==2
    with server(folder) as cards2:
        assert cards==cards2 and ask(cards[16])==2
        assert len(check.http())==50 and sum(r["echo"] for r in check.http())==2
    print("PASS: 50 tickets, 100 submissions, 50 cases, targeted return, echo, restart, invalid ticket and operator isolation.")


# Two local addresses simulate the application endpoints, not physical networks.
a, b = "127.0.0.1", "127.0.0.2"
with tempfile.TemporaryDirectory() as folder:
    for invalid in (a, "0.0.0.0", "203.0.113.5"):
        result = subprocess.run(["node", "engine/scripts/offline/start.ts", "--phones", a, "--also", invalid],
                                cwd=check.ROOT, env={**os.environ, "VELLAM_DRILL_DIR": folder},
                                capture_output=True, timeout=10)
        assert result.returncode != 0 and not (Path(folder)/"phone-cards.csv").exists()
    with server(folder, b) as cards:
        assert len(cards) == 50
        for card in cards:
            assert card["url"] == f"http://{a}:8792/#{card['code']}"
            assert card["alternate_url"] == f"http://{b}:8792/#{card['code']}"
        ask(cards[0], "send", ip=b, origin=a, expected=403)
        ask(cards[0], "send", ip=b, host=a, origin=a, expected=403)
        ask(cards[0], path="/calls", ip=b, expected=403)
        assert check.http() == []
        assert ask(cards[16], "send", ip=a) == 1
        assert ask(cards[16], ip=b) == 1 and ask(cards[17], ip=b) == 0
        with ThreadPoolExecutor(max_workers=50) as pool:
            jobs = [pool.submit(ask, c, "send", ip=ip)
                    for i, c in enumerate(cards) for ip in (a,b) if (i, ip) != (16, a)]
            assert [job.result() for job in jobs] == [1]*99
        rows = check.http()
        assert len(rows) == 50
        case = next(r for r in rows if r["label"]=="Phone-H017")
        check.http(dict(device=case["device"],seq=1,action="seen"))
        assert ask(cards[16], ip=b) == ask(cards[16], ip=a) == 2
        assert ask(cards[17], ip=b) == 1
    with server(folder) as one:
        assert "alternate_url" not in one[0] and ask(one[16]) == 2 and len(check.http()) == 50
    print("PASS: two loopback addresses, 100 submissions, 50 cases, shared status, listener isolation and single-address restart.")
