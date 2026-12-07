# LoRa SOS demo runbook

Shows the whole path without radios: three households with no phone signal send SOS codes
over the mesh, a rescuer dispatches a boat from the ward console, and the status reaches
the sender's radio. About three minutes.

Run each block in its own terminal, from the repository root.

**1. The API**, with demo keys and an in-memory store:

```powershell
$env:VELLAM_MESH_KEY="demo-mesh-key"; $env:VELLAM_WARD_KEY="demo-ward-key"; npm run dev:api
```

```bash
VELLAM_MESH_KEY="demo-mesh-key" \
VELLAM_WARD_KEY="demo-ward-key" \
npm run dev:api
```

**2. The web app:**

```powershell
npm run dev:web
```

Open http://localhost:5183/#/ward, enter `demo-ward-key`, press **Open the console**. The rescue
queue and the gateway list are empty.

**3. The gateway**, playing the scenario as if a radio heard it:

```powershell
cd gateway
$env:VELLAM_API_URL="http://localhost:8787"; $env:VELLAM_GATEWAY_KEY="demo-mesh-key"
python -m vellam_gateway run --simulate scenarios/demo.txt --gateway-id velachery-roof --name "Velachery roof" --lat 12.9756 --lon 80.2207 --heartbeat 10
```

```bash
VELLAM_API_URL="http://localhost:8787" VELLAM_GATEWAY_KEY="demo-mesh-key" python -m vellam_gateway run --simulate scenarios/demo.txt --gateway-id velachery-roof --name "Velachery roof" --lat 12.9756 --lon 80.2207 --heartbeat 10
```

The terminal shows each message heard on the mesh and each acknowledgement sent back. Point
out: the chat message is ignored; the repeated Velachery SOS is counted once.

**4. In the console** (refreshes every 15 s): t at wo P1 requeststhe top, with the radio
node, signal strength and hops, battery, and why each is P1. The gateway shows Online.

**5. Dispatch:** on the Mudichur request (on the roof, battery 12%), type a note such as
`NDRF boat 2, 15 min` and press **Team on the way**. Within one heartbeat (10 s here) the
gateway terminal prints the message going out to that radio:

```
[gateway -> mesh !5e1f9a20] VL #demo-mudichur-02 P1: TEAM ON THE WAY. NDRF boat 2, 15 min
```

**Talking points**

- No phone network is needed on the sender's side: LoRa radios relay node to node over
  kilometres, on the licence-free 865–867 MHz band.
- The gateway writes every request to disk before anything else; unplug its internet and
  the requests wait and go when it returns (stop step 1, send, restart it).
- The same request by app, SMS and LoRa is one request: the phone makes its id.
- The priority is computed from facts, never chosen by the sender.

**Limits to state honestly:** the demo uses a simulated radio. The driver for real
Meshtastic nodes is written against the official library and its event topics were tested,
but it has not yet run on physical radios. The ward key is a single shared key; per-person
accounts are required before real use.
