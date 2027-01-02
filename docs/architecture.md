# Vellam Architecture

[Open in Vellam on AWS](https://vellam.d3tsllqujf4lwr.amplifyapp.com/#/architecture) · [Standalone diagram](https://gowtham472.github.io/vellam/) · [Compare offline SOS routes](https://gowtham472.github.io/vellam/#offline-sos)

The app route is `#/architecture`. Choose **Wiring designer** beside the route controls to open the [interactive diagram](https://gowtham472.github.io/vellam/wiring.html). Both views support full screen. The designer includes **Parts list** and **Print kit**.

Run `node scripts/export-architecture.mjs` after installing dependencies. For Pages, publish `dist/Vellam-System-Architecture.html` as `gh-pages/index.html` with `dist/wiring.html` and `dist/Vellam-SOS.xlsx` alongside. Keep the three files together when sharing locally. Vite includes the same designer and workbook in the dashboard build. The service worker caches navigation to the designer separately from the dashboard.

## Offline SOS design

The [Field system view](https://gowtham472.github.io/vellam/#field-demo) presents the proposed unattended neighbourhood network. It is separate from the bench wiring designer. **Handbook PDF** opens the [132-page guide](Vellam-Handbook.pdf) next to the architecture. Include `dist/Vellam-Handbook.pdf` beside `index.html` on Pages. The dashboard build also serves the same file. Save the PDF locally before presenting without connectivity.

Four fictional homes share an access point and a BLE service. Each home can change its preferred connection without changing its ticket. The model assumes installed compatible clients, both services available concurrently and sufficient local coverage. When one local service is unavailable, capable phones use the other. If both are lost, unsent requests stay on the phones. Local access terminates at the relay. Only LoRa crosses to the ward receiver. USB connects the receiver to the local desk.

Choose **Send all four** or send individually. Disabling **LoRa** shows local storage until a connection returns. The relay polls by ticket, and repeated transmissions preserve one row per house. **Auto officer** advances saved cases to Seen. Switch it off to have a presenter mark them manually. Phone checks, returned receipts and display echoes remain distinct. Mains and each backup can be switched independently. The diagram retains records through simulated outages. Its memory clears on reload, reset or leaving the view. It has no real dispatch, radio, field database or automatic phone integration.

The [standalone wiring designer](field/wiring.html) illustrates the two assemblies and both directions of this path. Its browser model separates relay storage, ward storage, operator action, phone display and the return echo. It runs independently of the deployed app and firmware. See [model limits](field/relay-uart.md#virtual-wiring).

The [E220 drill](../gateway/drill/e220/README.md) implements direct Wi-Fi and Android BLE access in alternate modes. Both use the same ESP32 non-volatile queue. On the ward laptop SQLite stores cases before returning authenticated receipts. Software tests simulated the wireless links and board storage. Actual radios and phones remain untested.

**One shared LoRa network connects neighbourhood relays to the ward.** The phone uses Wi-Fi first or Bluetooth Low Energy (BLE) as a fallback to reach a nearby relay. The relay combines a local service, persistent storage, a LoRa radio and backup power. A phone needs no dedicated LoRa hardware. The ward radio feeds an offline dashboard.

| Design stage | How residents reach LoRa | Evidence |
|---|---|---|
| Original button | Each home had its own proposed button and radio | Separate software experiment |
| BLE option | Android foreground client reads and writes the relay GATT service | APK built and message handling tested with simulated GATT |
| Current Wi-Fi first | An English drill page talks to the relay through its hotspot | Page script and HTTP handler tested with fictional tickets |

Both phone options use **the same onward route**. The relay sends an authenticated SOS by LoRa to the ward, directly if possible. Only add powered LoRa repeaters after measuring coverage. The ward stores the case and returns a receipt by LoRa. The relay caches the reply so a resident can check over either local method using the private ticket. Human acknowledgement and team assignment are separate updates. Cloud sync can wait for recovery.

### Blackout and recovery

The [two-router drill](field/home-routers.md) uses separate networks. Router A reaches the laptop over Ethernet and B over Wi-Fi. Residents switch manually with the same ticket and alternate address. Both routers need backup and the laptop is a shared failure point.

The Android drill app connects directly to the relay's BLE service. No volunteer phone is required. Hold BOOT on the running relay for two seconds and release to change modes. If contact drops, check the same ticket again. Queued means ward delivery is unconfirmed. Test indoor discovery, permissions and reconnect behaviour on real devices. There is no iOS BLE client yet.

### Proposed unattended neighbourhood relay

Residents should never have to reach an outdoor relay to change modes. Test keeping the hotspot and BLE service available together. A resident who cannot use the Wi-Fi page could open the Android app from home and check the same ticket over BLE. Automatic switching inside an app is a separate feature. Both paths would use the same queue, E220 and ward receiver. Losing range to the relay or losing its power can interrupt both paths.

The [ESP32 coexistence table](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/coexist.html) flags potential instability while Wi-Fi clients join or use an ESP32 hotspot alongside BLE. Compare against a separate battery-backed Wi-Fi access point serving nearby homes, with the relay connected to that local network as a Wi-Fi client and still offering BLE. That option requires different network configuration and additional equipment outside the current quote. Measure indoor coverage, simultaneous requests, reconnects, power use and return receipts before selecting a field design. The current firmware and simulator still use alternate modes.

The drill polls in round-robin order with jitter and one authenticated incident per ticket. The ward deduplicates retries. Only a phone echo advances the displayed delivery confirmation at the desk. Operator acknowledgement and team acceptance are separate. Priority scheduling and cloud reconciliation remain proposed.

The [E220 relay](../gateway/drill/e220/README.md) uses separate firmware from the [earlier household radio experiment](../gateway/drill/lora/README.md). See [Q45](../decison.md#lora-backbone) for the design and [Q49](../decison.md#e220-drill) for implementation evidence.

Older illustrations predate the BLE comparison. [One-page PDF](Vellam-flow.pdf) · [PNG](Vellam-flow.png) · [Four-page PDF](vellam-architecture.pdf)

## Full system and return paths

Solid lines show existing software paths or their inputs. Dashed lines include proposed connections and hardware paths exercised only in simulation. Physical coverage is unverified.

```mermaid
flowchart TB
  R["Resident phone"] --> W["Join local Wi-Fi by QR or manually"]
  R --> A["Web PWA or Android app"]
  R --> SMS["SMS if carrier service works"]
  subgraph Local["Building · isolated drill"]
    W --> P["Regional language page · private ticket"]
    P -->|send or check| H["Resident HTTP service · LAN 8792"]
    H -->|send once per ticket| D["Desk · validate and deduplicate"]
    D <--> S[("Local SQLite")]
    O["Local operator · loopback 8790"] <-->|review and record acceptance| D
    S -->|case state| H
    H -->|label and status| P
  end
  subgraph Relay["E220 prototype · select one access mode"]
    R -.-> AP["ESP32 hotspot · browser"]
    R -.-> BLE["Android app · BLE"]
    AP -.-> Q["Shared ESP32 flash queue"]
    BLE -.-> Q
    Q -.->|cached status| AP
    Q -.->|cached status| BLE
    AP -.-> R
    BLE -.-> R
  end
  subgraph Earlier["Earlier LoRa button experiment"]
    Btn["SOS button and lamps"] <--> TX["LoRa transceiver"]
    TX <--> RX["Ward radio"] <--> RD["Radio desk and operator"]
  end
  subgraph Ward["Ward path · simulated radio link"]
    Q -.-> B["Shared LoRa radio network"]
    B -.-> G["Ward ESP32 · USB bridge"]
    G --> J[("Laptop · verify and save in SQLite")]
    J <--> U["Ward operator · review and update"]
    J -->|receipt or latest status| G
    G -.-> B
    B -.->|verified return| Q
  end
  subgraph Cloud["Connected services"]
    A <-->|shared views| CDN["CloudFront"]
    A <-->|live requests and status| API["HTTP API and Lambda router"]
    SMS --> SG["Provider webhook"] --> API
    M["Legacy mesh gateway · local outbox"] -->|requires uplink| API
    API --> F["Risk pipeline and reports"]
    X["Weather, terrain, water and history"] --> F
    K["Hourly grid and three-hour snapshot jobs"] --> F
    F --> DB[("DynamoDB")]
    DB -->|shared read path via API| CDN
    API <--> C["SOS triage P1–P4 and dispatch"]
    C <--> DB
    C <--> V["Ward console and rescue teams"]
    F --> L["Check-in prompts and volunteer review"]
  end
  A -->|manual radio handoff| M
  J -.->|future reconciliation after outage| C
  L -.-> Z["Proposed Silence Map and welfare escalation"]
```

## Current phone-only blackout drill

~~~text
Resident browser → local Wi-Fi → resident service on LAN port 8792
                                      ↕
                               local desk + SQLite
                                      ↕
                       operator on 127.0.0.1 port 8790
~~~

Both services run on the same computer. The [resident service](../engine/scripts/offline/phones.ts) accepts a test ticket and a send or check action. It maps the ticket to one case, submits sends through the desk's existing packet handler and returns only the fictional house label and state. A check cannot create a case. The operator interface stays on loopback. The browser echoes a status on a later request. An echo cannot establish that a person read the screen.

**Scope.** This laptop-only exercise ends at the local operator. Use the [E220 drill](../gateway/drill/e220/README.md) to test forwarding to the ward and reading the returned status.

[Run the phone drill](phone-drill.md) · [Decision Q27](../decison.md#phone-only) · [Earlier button experiment](../gateway/drill/README.md)

The Meshtastic API architecture below still requires a server connection.

The reference for every feature, how it is built, and why. Each choice below names the
reason it was made and the condition under which it should be revisited. Where something
is not built yet, this document says so in so many words: see
[Production readiness](#production-readiness) for the full list.

Contents: [Product](#product) · [Web app structure](#web-app-structure) · [LoRa mesh](#lora-mesh) · [System overview](#system-overview) ·
[Engine layers](#engine-layers) · [Assessment pipeline](#assessment-pipeline) ·
[Risk rules](#risk-rules) · [City grid](#city-grid-and-the-flood-day-read-path) ·
[SOS and dispatch](#sos-and-dispatch) · [Connectivity ladder](#connectivity-ladder) ·
[Data sources](#data-sources-and-failure-handling) · [Identity and privacy](#identity-and-privacy) ·
[Android app](#android-app) · [Maps and 3D](#maps-and-3d) · [Pipelines](#pipelines) ·
[Stack decisions](#stack-decisions) · [API](#api) · [Production readiness](#production-readiness)

## Product

Vellam serves three people at three moments.

| Who | Before the flood (rain forecast) | During the flood |
| --- | --- | --- |
| Resident | 48-hour outlook for their street, the reasons, what to do, where higher ground is | Report water depth; send an SOS by app, SMS or relay |
| Volunteer | Check-ins on vulnerable people when their street reaches HIGH | Act on check-in prompts; relay SOS from people without data |
| Ward officer / rescuer | Ward console: report clusters, 12-hour priorities, desilting ranking | SOS queue by priority with people counts; move requests through ACKNOWLEDGED → EN_ROUTE → RESCUED |

Two scales are used and must never be confused:

- **Risk level** (LOW, WATCH, HIGH, SEVERE): a forecast for a place.
- **Rescue priority** (P1 to P4): people who need help now.

## System overview

```mermaid
flowchart LR
  subgraph Clients
    Web[Web PWA]
    Android[Android app]
    SMS[Any phone: SMS]
  end
  subgraph Edge
    CDN[CloudFront: grid, snapshot, places]
    GW[HTTP API: throttled per route]
    SmsGw[SMS gateway webhook]
  end
  subgraph Engine["Engine (TypeScript, Lambda)"]
    API[api/router]
    Features[features/*]
    Pipe[pipeline/*]
    Core[core/*: pure rules]
    Src[sources/* + circuit breakers]
  end
  subgraph Jobs[Scheduled jobs]
    Grid[grid: hourly]
    Snap[snapshot + check-ins: 3-hourly]
  end
  DB[(DynamoDB)]
  Ext[Open-Meteo, terrain tiles, Overpass, WRD bulletin, photo model]
  Web --> CDN --> GW
  Android --> GW
  SMS --> SmsGw --> GW
  GW --> API --> Features --> Pipe --> Core
  Pipe --> Src --> Ext
  Features --> DB
  Pipe --> DB
  Grid --> Pipe
  Snap --> Pipe
```

## Engine layers

`engine/src` is split by what each part may depend on. Arrows point only downwards.

| Layer | Contents | May use | Rule |
| --- | --- | --- | --- |
| `core/` | Rules: `assess`, rain classes and bursts, tide, reservoirs, reports floor, `triage`, `sos-code` | nothing | Pure functions, no I/O, no clock. Everything here is unit tested and deterministic. |
| `sources/` | One adapter per outside service; `resilience.ts` circuit breaker | `core` types | Each adapter retries brief failures itself; the breaker stops calling a source that is down. |
| `pipeline/` | Staged jobs: `context`, `rain`, `assess-place`, `snapshot`, `grid` | `core`, `ports` | Decides what is optional, what falls back, and what is cached. |
| `features/` | `place`, `reports`, `alerts`, `checkins`, `sos`, `ward`, `ward-key` | `core`, `pipeline`, `ports` | One file per user-facing capability. |
| `api/` | `http.ts` input readers, `router.ts`, `repository.ts`, `dependencies.ts` (production wiring), Lambda handlers | everything | The only layer that knows about HTTP and AWS. |
| `ports.ts` | `ServiceDependencies`: every outside call | — | Production, the local server and the tests each plug in their own adapters. |

`api/service.ts` re-exports the public surface so the web app and tests have one import
path; it contains no logic.

## Assessment pipeline

`pipeline/assess-place.ts`, for one place:

1. **Context** (`pipeline/context.ts`): terrain, water nearby, the 2015 flood record,
   reservoir upstream, catchment, sea level. Static parts are fetched once and kept forever.
2. **Rain** (`pipeline/rain.ts`): the forecast with 3 days already fallen, or the historical
   record for a replay.
3. **Rules** (`core/assess.ts`): eight 6-hour windows, each a level.
4. **Ensemble**: the same rules on each of 51 ECMWF members, giving the share of runs
   reaching each level.
5. **Quality**: what was stale or missing is attached to the answer.
6. **Cache**: kept for the hour, but only when nothing was degraded, so a degraded answer
   is retried by the next request.

Context, rain and ensemble run in parallel. Residents' reports are applied after the
cache, per request (`features/place.ts`), so a report shows the moment it is sent.

## Risk rules

### How a level is decided

Each window's rain is classed by IMD's 24-hour categories. The place is scored by additive
risk factors (flooded in 2015: +1/+2; low ground, depression, near water, soaked ground,
upstream catchment, heavy rain at high tide: +1 or +2; raised ground: −1), giving NONE,
SOME or HIGH susceptibility. A fixed table crosses the two. Reservoir releases and
residents' reports can only raise the level.

**Added: rain bursts.** A window with 50 mm or more in any 3 hours is treated as at least
heavy rain, even when its 24-hour total is lower. Urban drains overflow on intensity, not
daily totals, and the previous rules ignored intensity entirely (`peakMmPerHour` was
computed and never used). The threshold is a judgement in a named constant
(`BURST_3H_MM`); the backtests are unchanged because both replayed storms were already
extreme over 24 hours.

### What is wrong with the rules, honestly

- **They are not calibrated.** In the Cyclone Michaung development replay, 64 of 65 localities rate
  HIGH or SEVERE. A rule that warns everyone cannot be told apart from one that knows
  something. The backtests cannot measure false alarms because no record says where it
  stayed dry.
- **The inputs are coarse.** The forecast grid is about 10 km; the elevation model is
  90 m and includes rooftops.
- **They can disagree with IMD.** IMD's district colour warnings are official. Vellam should
  never show a level below the official warning for the district. **Not built**: needs a
  machine-readable IMD warning feed. Until then the app tells people to follow official
  warnings.

### Why not replace them with an ML model now

A model needs labelled outcomes (which streets flooded, when, how deep) and there are
almost none: the 2015 crowd map and press reports. A model trained on that would learn
the press, not the water, and would lose the ability to explain itself. The path:

1. Collect labels: resident reports (already stored as a lasting flood record per
   street), Greater Chennai Corporation complaint data, Sentinel-1 radar flood extents.
2. With a few hundred labelled events, fit a calibrated probabilistic model (logistic
   regression or gradient boosting) on the same factors plus rain intensity. Keep the
   rules as the fallback and as the explanation.
3. For physically grounded street-level answers, use C-FLOWS (the Chennai flood warning
   system run by NCCR and the Ministry of Earth Sciences) outputs if they can be obtained,
   rather than building a hydrodynamic model from scratch.

## City grid and the flood-day read path

The problem: on a flood day the whole city opens the app at once. Every per-place request
costs a weather call, and the API was throttled at 2 requests per second for everyone.

The fix, `pipeline/grid.ts`, runs hourly:

1. Lay a grid over the city (`0.01°`, about 1.1 km; about 800 cells for Chennai).
2. Group cells by weather-model cell (`0.1°`) and fetch rain **once per group**: about a
   dozen weather calls instead of 800. The model cannot tell streets a kilometre apart;
   the terrain can, so terrain is still per cell.
3. Assess every cell with the same rules; store one document (about 150 KB).
4. `GET /grid` serves it with `cache-control: public, max-age=300, stale-if-error=86400`.

The first runs fetch terrain for new cells, capped at 250 per run, so the grid fills over
the first few hours and is complete from then on.

**To do before a flood season:** put CloudFront in front of `GET /grid`, `/city` and
`/places` so almost every read is answered at the edge and survives an API outage
(`stale-if-error`). The route throttles in `template.yaml` are the stop-gap.

## SOS and dispatch

### Triage

People describe facts; the server computes the priority (`core/triage.ts`). The app
computes the same one so the sender sees it before sending; a parity test on each side
keeps them identical.

| Fact | Points |
| --- | --- |
| Depth: none / ankle / knee / waist / chest / roof | 0 / 1 / 2 / 4 / 6 / 9 |
| Water still rising | +2 |
| Cannot move up (knee-deep or more) | +2 |
| Any elderly / any disabled / any children | +3 / +3 / +2 |
| Urgent medical need / someone injured | +4 / +4 |
| 6 or more people | +1 |
| Battery 15% or less | +1 |

P1 at 9 points or more, P2 at 6, P3 at 3, otherwise P4. These are P1 whatever the score:
on a roof or above head height; chest-deep with a child, elderly or disabled person;
waist-deep with an injury or medical need.

So knee-deep water with an elder is P3, not P1. It becomes P2 when the water is rising,
and P1 when they also cannot move up. That is deliberate: a vulnerable person in shallow,
stable water with an upper floor is not the first boat's destination. Every point added
is listed in `reasons`, so a ward officer can see why and argue with a weight.

### Request lifecycle

`OPEN → ACKNOWLEDGED → EN_ROUTE → RESCUED`, and any open request can be `CLOSED`
(cancelled by the sender, or closed by a rescuer). Statuses only move forward. A rescuer's
note ("boat team, 20 minutes") is shown to the sender.

### One request, many channels

The phone makes the request id. The same request may arrive by API, by SMS and through a
relay; the server stores it once. A copy without proof of being the sender (the token for
the app, the phone number for SMS) changes nothing and gets the current receipt.

### SMS code `VL1`

```
VL1 #k3f9a2c1 13.04180,80.23410 D3 P5 C1 E2 X0 FMR B23
```

| Token | Meaning |
| --- | --- |
| `VL1` | Format and version |
| `#id` | Request id from the phone, 8–36 letters, digits or dashes |
| `lat,lon` | Five decimals |
| `D0`–`D5` | Depth: none, ankle, knee, waist, chest, roof |
| `P` `C` `E` `X` | People, children, elderly, disabled |
| `F` | Flags: `M` medical, `I` injured, `R` rising, `U` can move up; `F-` for none |
| `B` | Battery percent, optional |

Under 70 characters: one SMS in any encoding. Implemented in `engine/src/core/sos-code.ts`
and `android/.../core/SosCode.kt`, tested against the same strings.

### Storage and the PostGIS decision

SOS records live in DynamoDB (one partition, 7-day expiry after the last change). A city
in a flood produces hundreds to a few thousand requests: well within one partition and a
full scan. **Move to PostgreSQL + PostGIS when** dispatch grows to assignment (which team
takes which request), routing or multi-city scale: those need spatial indexes and
transactions. The repository interface is the seam; features do not change.

### Abuse

Anonymous SOS creation can be spammed. In place: per-route throttling, idempotent ids,
facts validated for consistency. **Not built**: Play Integrity attestation on app
requests, per-device rate limits, and a ward officer action to mark a request as false.

## LoRa mesh

This section describes the separate API-connected Meshtastic experiment. The [offline SOS design](#offline-sos-design) uses a shared relay and an offline ward receiver.

For places where no phone network works at all. Full detail, hardware and install steps
are in [gateway/README.md](../gateway/README.md); the demo is in [demo-lora.md](demo-lora.md).

| Part | Where | What it does |
| --- | --- | --- |
| Sender | Meshtastic radio paired to a phone (the Vellam app's **Send over LoRa mesh** hands the code to the Meshtastic app), or a handheld with a keyboard | Sends the `VL1` code as a text message |
| Mesh | Plain Meshtastic nodes on rooftops | Relay node to node, kilometres per hop |
| Gateway | `gateway/`, Python, on a Raspberry Pi or PC attached to a node by USB or Wi-Fi | Writes every heard request to a SQLite outbox first, posts to `POST /mesh/relay` with backoff, sends the acknowledgement as a direct message, reconnects the radio, reports every minute |
| API | `engine/src/features/mesh.ts` | Parses and triages with the same rules as every channel (`channel: LORA`), keeps the radio path (node, RSSI, SNR, hops, gateway), returns status changes on each heartbeat |
| Ward console | `web/src/components/RescueQueue.tsx` | Queue shows LoRa requests with signal and hops; gateway list shows online, radio connected, nodes heard, requests waiting |

The status path back is what makes this more than a beacon: a dispatcher's "team on the
way" note reaches a person who has no signal, over the same radios.

Why Meshtastic and not custom LoRa firmware: it is open source, runs on cheap off-the-shelf
boards, already handles mesh routing, retries, encryption and the Indian band plan, and has
phone apps residents and volunteers can use today. Building our own radio stack would cost
months and gain nothing for this use.

Security: codes on the public default channel can be read by anyone with a radio. Each
ward should use its own channel key. Gateways share one API key today; per-gateway keys
come with per-person accounts.

## Connectivity ladder

What works in each of the three situations, and what Vellam uses.

| Situation | Channel | Status |
| --- | --- | --- |
| Power and data | App/web → API | Built |
| No power, data still on | Same app: small payloads, no map tiles needed for SOS, battery reported in the request | Built |
| Data gone, SMS works | SOS code by SMS to a gateway number; the phone's SMS app sends it, so the app needs no SMS permission | Built in engine and app; **gateway number and provider not set up** |
| No network at all | Request kept on the phone; WorkManager sends it the moment any network returns | Built |
| No cellular for hours | LoRa mesh (Meshtastic radios, 865–867 MHz): the resident's radio sends the same `VL1` code; rooftop nodes relay it; a gateway ([gateway/](../gateway/README.md)) posts it to `/mesh/relay`, acknowledges over the radio, and relays rescue status back | **Built in software** and tested end to end with a simulated radio; **not yet run on physical radios** |
| Local Wi-Fi in a blackout | Resident browser and local operator exchange fictional cases | Current software drill |
| Wi-Fi out of reach | Switch the shared relay to BLE and use the Android drill app | Software tested with simulated GATT. Physical reception unverified. |

**Why BLE is a fallback.** The resident needs a compatible app and a powered relay within BLE range. The app can reconnect to retrieve the latest verified receipt.
The proposed pilot needs to measure indoor reach, permissions, background operation
and failed returns. Wi-Fi remains the current phone drill. Life-threatening cases should
also be passed to 112 (ERSS), which Vellam supplements and does not replace.

## Data sources and failure handling

| Source | Used for | On failure | Production concern |
| --- | --- | --- | --- |
| Open-Meteo forecast | Rain, 3 days back and 2 ahead | Kept forecast up to 12 h old, answer marked STALE; older: request fails (503 when the breaker is open) | Free API is for non-commercial use with no SLA. Buy the commercial plan or self-host (open source) before launch. Add ECMWF open data or GFS as a second provider. |
| Open-Meteo ensemble | 51-member chances | Left out, named in `quality.missing` | Same |
| Open-Meteo marine | Sea level for tide lock | Left out | Same |
| Open-Meteo elevation | Terrain, once per place | Request fails (no terrain, no rules) | Cached forever after the first fetch |
| AWS terrain tiles | Upstream catchment | Left out | Public dataset |
| Overpass (OSM) | Water near places outside Chennai | Left out | Public, rate-limited; cached forever when found |
| WRD reservoir bulletin | Releases upstream | Left out | Scraped HTML: fragile. Ask WRD for a feed. |
| Cloudflare Workers AI | Photo check on reports | Report kept without a verdict | — |

Every outside call goes through a circuit breaker (`sources/resilience.ts`): after 4
consecutive failures, calls fail at once for 60 s, then one trial call is let through.
Each Open-Meteo endpoint has its own breaker, so a slow ensemble never blocks the forecast.

Clients: the Android app falls back to the last saved answer for the nearest place and the
last grid, each clearly marked with its time. The web app keeps the last five answers.

## Identity and privacy

**This is a launch blocker.** The ward console and the SOS queue are protected by one
shared key for all wards. The SOS queue shows phone numbers and the homes of vulnerable
people. Before production:

- Per-person accounts: Amazon Cognito with phone OTP; roles `resident`, `volunteer`,
  `rescuer`, `ward_officer`, `admin`; each officer and rescuer scoped to their wards.
- An audit log of who viewed and changed each SOS.
- DPDP Act 2023: location plus health status is personal data. A stated purpose, consent
  in the app, retention limits (7 days for SOS, 48 h for reports), and a deletion path.

Already in place: reports carry no identity, photos are discarded after the model reads
them, check-ins store no details of the person, tokens are compared in constant time.

## Web app structure

Each role has its own area, with its own chrome, so a screen only offers the tasks that
belong to the person using it (`web/src/App.tsx`, `web/src/components/Shell.tsx`).

| Area | Routes | Chrome | Why separate |
| --- | --- | --- | --- |
| Public | `#/`, `#/how` | Blue hero navigation | Explains the product and sends each visitor to their role |
| Resident app | `#/map` (full-screen, default), `#/place/…`, `#/report/…`, `#/3d/…`, `#/prepare`, `#/replay` | Floating dock: Map, Prepare, **＋**, Storms, **SOS** | The everyday tasks; SOS one tap from every screen |
| Emergency | `#/sos` | Resident chrome, red header | Call 112 first, then facts, then the fallbacks |
| Volunteer | `#/volunteer` | Resident chrome | Check-ins, LoRa radio, SOS for someone else |
| Responder | `#/ward` | Separate navy console, tabs, no resident navigation | Nothing a resident can reach by mistake, nothing a rescuer must hunt for |
| Email link | `#/safe/…` | Bare | One task: confirm a person is safe |

Quick access: the **＋** button (send SOS, report water here, check my spot, watch over
someone, call 112) and single-key shortcuts (`S`, `M`, `R`, `P`, `V`, `/`, `?`), which never
fire while typing.

Design system (`web/src/theme.css`): blue primary with violet and cyan accents; red reserved
for emergencies; risk levels always carry an icon as well as a colour; squircle corners
through `corner-shape` where supported; icons from Hugeicons (`web/src/icons.tsx`); the cloud
mascot in ten poses. The map is MapLibre GL on OpenFreeMap vector tiles (no key, no
per-load billing), and loads only when opened so the landing and SOS pages stay small.

## Android app

`android/`: Kotlin, Jetpack Compose, minimum Android 8.0.

| Part | Built with | Why |
| --- | --- | --- |
| UI | Compose + Material 3 | Current Android standard; one declarative UI layer |
| Map | MapLibre Native 13 with OpenFreeMap tiles, tilted for 3D buildings | Open source, no per-user billing, offline regions available |
| Location | Play Services fused provider, falling back to the last known fix | Best accuracy per battery; a stale fix beats none in an SOS |
| Network | `HttpURLConnection`, short timeouts | Five endpoints do not justify a library; fewer dependencies |
| Offline | JSON files, written atomically | Survives a dying battery mid-write; Room when queries get richer |
| SOS queue | WorkManager with a network constraint and exponential backoff | Survives app kills and reboots |
| SMS | `ACTION_SENDTO` intent | No SMS permission, which Google Play restricts |

Screens: **Risk** (level, windows, chances, what to do, why, helplines to dial, stale and
offline notices), **Map** (city grid over the map), **SOS** (facts form, live priority, send,
SMS fallback, follow and cancel own requests).

Build: `cd android && ./gradlew assembleDebug`. The API address and SMS number are Gradle
properties (`vellam.apiUrl`, `vellam.smsNumber`). Unit tests include the triage and SMS
code parity tests.

**Not built yet:** rescuer mode (the queue in the app), push notifications (FCM) for status
changes, offline map regions, Bluetooth relay, translations, Play Integrity.

**iOS.** About 95% of phones in India run Android, so Android comes first. When iOS is
built, use Kotlin Multiplatform to share `core/` (triage, SOS code) and the API client
with a SwiftUI app, instead of a second hand-written copy of the rules.

## Maps and 3D

### Why Mapbox's 3D looks better than ours

It is real, and it is mostly data and lighting rather than the engine:

| Mapbox Standard has | Vellam today | Can MapLibre close it? |
| --- | --- | --- |
| Lighting: sun position, shadows, ambient occlusion, dawn/day/dusk/night presets | Flat lighting | Partly. MapLibre has a global light for extrusions and sky/fog; shadows need a deck.gl or three.js layer. |
| Building heights from fused proprietary data, hand-modelled landmarks, roof shapes | OSM footprints; most Chennai buildings have no height tag, so they extrude to one default height and look like uniform boxes | **Yes, the biggest win**: Google Open Buildings 2.5D has estimated heights for Indian cities (CC BY 4.0). Join heights onto footprints, ship as our own vector tiles. |
| High-resolution fused terrain, satellite imagery | 30–90 m elevation; Chennai is flat so it adds little | Hillshade helps a little; imagery is paid anywhere |
| Atmosphere, fog, sky, globe | None in the web 3D view | Yes: MapLibre GL JS 5 supports sky, fog and globe |
| Water drawn as vector polygons | Raster at zoom 14, stretched, so it looks pixelated | Yes: draw connected flood extents as polygons |

**Recommendation.** Keep MapLibre for every map people rely on during a flood: it is open,
works offline, and has no per-load bill that spikes exactly when a flood drives traffic.
Close most of the gap with building heights, sky, fog, lighting and vector water. If
photorealism still matters for the "explore before the storm" view, evaluate Mapbox
Standard (or Google Photorealistic 3D Tiles through Cesium) for that one view only,
behind a feature flag with a hard budget, falling back to MapLibre.

**More important than looks:** the 3D water view paints every pixel below a level blue,
whether or not water can reach it, over an elevation model that includes rooftops. People
may decide where to park their car from it. Before any visual work: fill only from a
water source outward (connected areas), use ground-only elevation where it exists, and
exclude bridges and flyovers from "higher ground for vehicles".

## Pipelines

| Pipeline | Today | Next |
| --- | --- | --- |
| CI | Typecheck, 148 engine tests, web build; Android unit tests, lint and debug build; LoRa gateway tests (GitHub Actions) | Instrumented tests on an emulator for the SOS flow |
| Rule changes | Backtest script, results committed as markdown | Run the backtest in CI on rule changes against recorded weather fixtures (no network), fail if catches drop |
| Deploy | `sam deploy` by hand | Staging stack, deploy on merge to main, production on tag; smoke test `/places`, `/grid`, `/sos` after deploy |
| Data | Python scripts build bundled reference data | Versioned outputs with a changelog; labels pipeline for the future model |
| Load | None | k6 test of a flood-day surge: 5,000 users reading `/grid`, 200 SOS per minute; CloudFront in place |
| Outages | Breakers and stale fallback unit tested | Game day: block each source in staging and check every answer degrades as documented |

## Stack decisions

| Decision | Reason | Revisit when |
| --- | --- | --- |
| Engine stays in TypeScript, not Rust or Go | 3,500 lines; the work is waiting on outside services, not computing. A rewrite would discard 148 tests and the types the web app shares. | Rules must run on the phone offline across platforms: then a Rust core via UniFFI and WASM is justified. |
| AWS Lambda + DynamoDB | Pay per request, zero idle cost, scales to a surge | Dispatch needs spatial queries and assignment → PostGIS |
| MapLibre, not Mapbox | Open, offline, no per-load billing | A single non-critical 3D view, behind a budget |
| Android native (Kotlin), not cross-platform | SOS needs background work, location, SMS intents; Android is ~95% of the market | iOS: Kotlin Multiplatform for shared logic |
| Email alerts via SNS | Already built | Replace with SMS, push and WhatsApp: email is the wrong channel in a flood |

## API

Existing: `GET /places`, `/assess`, `/track-record`, `/reports`, `/reservoirs`, `/city`,
`/ward`; `POST /reports`, `/alerts`, `/checkins`, `/checkins/{id}/{safe|remove}`.

Added:

| Route | Who | Body / headers | Returns |
| --- | --- | --- | --- |
| `GET /grid` | Anyone (cacheable) | — | The hourly city grid |
| `POST /sos` | Sender's app, or a relaying phone (`relayed: true`) | `id`, `lat`, `lon`, facts, optional `contact`, `token` to update | Receipt with priority; `token` only on creation, only to the app |
| `POST /sos/sms` | SMS gateway | `x-gateway-key`; `{ from, text }` | `{ accepted, reply }` to text back, always 200 for a readable gateway call |
| `GET /sos/{id}` | Sender | `x-sos-token` | Receipt: status, priority, rescuer note |
| `POST /sos/{id}/cancel` | Sender | `{ token }` | Receipt |
| `GET /sos` | Ward officer / rescuer | `x-ward-key`; optional `lat`, `lon`, `radius`, `all` | Queue by priority, then longest waiting; totals of people and vulnerable |
| `POST /sos/{id}/status` | Ward officer / rescuer | `x-ward-key`; `{ status, note }` | The updated request |
| `POST /mesh/relay` | LoRa gateway | `x-gateway-key`; `{ gatewayId, from, text, rssi?, snr?, hops? }` | `{ accepted, reply, id?, priority? }`; `reply` is sent back over the radio |
| `POST /mesh/heartbeat` | LoRa gateway, every minute | `x-gateway-key`; `{ gatewayId, name, lat?, lon?, queued, nodesHeard, radioConnected, version, since? }` | `{ serverTime, updates: [{ id, node, revision, text }] }` to pass to the senders |
| `GET /mesh/gateways` | Ward officer | `x-ward-key` | Gateways with `online` (reported in the last 3 minutes) |

Assessments now carry `quality` when degraded: `{ forecast: 'LIVE' | 'STALE',
forecastFetchedAt?, missing: [...] }`, and windows carry `burst3hMm` and `burst`.

## Production readiness

Done:

- [x] Engine split into core, sources, pipeline, features, api with one ports interface
- [x] Circuit breakers per source; stale forecast fallback with the answer marked
- [x] Data quality reported on every degraded answer; degraded answers not cached
- [x] Rain-burst rule
- [x] Hourly city grid with cache headers; per-route throttles for grid and SOS
- [x] SOS: triage, idempotent multi-channel intake, SMS code, rescuer queue, status lifecycle
- [x] Android app: risk, map grid, SOS with offline queue, SMS and LoRa fallbacks; parity tests; CI job
- [x] LoRa mesh: gateway with disk outbox, acknowledgements and status back to the radio; API intake and heartbeats; tested end to end with a simulated radio; CI job
- [x] Ward console rescue queue with dispatch, notes, and gateway health

Blocking a public launch:

- [ ] Per-person accounts, roles and audit log (replace the shared ward key)
- [ ] Commercial or self-hosted weather source, plus a second provider
- [ ] CloudFront in front of cacheable routes
- [ ] SMS gateway provider and number; DLT registration for outbound replies
- [ ] DPDP consent, retention and deletion
- [ ] Native-speaker review of safety text in every language
- [ ] Load test and outage game day in a staging stack

Next:

- [ ] IMD district warning as a minimum level
- [ ] Rescuer mode and FCM push in the Android app; offline map regions
- [ ] Building heights from Open Buildings 2.5D; connected flood fill in the 3D view
- [ ] Labels pipeline, then a calibrated model alongside the rules
- [ ] LoRa field pilot in one ward: physical radios, rooftop relays, a ward channel key, range survey
