"""Command line for the Vellam LoRa gateway.

    vellam-gateway run --serial            # Meshtastic node on USB, port auto-detected
    vellam-gateway run --serial /dev/ttyACM0
    vellam-gateway run --tcp 192.168.1.40  # Meshtastic node on Wi-Fi
    vellam-gateway run --simulate scenarios/demo.txt
    vellam-gateway encode --lat 13.0418 --lon 80.2341 --depth WAIST --people 3 --elderly 1 --rising

Settings come from flags or the environment (see deploy/gateway.env.example).
"""

from __future__ import annotations

import argparse
import logging
import os
import signal
import sys
import uuid

from .api import VellamApi
from .outbox import Outbox
from .protocol import DEPTHS, Facts, format_code
from .radio import MeshtasticRadio, SimulatedRadio
from .service import Gateway, GatewayConfig


def _env_float(name: str) -> float | None:
    value = os.environ.get(name)
    return float(value) if value not in (None, "") else None


def _run(args: argparse.Namespace) -> int:
    api_url = args.api_url or os.environ.get("VELLAM_API_URL")
    key = os.environ.get("VELLAM_GATEWAY_KEY")
    gateway_id = args.gateway_id or os.environ.get("VELLAM_GATEWAY_ID")
    if not api_url or not key or not gateway_id:
        print("Set VELLAM_API_URL, VELLAM_GATEWAY_KEY and VELLAM_GATEWAY_ID (or pass --api-url and --gateway-id).", file=sys.stderr)
        return 2
    config = GatewayConfig(
        gateway_id=gateway_id,
        name=args.name or os.environ.get("VELLAM_GATEWAY_NAME") or gateway_id,
        lat=args.lat if args.lat is not None else _env_float("VELLAM_GATEWAY_LAT"),
        lon=args.lon if args.lon is not None else _env_float("VELLAM_GATEWAY_LON"),
        heartbeat_seconds=args.heartbeat,
    )
    if args.simulate is not None:
        with open(args.simulate, encoding="utf-8") as handle:
            radio = SimulatedRadio(SimulatedRadio.parse_scenario(handle.readlines()))
    elif args.tcp:
        radio = MeshtasticRadio(host=args.tcp)
    else:
        radio = MeshtasticRadio(device=args.serial or None)
    gateway = Gateway(config, radio, VellamApi(api_url, key), Outbox(args.db or os.environ.get("VELLAM_GATEWAY_DB") or "vellam-gateway.db"))

    def stop(_signum, _frame) -> None:
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, stop)
    gateway.run_forever()
    return 0


def _encode(args: argparse.Namespace) -> int:
    facts = Facts(
        depth=args.depth,
        people=args.people,
        children=args.children,
        elderly=args.elderly,
        disabled=args.disabled,
        medical=args.medical,
        injured=args.injured,
        rising=args.rising,
        can_move_up=not args.cannot_move_up,
        battery=args.battery,
    )
    print(format_code(args.id or uuid.uuid4().hex[:12], args.lat, args.lon, facts))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="vellam-gateway", description="Relay Vellam SOS requests between a LoRa mesh and the Vellam API.")
    parser.add_argument("--log-level", default=os.environ.get("VELLAM_LOG_LEVEL", "INFO"))
    commands = parser.add_subparsers(dest="command", required=True)

    run = commands.add_parser("run", help="run the gateway")
    radio = run.add_mutually_exclusive_group(required=True)
    radio.add_argument("--serial", nargs="?", const="", metavar="PORT", help="Meshtastic node on USB serial; port auto-detected when omitted")
    radio.add_argument("--tcp", metavar="HOST", help="Meshtastic node on the network")
    radio.add_argument("--simulate", metavar="SCENARIO", help="play a scenario file instead of using a radio")
    run.add_argument("--api-url")
    run.add_argument("--gateway-id")
    run.add_argument("--name")
    run.add_argument("--lat", type=float)
    run.add_argument("--lon", type=float)
    run.add_argument("--db", help="outbox database file")
    run.add_argument("--heartbeat", type=float, default=60.0, help="seconds between heartbeats")
    run.set_defaults(handler=_run)

    encode = commands.add_parser("encode", help="print a VL1 SOS code, for testing")
    encode.add_argument("--id")
    encode.add_argument("--lat", type=float, required=True)
    encode.add_argument("--lon", type=float, required=True)
    encode.add_argument("--depth", choices=DEPTHS, required=True)
    encode.add_argument("--people", type=int, default=1)
    encode.add_argument("--children", type=int, default=0)
    encode.add_argument("--elderly", type=int, default=0)
    encode.add_argument("--disabled", type=int, default=0)
    encode.add_argument("--medical", action="store_true")
    encode.add_argument("--injured", action="store_true")
    encode.add_argument("--rising", action="store_true")
    encode.add_argument("--cannot-move-up", action="store_true")
    encode.add_argument("--battery", type=int)
    encode.set_defaults(handler=_encode)

    args = parser.parse_args(argv)
    logging.basicConfig(level=args.log_level.upper(), format="%(asctime)s %(levelname)s %(name)s %(message)s")
    return args.handler(args)


if __name__ == "__main__":
    sys.exit(main())
