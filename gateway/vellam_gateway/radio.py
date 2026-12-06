"""Radios the gateway can listen on.

`MeshtasticRadio` drives a real Meshtastic node over USB serial or Wi-Fi (TCP) with the
official `meshtastic` library. `SimulatedRadio` stands in for it in tests and demos: it
plays a scenario of messages and prints what the gateway transmits.
"""

from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass
from typing import Callable, Protocol

log = logging.getLogger("vellam.radio")


@dataclass(frozen=True)
class IncomingText:
    node: str
    text: str
    rssi: float | None = None
    snr: float | None = None
    hops: int | None = None


Listener = Callable[[IncomingText], None]


class Radio(Protocol):
    def start(self, listener: Listener) -> None: ...

    def send_text(self, text: str, node: str) -> None: ...

    def connected(self) -> bool: ...

    def nodes_heard(self) -> int: ...

    def reconnect(self) -> None: ...

    def close(self) -> None: ...


#: A node counts towards coverage if the gateway heard it within this many seconds.
NODE_RECENT_SECONDS = 2 * 3600


class MeshtasticRadio:
    """A Meshtastic node on USB serial (`device` is a port, or None to find it) or TCP (`host`)."""

    def __init__(self, device: str | None = None, host: str | None = None) -> None:
        self._device = device
        self._host = host
        self._interface = None
        self._listener: Listener | None = None
        self._connected = False
        self._lock = threading.Lock()

    def start(self, listener: Listener) -> None:
        self._listener = listener
        try:
            from pubsub import pub  # installed with meshtastic
        except ImportError as error:  # pragma: no cover - depends on the install
            raise SystemExit("The meshtastic package is not installed. Run: pip install 'vellam-gateway[radio]'") from error
        pub.subscribe(self._on_text, "meshtastic.receive.text")
        pub.subscribe(self._on_up, "meshtastic.connection.established")
        pub.subscribe(self._on_lost, "meshtastic.connection.lost")
        self._open()

    def _open(self) -> None:
        with self._lock:
            if self._host:
                from meshtastic.tcp_interface import TCPInterface

                self._interface = TCPInterface(hostname=self._host)
            else:
                from meshtastic.serial_interface import SerialInterface

                self._interface = SerialInterface(devPath=self._device)
            self._connected = True
            log.info("radio connected via %s", self._host or self._device or "auto-detected serial port")

    # pubsub matches listeners to topics by parameter names: meshtastic sends `interface`
    # on connection topics and `packet` plus `interface` on receive topics.
    def _on_up(self, interface=None) -> None:  # noqa: ARG002
        self._connected = True

    def _on_lost(self, interface=None) -> None:  # noqa: ARG002
        self._connected = False
        log.warning("radio connection lost")

    def _my_node_num(self) -> int | None:
        info = getattr(self._interface, "myInfo", None)
        return getattr(info, "my_node_num", None)

    def _on_text(self, packet: dict, interface=None) -> None:  # noqa: ARG002
        try:
            if packet.get("from") is not None and packet.get("from") == self._my_node_num():
                return
            decoded = packet.get("decoded") or {}
            text = decoded.get("text")
            node = packet.get("fromId")
            if not text or not node or self._listener is None:
                return
            hop_start, hop_limit = packet.get("hopStart"), packet.get("hopLimit")
            hops = hop_start - hop_limit if isinstance(hop_start, int) and isinstance(hop_limit, int) else None
            self._listener(IncomingText(node=node, text=text, rssi=packet.get("rxRssi"), snr=packet.get("rxSnr"), hops=hops))
        except Exception:  # a bad packet must never take the gateway down
            log.exception("could not handle a packet")

    def send_text(self, text: str, node: str) -> None:
        with self._lock:
            if self._interface is None:
                raise ConnectionError("radio not connected")
            # A direct message with a mesh-level acknowledgement, so it is retried hop by hop.
            self._interface.sendText(text, destinationId=node, wantAck=True)

    def connected(self) -> bool:
        return self._interface is not None and self._connected

    def nodes_heard(self) -> int:
        nodes = getattr(self._interface, "nodes", None) or {}
        now = time.time()
        return sum(1 for node in nodes.values() if now - (node.get("lastHeard") or 0) <= NODE_RECENT_SECONDS)

    def reconnect(self) -> None:
        self.close()
        self._open()

    def close(self) -> None:
        with self._lock:
            if self._interface is not None:
                try:
                    self._interface.close()
                except Exception:  # closing a dead port can raise; it is closed either way
                    log.debug("error while closing the radio", exc_info=True)
            self._interface = None
            self._connected = False


class SimulatedRadio:
    """Plays scripted mesh messages and records what the gateway sends.

    A scenario is lines of `<seconds> <!nodeid> <text>`, played in order with those delays;
    blank lines and `#` comments are skipped. With `interactive`, lines typed on standard
    input (`!nodeid text`) are delivered as they are entered.
    """

    def __init__(self, scenario: list[tuple[float, IncomingText]] | None = None, echo: bool = True) -> None:
        self._scenario = scenario or []
        self._echo = echo
        self._listener: Listener | None = None
        self._nodes: set[str] = set()
        self.sent: list[tuple[str, str]] = []
        self.finished = threading.Event()

    @staticmethod
    def parse_scenario(lines: list[str]) -> list[tuple[float, IncomingText]]:
        steps: list[tuple[float, IncomingText]] = []
        for number, raw in enumerate(lines, start=1):
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split(maxsplit=2)
            if len(parts) < 3:
                raise ValueError(f"scenario line {number}: expected '<seconds> <!node> <text>'")
            delay, node, text = parts
            steps.append((float(delay), IncomingText(node=node, text=text, rssi=-105.0, snr=-4.0, hops=1)))
        return steps

    def start(self, listener: Listener) -> None:
        self._listener = listener
        threading.Thread(target=self._play, name="simulated-radio", daemon=True).start()

    def _play(self) -> None:
        for delay, message in self._scenario:
            time.sleep(delay)
            self.deliver(message)
        self.finished.set()

    def deliver(self, message: IncomingText) -> None:
        self._nodes.add(message.node)
        if self._echo:
            print(f"[mesh {message.node} -> gateway] {message.text}", flush=True)
        if self._listener is not None:
            self._listener(message)

    def send_text(self, text: str, node: str) -> None:
        self.sent.append((node, text))
        if self._echo:
            print(f"[gateway -> mesh {node}] {text}", flush=True)

    def connected(self) -> bool:
        return True

    def nodes_heard(self) -> int:
        return len(self._nodes)

    def reconnect(self) -> None:
        return None

    def close(self) -> None:
        return None
