"""The gateway: radio in, API out, and back again.

Three loops, each on its own thread, so a slow API never stops the radio being heard:

    radio callback  any VL1 code heard  -> written to the outbox at once
    forwarder       outbox -> POST /mesh/relay -> acknowledgement sent to the node
    heartbeat       POST /mesh/heartbeat every minute -> rescue status sent to the nodes

Plus a watchdog that reconnects the radio if its connection drops. Every loop catches
its own failures: the gateway is meant to run unattended on a roof for a whole monsoon.
"""

from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass

from . import __version__
from .api import PermanentError, TransientError, VellamApi
from .outbox import Heard, Outbox
from .protocol import find_sos_id, is_node_id, mentions_code, radio_text
from .radio import IncomingText, Radio

log = logging.getLogger("vellam.gateway")


@dataclass(frozen=True)
class GatewayConfig:
    gateway_id: str
    name: str
    lat: float | None = None
    lon: float | None = None
    heartbeat_seconds: float = 60.0
    forward_poll_seconds: float = 2.0
    reconnect_seconds: float = 15.0


class Gateway:
    def __init__(self, config: GatewayConfig, radio: Radio, api: VellamApi, outbox: Outbox) -> None:
        self.config = config
        self.radio = radio
        self.api = api
        self.outbox = outbox
        self._wake = threading.Event()
        self._stop = threading.Event()
        self._threads: list[threading.Thread] = []

    # Radio side ---------------------------------------------------------------------------

    def on_text(self, message: IncomingText) -> None:
        """Called on the radio's thread for every text heard. Must be quick and never raise."""
        try:
            if not is_node_id(message.node):
                return
            sos_id = find_sos_id(message.text)
            if sos_id is None:
                if mentions_code(message.text):
                    self._send(message.node, "VL could not read your SOS code. Send it again from the Vellam app.")
                return
            queued = self.outbox.add(Heard(sos_id, message.node, message.text, message.rssi, message.snr, message.hops))
            log.info("SOS %s heard from %s (rssi=%s snr=%s hops=%s)%s", sos_id, message.node, message.rssi, message.snr, message.hops, "" if queued else ", already queued")
            if queued:
                self._wake.set()
        except Exception:
            log.exception("could not queue a message from the radio")

    def _send(self, node: str, text: str) -> bool:
        try:
            self.radio.send_text(radio_text(text), node)
            return True
        except Exception as error:
            log.warning("could not transmit to %s: %s", node, error)
            return False

    # Forwarder ----------------------------------------------------------------------------

    def forward_once(self) -> int:
        """Sends everything due. Returns how many were delivered."""
        delivered = 0
        for item in self.outbox.due():
            heard = item.heard
            payload = {"gatewayId": self.config.gateway_id, "from": heard.node, "text": heard.text}
            for field, value in (("rssi", heard.rssi), ("snr", heard.snr), ("hops", heard.hops)):
                if value is not None:
                    payload[field] = value
            try:
                answer = self.api.relay(payload)
            except TransientError as error:
                self.outbox.failed(item.key, str(error))
                log.warning("SOS %s not delivered yet (attempt %d): %s", heard.sos_id, item.attempts + 1, error)
                continue
            except PermanentError as error:
                if error.status in (401, 403, 503):
                    # A key or setup problem on our side: keep the request and keep trying,
                    # slowly, so it goes the moment the gateway is fixed.
                    self.outbox.failed(item.key, str(error))
                    log.error("API refused the gateway (%s). Check VELLAM_GATEWAY_KEY. SOS %s is kept.", error, heard.sos_id)
                else:
                    self.outbox.rejected(item.key, str(error))
                    log.error("API rejected SOS %s: %s", heard.sos_id, error)
                continue
            self.outbox.delivered(item.key)
            delivered += 1
            reply = answer.get("reply") or ""
            log.info("SOS %s delivered: %s", heard.sos_id, answer.get("priority") or "not accepted")
            if reply:
                self._send(heard.node, reply)
        return delivered

    def _forward_loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.forward_once()
            except Exception:
                log.exception("forwarder failed; continuing")
            self._wake.wait(self.config.forward_poll_seconds)
            self._wake.clear()

    # Heartbeat ----------------------------------------------------------------------------

    def heartbeat_once(self) -> int:
        """Reports to the API and passes rescue status to the mesh. Returns how many updates were sent."""
        payload: dict = {
            "gatewayId": self.config.gateway_id,
            "name": self.config.name,
            "queued": self.outbox.pending_count(),
            "nodesHeard": self.radio.nodes_heard(),
            "radioConnected": self.radio.connected(),
            "version": __version__,
        }
        if self.config.lat is not None and self.config.lon is not None:
            payload["lat"], payload["lon"] = self.config.lat, self.config.lon
        since = self.outbox.get_meta("since")
        if since:
            payload["since"] = since
        try:
            answer = self.api.heartbeat(payload)
        except (TransientError, PermanentError) as error:
            log.warning("heartbeat failed: %s", error)
            return 0
        sent = 0
        unsent = False
        for update in answer.get("updates") or []:
            sos_id, node, revision, text = update.get("id"), update.get("node"), update.get("revision"), update.get("text")
            if not (sos_id and node and isinstance(revision, int) and text):
                continue
            if not self.outbox.update_is_new(sos_id, revision):
                continue
            if self._send(node, text):
                self.outbox.update_sent(sos_id, revision)
                sent += 1
            else:
                unsent = True
        # The window moves on only when every update went out; one that failed is offered
        # again by the next heartbeat, and the revision check stops repeats of the rest.
        if answer.get("serverTime") and not unsent:
            self.outbox.set_meta("since", answer["serverTime"])
        return sent

    def _heartbeat_loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.heartbeat_once()
            except Exception:
                log.exception("heartbeat failed; continuing")
            self._stop.wait(self.config.heartbeat_seconds)

    # Radio watchdog -----------------------------------------------------------------------

    def _watchdog_loop(self) -> None:
        while not self._stop.wait(self.config.reconnect_seconds):
            if self.radio.connected():
                continue
            log.warning("radio disconnected; reconnecting")
            try:
                self.radio.reconnect()
            except Exception as error:
                log.error("reconnect failed: %s", error)

    # Lifecycle ----------------------------------------------------------------------------

    def start(self) -> None:
        log.info("gateway %s (%s) starting, %d request(s) waiting from before", self.config.gateway_id, self.config.name, self.outbox.pending_count())
        self.radio.start(self.on_text)
        for target, name in ((self._forward_loop, "forwarder"), (self._heartbeat_loop, "heartbeat"), (self._watchdog_loop, "watchdog")):
            thread = threading.Thread(target=target, name=name, daemon=True)
            thread.start()
            self._threads.append(thread)

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        for thread in self._threads:
            thread.join(timeout=5)
        self.radio.close()
        self.outbox.close()
        log.info("gateway stopped")

    def run_forever(self) -> None:
        self.start()
        try:
            while not self._stop.is_set():
                time.sleep(1)
        except KeyboardInterrupt:
            pass
        finally:
            self.stop()
