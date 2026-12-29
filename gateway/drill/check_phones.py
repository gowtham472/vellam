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
def server(folder):
    with subprocess.Popen(["node","engine/scripts/offline/start.ts","--phones"],
                          cwd=check.ROOT, env={**os.environ, "VELLAM_DRILL_DIR": folder},
                          stdout=subprocess.PIPE, text=True) as proc:
        try:
            ready = [proc.stdout.readline() for _ in range(2)]
            assert any("Resident drill" in line for line in ready)
            assert any("DRILL ONLY" in line for line in ready)
            with (Path(folder)/"phone-cards.csv").open() as f:
                yield list(csv.DictReader(f))
        finally:
            proc.kill()


def ask(card, action="check", echo=0, path="/case", expected=200):
    conn = HTTPConnection("127.0.0.1",8792,timeout=10)
    try:
        conn.request("POST",path,json.dumps(dict(code=card["code"], action=action, echo=echo)),
                     {"Content-Type":"application/json","Origin":"http://127.0.0.1:8792"})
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
