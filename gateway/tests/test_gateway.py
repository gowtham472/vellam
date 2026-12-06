"""Gateway behaviour without a radio: a simulated radio and a fake API in a thread."""

from __future__ import annotations

import json
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from vellam_gateway.api import VellamApi
from vellam_gateway.outbox import Heard, Outbox
from vellam_gateway.protocol import TEXT_LIMIT, Facts, find_sos_id, format_code, radio_text
from vellam_gateway.radio import IncomingText, SimulatedRadio
from vellam_gateway.service import Gateway, GatewayConfig

CODE = "VL1 #lora-made-id-1 13.04180,80.23410 D4 P3 C1 E0 X0 FR B40"


class FakeApi(BaseHTTPRequestHandler):
    """Answers like the engine's /mesh routes. `mode` switches it between up, down and wrong key."""

    mode = "up"
    relayed: list[dict] = []
    heartbeats: list[dict] = []
    updates: list[dict] = []

    def do_POST(self) -> None:  # noqa: N802 - http.server naming
        body = json.loads(self.rfile.read(int(self.headers["content-length"])) or b"{}")
        if FakeApi.mode == "down":
            return self._reply(503, {"message": "down"})
        if FakeApi.mode == "badkey" or self.headers.get("x-gateway-key") != "k":
            return self._reply(401, {"message": "The gateway key is not correct"})
        if self.path == "/mesh/relay":
            FakeApi.relayed.append(body)
            sos_id = find_sos_id(body["text"])
            return self._reply(200, {"accepted": True, "id": sos_id, "priority": "P1", "reply": f"VL OK #{sos_id} P1"})
        if self.path == "/mesh/heartbeat":
            FakeApi.heartbeats.append(body)
            return self._reply(200, {"serverTime": "2026-12-06T20:05:00.000Z", "updates": FakeApi.updates})
        return self._reply(404, {"message": "no route"})

    def _reply(self, status: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args) -> None:  # keep test output quiet
        pass


class GatewayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeApi)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.server.server_address[1]}"

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()

    def setUp(self) -> None:
        FakeApi.mode, FakeApi.relayed, FakeApi.heartbeats, FakeApi.updates = "up", [], [], []
        self.dir = tempfile.TemporaryDirectory()
        self.db = os.path.join(self.dir.name, "outbox.db")
        self.radio = SimulatedRadio(echo=False)
        self.gateway = self._gateway()

    def tearDown(self) -> None:
        self.gateway.outbox.close()
        self.dir.cleanup()

    def _gateway(self) -> Gateway:
        return Gateway(GatewayConfig("gw-test", "Test roof", 13.0, 80.2), self.radio, VellamApi(self.url, "k", timeout=3), Outbox(self.db))

    def hear(self, text: str, node: str = "!a1b2c3d4") -> None:
        self.gateway.on_text(IncomingText(node=node, text=text, rssi=-110.0, snr=-6.5, hops=2))

    def test_relays_an_sos_and_acknowledges_over_the_radio(self) -> None:
        self.hear(CODE)
        self.assertEqual(self.gateway.forward_once(), 1)
        self.assertEqual(FakeApi.relayed[0], {"gatewayId": "gw-test", "from": "!a1b2c3d4", "text": CODE, "rssi": -110.0, "snr": -6.5, "hops": 2})
        self.assertEqual(self.radio.sent, [("!a1b2c3d4", "VL OK #lora-made-id-1 P1")])

    def test_ignores_chat_and_answers_a_broken_code(self) -> None:
        self.hear("hello everyone")
        self.hear("VL1 please help")
        self.assertEqual(self.gateway.forward_once(), 0)
        self.assertEqual(FakeApi.relayed, [])
        self.assertEqual(len(self.radio.sent), 1)
        self.assertIn("could not read", self.radio.sent[0][1])

    def test_counts_a_repeated_message_once_while_it_waits(self) -> None:
        self.hear(CODE)
        self.hear(CODE)
        self.assertEqual(self.gateway.outbox.pending_count(), 1)

    def test_keeps_the_request_through_an_outage_and_a_restart(self) -> None:
        FakeApi.mode = "down"
        self.hear(CODE)
        self.assertEqual(self.gateway.forward_once(), 0)
        self.assertEqual(self.gateway.outbox.pending_count(), 1)
        # The gateway restarts: a new process opens the same outbox.
        self.gateway.outbox.close()
        self.gateway = self._gateway()
        self.assertEqual(self.gateway.outbox.pending_count(), 1)
        FakeApi.mode = "up"
        self.gateway.outbox._db.execute("UPDATE outbox SET next_try = 0")  # skip the backoff wait
        self.assertEqual(self.gateway.forward_once(), 1)
        self.assertEqual(self.gateway.outbox.pending_count(), 0)

    def test_keeps_the_request_when_the_key_is_wrong(self) -> None:
        FakeApi.mode = "badkey"
        self.hear(CODE)
        self.gateway.forward_once()
        self.assertEqual(self.gateway.outbox.state_of("lora-made-id-1"), "PENDING")

    def test_passes_rescue_status_to_the_node_once(self) -> None:
        FakeApi.updates = [{"id": "lora-made-id-1", "node": "!a1b2c3d4", "revision": 2, "text": "VL #lora-made-id-1 P1: TEAM ON THE WAY"}]
        self.assertEqual(self.gateway.heartbeat_once(), 1)
        self.assertEqual(self.gateway.heartbeat_once(), 0)
        self.assertEqual(self.radio.sent, [("!a1b2c3d4", "VL #lora-made-id-1 P1: TEAM ON THE WAY")])
        beat = FakeApi.heartbeats[-1]
        self.assertEqual(beat["gatewayId"], "gw-test")
        self.assertEqual(beat["since"], "2026-12-06T20:05:00.000Z")
        self.assertTrue(beat["radioConnected"])


class ProtocolTest(unittest.TestCase):
    def test_code_matches_the_engine_byte_for_byte(self) -> None:
        facts = Facts(depth="WAIST", people=2, elderly=1, medical=True, rising=True, battery=23)
        self.assertEqual(format_code("k3f9a2c1", 13.0418, 80.2341, facts), "VL1 #k3f9a2c1 13.04180,80.23410 D3 P2 C0 E1 X0 FMRU B23")

    def test_finds_the_id_inside_other_text(self) -> None:
        self.assertEqual(find_sos_id(f"fwd: {CODE}"), "lora-made-id-1")
        self.assertIsNone(find_sos_id("VL1 no id here"))

    def test_radio_text_is_ascii_and_short(self) -> None:
        text = radio_text("é" * 10 + "x" * 400)
        self.assertLessEqual(len(text), TEXT_LIMIT)
        self.assertTrue(text.isascii())


class OutboxTest(unittest.TestCase):
    def test_resends_a_delivered_request_heard_again_later(self) -> None:
        now = [1000.0]
        with tempfile.TemporaryDirectory() as folder:
            outbox = Outbox(os.path.join(folder, "o.db"), clock=lambda: now[0])
            heard = Heard("lora-made-id-1", "!a1b2c3d4", CODE)
            self.assertTrue(outbox.add(heard))
            outbox.delivered(outbox.due()[0].key)
            now[0] += 10
            self.assertFalse(outbox.add(heard), "a repeat seconds after delivery is the same transmission")
            now[0] += 60
            self.assertTrue(outbox.add(heard), "a repeat a minute later means the sender missed the acknowledgement")
            outbox.close()


if __name__ == "__main__":
    unittest.main()
