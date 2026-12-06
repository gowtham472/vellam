"""The Vellam API, as the gateway calls it. Standard library only."""

from __future__ import annotations

import json
import socket
import urllib.error
import urllib.request
from typing import Any


class TransientError(Exception):
    """The API could not be reached or was temporarily unable to answer: retry later."""


class PermanentError(Exception):
    """The API refused the request for a reason retrying will not fix."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(f"{status}: {message}")
        self.status = status


class VellamApi:
    def __init__(self, base_url: str, gateway_key: str, timeout: float = 10.0) -> None:
        self._base = base_url.rstrip("/")
        self._key = gateway_key
        self._timeout = timeout

    def relay(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self._post("/mesh/relay", payload)

    def heartbeat(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self._post("/mesh/heartbeat", payload)

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        request = urllib.request.Request(
            self._base + path,
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={"content-type": "application/json", "x-gateway-key": self._key, "user-agent": "vellam-gateway"},
        )
        try:
            with urllib.request.urlopen(request, timeout=self._timeout) as response:
                return json.loads(response.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as error:
            body = error.read().decode("utf-8", "replace")
            try:
                message = json.loads(body).get("message", body)
            except ValueError:
                message = body
            # Overload, throttling and server errors pass; a wrong key or a bad request does not.
            if error.code == 429 or error.code >= 500:
                raise TransientError(f"{error.code}: {message}") from error
            raise PermanentError(error.code, str(message)) from error
        except (urllib.error.URLError, socket.timeout, ConnectionError, TimeoutError) as error:
            raise TransientError(str(error)) from error
