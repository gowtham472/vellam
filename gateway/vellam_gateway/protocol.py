"""The VL1 SOS code as it travels over the mesh, and the radio's limits.

The gateway does not judge a request: the API parses and triages it, so there is one
implementation of the rules (engine/src/core/sos-code.ts). The gateway only needs to
recognise a VL1 code and its id, to queue it and to tell copies apart. `format_code`
exists for the `encode` command and the simulator.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

VERSION = "VL1"
_CODE = re.compile(r"(?:^|\s)VL1\s+#([A-Za-z0-9-]{8,36})(?:\s|$)", re.IGNORECASE)
_NODE = re.compile(r"^![0-9a-f]{8}$", re.IGNORECASE)
DEPTHS = ("NONE", "ANKLE", "KNEE", "WAIST", "CHEST", "ROOF")

#: A LoRa text message carries about 230 bytes. Anything sent is kept under this.
TEXT_LIMIT = 200


def find_sos_id(text: str) -> str | None:
    """The request id when the text carries a VL1 code, otherwise None."""
    match = _CODE.search(text or "")
    return match.group(1) if match else None


def mentions_code(text: str) -> bool:
    return VERSION in (text or "").upper()


def is_node_id(value: str) -> bool:
    return bool(_NODE.match(value or ""))


def radio_text(text: str) -> str:
    """Plain ASCII under the radio's limit, so every device shows it whole."""
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    ascii_text = "".join(ch for ch in ascii_text if 32 <= ord(ch) <= 126)
    return ascii_text if len(ascii_text) <= TEXT_LIMIT else ascii_text[: TEXT_LIMIT - 3] + "..."


@dataclass(frozen=True)
class Facts:
    depth: str
    people: int = 1
    children: int = 0
    elderly: int = 0
    disabled: int = 0
    medical: bool = False
    injured: bool = False
    rising: bool = False
    can_move_up: bool = True
    battery: int | None = None


def format_code(sos_id: str, lat: float, lon: float, facts: Facts) -> str:
    """The same string engine/src/core/sos-code.ts formatSosCode makes."""
    if facts.depth not in DEPTHS:
        raise ValueError(f"depth must be one of {', '.join(DEPTHS)}")
    flags = ("M" if facts.medical else "") + ("I" if facts.injured else "") + ("R" if facts.rising else "") + ("U" if facts.can_move_up else "")
    parts = [
        VERSION,
        f"#{sos_id}",
        f"{lat:.5f},{lon:.5f}",
        f"D{DEPTHS.index(facts.depth)}",
        f"P{facts.people}",
        f"C{facts.children}",
        f"E{facts.elderly}",
        f"X{facts.disabled}",
        f"F{flags or '-'}",
    ]
    if facts.battery is not None:
        parts.append(f"B{facts.battery}")
    return " ".join(parts)
