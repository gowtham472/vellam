"""The gateway's disk-backed outbox.

A request heard on the radio is written to SQLite before anything else, so a power cut,
a crash or an internet outage at the gateway never loses it. A forwarding loop sends what
is due and retries with exponential backoff until the API has it.

SQLite in WAL mode with synchronous=FULL: every committed request survives a power cut,
which on a rooftop in a storm is the normal case, not the exception.
"""

from __future__ import annotations

import random
import sqlite3
import threading
import time
from dataclasses import dataclass

#: Seconds before the first retry; doubles per attempt up to MAX_BACKOFF.
FIRST_BACKOFF = 5.0
MAX_BACKOFF = 300.0
#: A request heard again this long after it was delivered is sent again, because the sender
#: repeating it means they never received the acknowledgement.
RESEND_AFTER = 30.0

PENDING = "PENDING"
DELIVERED = "DELIVERED"
REJECTED = "REJECTED"


@dataclass(frozen=True)
class Heard:
    """One SOS heard on the radio."""

    sos_id: str
    node: str
    text: str
    rssi: float | None = None
    snr: float | None = None
    hops: int | None = None


@dataclass(frozen=True)
class Item:
    key: str
    heard: Heard
    attempts: int
    heard_at: float


def backoff(attempts: int) -> float:
    """Exponential with jitter, so many gateways recovering together do not retry in step."""
    base = min(MAX_BACKOFF, FIRST_BACKOFF * (2 ** max(0, attempts - 1)))
    return base * random.uniform(0.8, 1.2)


class Outbox:
    def __init__(self, path: str, clock=time.time) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self._db.execute("PRAGMA journal_mode=WAL")
        self._db.execute("PRAGMA synchronous=FULL")
        self._db.executescript(
            """
            CREATE TABLE IF NOT EXISTS outbox (
                key TEXT PRIMARY KEY,
                sos_id TEXT NOT NULL,
                node TEXT NOT NULL,
                text TEXT NOT NULL,
                rssi REAL, snr REAL, hops INTEGER,
                heard_at REAL NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                next_try REAL NOT NULL,
                state TEXT NOT NULL,
                delivered_at REAL,
                last_error TEXT
            );
            CREATE INDEX IF NOT EXISTS outbox_due ON outbox (state, next_try);
            CREATE TABLE IF NOT EXISTS updates_sent (sos_id TEXT PRIMARY KEY, revision INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            """
        )

    def add(self, heard: Heard) -> bool:
        """Queues a request. Returns False when it is already queued, or was delivered moments ago."""
        key = f"{heard.sos_id}|{heard.node.lower()}"
        now = self._clock()
        with self._lock:
            row = self._db.execute("SELECT state, delivered_at FROM outbox WHERE key = ?", (key,)).fetchone()
            if row is not None:
                state, delivered_at = row
                recent = state == DELIVERED and delivered_at is not None and now - delivered_at < RESEND_AFTER
                if state == PENDING or recent:
                    # Keep the freshest radio reading for the rescuers.
                    self._db.execute("UPDATE outbox SET rssi = ?, snr = ?, hops = ? WHERE key = ?", (heard.rssi, heard.snr, heard.hops, key))
                    return False
            self._db.execute(
                """
                INSERT INTO outbox (key, sos_id, node, text, rssi, snr, hops, heard_at, attempts, next_try, state)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
                ON CONFLICT(key) DO UPDATE SET text = excluded.text, rssi = excluded.rssi, snr = excluded.snr,
                    hops = excluded.hops, heard_at = excluded.heard_at, attempts = 0, next_try = excluded.next_try,
                    state = excluded.state, delivered_at = NULL, last_error = NULL
                """,
                (key, heard.sos_id, heard.node.lower(), heard.text, heard.rssi, heard.snr, heard.hops, now, now, PENDING),
            )
            return True

    def due(self, limit: int = 20) -> list[Item]:
        with self._lock:
            rows = self._db.execute(
                "SELECT key, sos_id, node, text, rssi, snr, hops, attempts, heard_at FROM outbox "
                "WHERE state = ? AND next_try <= ? ORDER BY heard_at LIMIT ?",
                (PENDING, self._clock(), limit),
            ).fetchall()
        return [Item(r[0], Heard(r[1], r[2], r[3], r[4], r[5], r[6]), r[7], r[8]) for r in rows]

    def delivered(self, key: str) -> None:
        with self._lock:
            self._db.execute("UPDATE outbox SET state = ?, delivered_at = ?, last_error = NULL WHERE key = ?", (DELIVERED, self._clock(), key))

    def failed(self, key: str, error: str) -> None:
        with self._lock:
            attempts = self._db.execute("SELECT attempts FROM outbox WHERE key = ?", (key,)).fetchone()
            count = (attempts[0] if attempts else 0) + 1
            self._db.execute(
                "UPDATE outbox SET attempts = ?, next_try = ?, last_error = ? WHERE key = ?",
                (count, self._clock() + backoff(count), error[:500], key),
            )

    def rejected(self, key: str, error: str) -> None:
        with self._lock:
            self._db.execute("UPDATE outbox SET state = ?, last_error = ? WHERE key = ?", (REJECTED, error[:500], key))

    def pending_count(self) -> int:
        with self._lock:
            return self._db.execute("SELECT COUNT(*) FROM outbox WHERE state = ?", (PENDING,)).fetchone()[0]

    def state_of(self, sos_id: str) -> str | None:
        with self._lock:
            row = self._db.execute("SELECT state FROM outbox WHERE sos_id = ? ORDER BY heard_at DESC LIMIT 1", (sos_id,)).fetchone()
        return row[0] if row else None

    def update_is_new(self, sos_id: str, revision: int) -> bool:
        with self._lock:
            row = self._db.execute("SELECT revision FROM updates_sent WHERE sos_id = ?", (sos_id,)).fetchone()
        return row is None or revision > row[0]

    def update_sent(self, sos_id: str, revision: int) -> None:
        with self._lock:
            self._db.execute(
                "INSERT INTO updates_sent (sos_id, revision) VALUES (?, ?) ON CONFLICT(sos_id) DO UPDATE SET revision = excluded.revision",
                (sos_id, revision),
            )

    def get_meta(self, key: str) -> str | None:
        with self._lock:
            row = self._db.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
        return row[0] if row else None

    def set_meta(self, key: str, value: str) -> None:
        with self._lock:
            self._db.execute("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, value))

    def close(self) -> None:
        with self._lock:
            self._db.close()
