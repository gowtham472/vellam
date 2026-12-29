# Vellam LoRa mesh gateway

For the [standalone button and ward desk drill](drill/README.md), use `npm run offline`
from the repo root. That exercise uses local UDP and has no cloud dependency.
The Meshtastic path below depends on the remote API for the application reply.

Carries SOS requests from places with **no phone network at all** to the Vellam API, and
carries rescue status back to the person who asked.

```mermaid
sequenceDiagram
    participant R as Resident's Meshtastic radio
    participant M as LoRa mesh (other nodes)
    participant G as Vellam gateway (this program)
    participant A as Vellam API
    participant W as Ward console
    R->>M: VL1 #id lat,lon D4 P4 ... (text message)
    M->>G: relayed node to node, up to 3+ hops
    G->>G: written to disk outbox first
    G->>A: POST /mesh/relay (retried until it lands)
    A-->>G: accepted, P1
    G->>R: "VL OK #id P1 ... Saved by server. No team confirmed."
    W->>A: Team on the way, "NDRF boat 2, 15 min"
    G->>A: POST /mesh/heartbeat (every minute)
    A-->>G: status changes for requests this gateway relayed
    G->>R: "VL #id P1: TEAM ON THE WAY. NDRF boat 2, 15 min"
```

## Expected failure handling

| Failure | What happens |
| --- | --- |
| Gateway loses internet | Requests stay in the SQLite outbox (WAL, `synchronous=FULL`) and are sent with exponential backoff, 5 s up to 5 min, when it returns |
| Gateway loses power or crashes | On restart the gateway reopens committed records on intact storage. It cannot receive while unpowered. |
| Wrong or missing gateway key | Requests are **kept** and retried, and the log says to fix the key |
| The same request heard twice, or by two gateways | Counted once: the API dedupes by the request id the phone made |
| Sender never got the acknowledgement and repeats | Heard again more than 30 s after delivery, it is sent again and acknowledged again |
| Radio unplugged or USB reset | Watchdog reconnects every 15 s |
| A status update fails to transmit | Offered again on the next heartbeat; revision numbers stop repeats of the rest |
| Chat on the channel | Ignored; only `VL1` codes are relayed. A broken code gets a reply saying so. |

## Hardware

- A **Meshtastic-compatible LoRa node**: Heltec WiFi LoRa 32 V3, LilyGO T-Beam, RAK WisBlock
  (RAK4631) or similar, about ₹2,000–5,000. Set its region to **IN** (865–867 MHz, the
  licence-free band in India).
- A computer with internet: Raspberry Pi 4 / Zero 2 W, or any Linux, macOS or Windows machine.
- For a rooftop: an outdoor antenna as high as possible, and a battery with solar charging
  so the gateway outlives a grid outage.

Realistic range: a few kilometres between rooftop nodes in a city, much less from street
level. Plan coverage per ward with a few rooftop relay nodes (plain Meshtastic nodes, no
computer needed) feeding one or two gateways.

## Channel and privacy

SOS codes contain a location and the number of vulnerable people. On Meshtastic's public
default channel anyone with a radio can read them. For production, configure a **ward
channel with its own key (PSK)**, programmed into the residents' and volunteers' radios when
they are handed out. Replies from the gateway go as direct messages to the sender.

## Run it

Python 3.10 or newer. The gateway itself uses only the standard library; the radio driver
is the official `meshtastic` package, pinned.

```bash
cd gateway
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -e ".[radio]"

export VELLAM_API_URL=https://your-api VELLAM_GATEWAY_KEY=... VELLAM_GATEWAY_ID=velachery-roof
vellam-gateway run --serial                      # node on USB, port found automatically
vellam-gateway run --serial /dev/ttyACM0         # or name the port
vellam-gateway run --tcp 192.168.1.40            # node on Wi-Fi
```

Without a radio, play a scenario (see `scenarios/demo.txt`):

```bash
vellam-gateway run --simulate scenarios/demo.txt --api-url http://localhost:8787 --gateway-id demo
```

Make a test code:

```bash
vellam-gateway encode --lat 12.9756 --lon 80.2207 --depth WAIST --people 3 --elderly 1 --rising
```

## Install on a Raspberry Pi

```bash
sudo useradd --system --groups dialout vellam
sudo mkdir -p /opt/vellam-gateway /etc/vellam
sudo python3 -m venv /opt/vellam-gateway/venv
sudo /opt/vellam-gateway/venv/bin/pip install "/path/to/vellam/gateway[radio]"
sudo cp deploy/gateway.env.example /etc/vellam/gateway.env && sudo chmod 600 /etc/vellam/gateway.env
sudo nano /etc/vellam/gateway.env                # fill in the key, id, name, location
sudo cp deploy/vellam-gateway.service /etc/systemd/system/
sudo systemctl enable --now vellam-gateway
journalctl -u vellam-gateway -f
```

The API side needs the key in Parameter Store at `/vellam/mesh-gateway-key` (SecureString).
Each gateway appears in the ward console under **LoRa mesh gateways** within a minute.

## Tests

```bash
python -m unittest discover -s tests -v
```

They run the gateway against a fake API with a simulated radio: relay and acknowledgement,
chat ignored, outage and restart, wrong key, status back to the node exactly once, and the
code format byte-for-byte against the engine. Verified separately: the radio driver's
handlers against the real `meshtastic==2.7.11` pubsub topics. Not yet verified: a run on
physical radios.
