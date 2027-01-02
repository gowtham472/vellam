# Vellam: three-minute live demo

The whole system on one laptop: the web app for residents, the SOS path, the LoRa mesh
gateway (simulated radio), and the responder console. Rehearse it twice; it is tight.

## Before you present (10 minutes earlier)

Open three terminals at the repository root (PowerShell).

**Terminal 1, the API.** Builds the live city snapshot on start, about 40 seconds:

```powershell
$env:VELLAM_MESH_KEY="demo-mesh-key"; $env:VELLAM_WARD_KEY="demo-ward-key"; npm run dev:api
```

Wait for `City snapshot ready`.

**Terminal 2, the web app:**

```powershell
npm run dev:web
```

**Warm everything up**, so nothing loads on stage:

1. Open http://localhost:5183/#/replay/2023-12-04 once. The first visit builds the Cyclone
   Michaung replay (about 15 seconds) and caches the map tiles.
2. Open http://localhost:5183/#/sos and **allow location** when the browser asks.
3. In a second browser tab, open http://localhost:5183/#/ward, enter `demo-ward-key`, press
   **Open the console**. Leave this tab ready.
4. Theme: light (moon/sun button). Browser zoom 100%, window full screen.
5. In terminal 3, `cd gateway` and type this command, **without pressing Enter**:

```powershell
$env:VELLAM_API_URL="http://localhost:8787"; $env:VELLAM_GATEWAY_KEY="demo-mesh-key"; python -m vellam_gateway run --simulate scenarios/demo.txt --gateway-id velachery-roof --name "Velachery roof" --lat 12.9756 --lon 80.2207 --heartbeat 10
```

Start the demo on http://localhost:5183/#/ in tab 1.

## The run (3:00)

| Time | Show | Say (in your own words) |
| --- | --- | --- |
| **0:00 to 0:20** | **Landing hero.** Scroll once to **Start where you are** (the four roles). | "Floods in Chennai come with 48 hours of warning nobody can read street by street, and they take the phone network down when people most need help. Vellam does both halves: know before the water, get help when it comes. Each role has its own space." |
| **0:20 to 0:55** | Click **Check my street**, then the dock's **Storms**, then **Cyclone Michaung**. 55 red pins pulse. Tap the first carousel card; the card points at its pin. | "This is 4 December 2023, replayed through the same rules. The most urgent places come first along the bottom. Each six-hour window has a level, and every level comes with its reasons." |
| **0:55 to 1:15** | **Full outlook** on the card: the level, the windows, **Why** (evidence). Press **M** to go back. | "Rain from the forecast, terrain, the 2015 flood record, reservoirs, the tide. Rules you can read, not a black box." |
| **1:15 to 1:25** | Press the **＋** in the dock, then close it. Press **?** for the shortcuts. | "In an emergency every action is one tap or one key: report water, check my spot, call 112, SOS." |
| **1:25 to 1:55** | Press **S**. Set **Waist**, **Elderly +1**, **Water still rising**. The priority turns **P1**. Press **Send SOS**: the green "Sent" card appears. | "People give facts, never a priority; asked to choose, everyone chooses the worst. Vellam computes it the same way for everyone: waist-deep, rising, an elderly person, so P1." |
| **1:55 to 2:20** | Terminal 3: press **Enter**. Messages arrive "from the mesh", and acknowledgements go back. | "Now the hard case: no phone network at all. LoRa radios relay the same code kilometres to a rooftop gateway. It writes every request to disk first, posts it, and answers over the radio. Ordinary chat on the channel is ignored, and a repeat is counted once." |
| **2:20 to 2:50** | Switch to the **responder tab**, press **Refresh**. The queue shows the web SOS and the LoRa requests, P1 first, with radio signal and hops. On the Mudichur request, type `Boat 2, 15 min`, press **Team on the way**. Terminal 3 prints it going out to that radio within 10 s. | "The ward sees one queue, whatever channel each request came by. Dispatch with a note, and it reaches someone with no signal, over the same radios." |
| **2:50 to 3:00** | Back to the SOS tab: "Rescue team: …" on your own request if you dispatched it too. | "Forecast to rescue in one system. It supplements 112 and official warnings, it shows its reasons, and it keeps working when the network does not." |

## If something goes wrong

| Problem | Recovery |
| --- | --- |
| The map is blank | Wait three seconds for tiles; or reload. Keep talking over the landing page meanwhile. |
| The replay shows "being prepared" | It is still building: press **Try again** after ten seconds. |
| SOS says "Location needed" | Press **Try again** and allow location. Fallback: skip to the LoRa part, which needs no location. |
| The terminal 3 command fails | Show the responder console's queue with the web SOS only; mention the gateway was tested end to end. |
| The responder says the key is wrong | Re-enter `demo-ward-key`. |

## What to say if asked

- **Is it accurate?** Every answer names its data and shows its reasoning: the rain model and
  the 9 km cell it came from, the elevation model, the rules version, and each rule that fired.
  Checked against gauges, the 2023 replay's rain is close on the worst 24 hours (193 mm against
  196 mm at Meenambakkam) but about 35% low over three days; the 2015 record sees only 15% of the
  rain, and the app says so. The revised 2023 replay flagged 64 of 65 localities, including
  all 17 documented flooded locations. We used this event to refine the rule. We still need
  independent storm forecasts and confirmed dry locations to measure false alarms.
- **Does LoRa really work?** The gateway runs on the official Meshtastic library and was
  tested end to end with a simulated radio; a field pilot with real radios is the next step.
- **Who can see the rescue queue?** Today, anyone with the ward key. Per-person accounts and
  an audit log are required before real use.
