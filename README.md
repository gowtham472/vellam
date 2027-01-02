<p align="center">
  <img src="docs/assets/vellam-cover-generated.png" alt="Vellam: from weather and terrain to local flood preparedness" width="100%" />
</p>

<h1 align="center">Vellam</h1>

[Project handbook · PDF](docs/Vellam-Handbook.pdf) · [Markdown edition](docs/Vellam-Handbook.md) · 2 January 2027. The first 18 chapters cover the offline network and proposed field installation.

[Field system](https://gowtham472.github.io/vellam/#field-demo) · Explore the proposed four-household network in the architecture page. Select **Send all four** to follow local storage, LoRa forwarding and ward acknowledgements. The view illustrates the design without sending real requests.

[Shared ESP32 and E220 offline SOS drill](gateway/drill/e220/README.md) · Wi-Fi page, Android BLE fallback and two-way ward receipts. Software exercise only.

[Wiring designer](https://gowtham472.github.io/vellam/wiring.html) · [Excel parts list](docs/field/Vellam-SOS.xlsx) · [Printable drill kit](docs/field/Vellam-Print-Kit.pdf) · [Instructions and limits](docs/field/relay-uart.md#virtual-wiring)

Choose **Wiring designer** on the [architecture page](https://gowtham472.github.io/vellam/). Use full screen to follow a fictional SOS to the ward and back. The [HTML file](docs/field/wiring.html) also runs offline.

<p align="center"><strong>Understand local flood risk. See the evidence. Coordinate a response.</strong></p>
<p align="center">
  <a href="https://vellam.d3tsllqujf4lwr.amplifyapp.com">Open the live app</a> ·
  <a href="#quick-start">Run locally</a> ·
  <a href="docs/technical-guide.md">Technical guide</a> ·
  <a href="#validation">Validation</a>
</p>
<p align="center">
  <a href="https://github.com/gowtham472/vellam/actions/workflows/ci.yml"><img src="https://github.com/gowtham472/vellam/actions/workflows/ci.yml/badge.svg" alt="CI: type checks, tests and build" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2563eb" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/Node.js-22.18%2B-166534" alt="Node.js 22.18 or newer" />
  <img src="https://img.shields.io/badge/TypeScript-3178c6" alt="TypeScript" />
</p>

Vellam, Tamil for flood, is an open-source flood preparedness app for India. It brings
weather forecasts, terrain, historical flood records and community reports into one local
assessment, then shows the evidence behind it. Chennai has the most detailed coverage,
including mapped 2015 flooding and daily reservoir bulletins.

Residents can inspect the next 48 hours, report water nearby and keep recent answers on
their phone. Volunteers can coordinate check-ins. Ward staff can review street reports,
unanswered prompts and maintenance priorities through a protected console.

> **Research prototype.** Risk levels are explainable heuristics, not validated predictions
> of street flooding. Ensemble percentages describe the share of weather runs reaching a
> level. Follow official warnings and local authorities when making safety decisions.

**[Explore the interactive architecture](https://gowtham472.github.io/vellam/)** · [Team brief](docs/team-brief.md) · [Local Wi-Fi drill](docs/phone-drill.md) · [Project decisions and Q&A](decison.md)

Residents use a phone browser on shared local Wi-Fi. The drill stores fictional calls on a nearby computer. Forwarding those calls to a distant ward and testing 50 physical phones are still pending.

**Background and earlier experiments** · [Chennai design, cost and evidence](docs/offline-research.md) ·
[Build the two-way LoRa link to the ward](gateway/drill/lora/README.md) ·
[Local button drill](gateway/drill/README.md) · [Field tests and site selection](docs/field/blackout-drill.md)

## Explore

[Capabilities](#capabilities) · [How assessments work](#how-assessments-work) ·
[Architecture](#architecture) · [Coverage](#coverage) · [Quick start](#quick-start) ·
[API](#api) · [Deployment](#deployment) · [Validation](#validation) ·
[Contributing](#contributing) · [Credits](#credits)

## Capabilities

| For | Capability | What it provides |
| --- | --- | --- |
| Residents | 48-hour outlook | LOW, WATCH, HIGH or SEVERE in six-hour windows, with source-labelled evidence |
| Residents | Ensemble outlook | The same rules applied to 51 ECMWF forecast members, with the share reaching each threshold |
| Residents | Terrain and coastal context | Upstream drainage area, nearby water, antecedent rain and a heavy-rain/high-tide factor |
| Residents | Maps and historical replays | Flat map, 3D terrain exploration and replays of five Chennai storms |
| Communities | Resident reports | Recent water-depth reports, optional photo assessment and a lasting record of reported flooding |
| Volunteers | Check-ins | Email prompts when a watched street reaches HIGH, confirmation links and backup escalation |
| Ward staff | Protected console | Reports grouped by street, outlook priorities, unanswered check-ins and drain maintenance ranking |
| People in water | SOS | Facts in, priority computed (P1–P4); by app, SMS or LoRa mesh; status and the rescuer's note sent back |
| Rescuers | Rescue queue | Open requests city-wide by priority, people and vulnerability counts, radio signal, dispatch with a note |
| No resident cellular service | LoRa mesh gateway | [Meshtastic relay](gateway/README.md) buffers requests locally. Remote API connectivity is required for the server reply. |
| No external connectivity | Local button drill | [Standalone desk](gateway/drill/README.md) stores test calls, records human review and checks device replies over local UDP. Physical Wi-Fi trials are pending. |
| Residents | Android app | Risk, city grid map and SOS with an offline queue, SMS and LoRa fallbacks ([android/](android/)) |
| Everyone | Offline access | Cached pages and the last five assessments, including previously loaded higher-ground suggestions |
| Everyone | Language support | Resident interface in 13 languages; machine translations need native-speaker review |

<img src="docs/assets/response-system-generated.png" alt="Conceptual response flow: local evidence, resident assessment, volunteer check-in and ward coordination" width="100%" />

These conceptual illustrations explain the product and system; they are not screenshots or measured flood maps. [Vector system overview](docs/assets/response-system.svg) · [Artwork and typography notes](docs/assets/README.md).

## How assessments work

Rules determine each level. Every assessment identifies the data and judgements behind it.

```mermaid
flowchart TD
    Rain["Hourly rain forecast"] --> Class["Rolling 24-hour rain class"]
    Terrain["Terrain, nearby water and upstream land"] --> Exposure["Place exposure"]
    History["Flood history and reservoir context"] --> Exposure
    Tide["Heavy rain coinciding with high tide"] --> Exposure
    Class --> Rules["Rain and exposure rules"]
    Exposure --> Rules
    Rules --> Level["LOW / WATCH / HIGH / SEVERE"]
    Floors["Reservoir releases and recent reports"] --> Level
    Ensemble["51 ECMWF weather runs"] --> Repeat["Repeat the same rules"]
    Repeat --> Outlook["Share of runs reaching each level"]
    Level --> Answer["Assessment, evidence and guidance"]
    Outlook --> Answer
```

- **Upstream land:** a 21 by 21 terrain grid uses D8 drainage tracing and limited depression
  filling to estimate the nearby land draining towards a point. It does not simulate flow
  through the drainage network.
- **Community evidence:** recent nearby reports can raise the level. A report of no water
  never lowers it. Optional photo analysis adds bounded evidence and cannot establish
  where or when an image was taken.
- **Uncertainty:** ensemble shares are not calibrated flood probabilities. Historical
  replays use recorded rainfall and do not include the live ensemble or tide inputs.
- **3D exploration:** the water slider illustrates terrain below a chosen height. It is
  not a predicted inundation depth. Suggested higher ground needs local verification.

See the [technical guide](docs/technical-guide.md#3-how-it-decides) for thresholds,
report aggregation, release floors, photo handling and failure behavior.

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser / installed web app"]
        UI["React + TypeScript"]
        Offline["Service worker + local storage"]
        UI --- Offline
    end
    subgraph Cloud["AWS · ap-south-1"]
        Hosting["Amplify Hosting"]
        Gateway["API Gateway"]
        API["API Lambda"]
        DB[("DynamoDB")]
        Schedule["EventBridge · every 3 hours"]
        Job["Snapshot Lambda"]
        Email["SNS email"]
        Secrets["Parameter Store"]
    end
    Sources["Open-Meteo / Terrain Tiles / OpenStreetMap / Chennai Metro Water"]
    Photo["Cloudflare Workers AI · optional photo check"]
    Hosting --> UI
    UI --> Gateway --> API
    API <--> DB
    API --> Sources
    API --> Secrets
    API --> Photo
    API --> Email
    Schedule --> Job
    Job <--> DB
    Job --> Sources
    Job --> Email
    Email --> People["Residents, volunteers and backup contacts"]
```

The core assessment functions accept plain values and have no network or AWS dependencies.
Source adapters handle external services; the API layer handles caching, reports, alerts
and check-ins. DynamoDB stores hourly assessments, persistent terrain data, expiring reports
and longer-lived flood memory. Reports are applied after the assessment cache so recent
community evidence can appear immediately.

```mermaid
sequenceDiagram
    participant R as Resident
    participant A as API
    participant D as DynamoDB
    participant S as Data sources
    R->>A: Request assessment for a point
    A->>D: Look up hourly assessment
    alt No cached assessment
        A->>S: Fetch weather and missing place data
        S-->>A: Forecast and source observations
        A->>A: Evaluate rules and ensemble
        A->>D: Cache assessment
    end
    A->>D: Read recent nearby reports
    A->>A: Apply report floor
    A-->>R: Level, outlook, evidence and guidance
```

## Coverage

| Input or capability | Chennai | Elsewhere in India |
| --- | --- | --- |
| Forecast, ensemble, terrain and upstream land | Available | Available, subject to source coverage |
| Coastal tide factor | Where applicable | Where applicable |
| Nearby water | Bundled map of 1,704 water bodies | OpenStreetMap lookup |
| 2015 flooded streets | 7,851 mapped streets | Unavailable |
| Reservoir bulletin | Chennai Metro Water | Unavailable |
| Community reports and check-ins | Supported | Supported |
| Validation against documented flooding | Limited historical comparison | Not yet evaluated |

The scheduled map covers 40 major cities and 65 Chennai localities. A map marker represents
one assessment point, not every street in that city. Users can request their own location.

## Quick start

Requires **Node.js 22.18+** and npm. Local development needs internet access for live data,
but no AWS account or API key.

```bash
git clone https://github.com/gowtham472/vellam.git
cd vellam
npm ci
```

Run the API and frontend in separate terminals:

```bash
npm run dev:api
```

```bash
npm run dev:web
```

Open **http://localhost:5183**. The API runs at **http://localhost:8787** with in-memory
storage. Local alerts are printed to the terminal instead of emailed. Photo analysis is
disabled locally; reports are still accepted without a photo verdict.

| Setting | Purpose |
| --- | --- |
| `VITE_API_URL` | Frontend API base URL; defaults to `http://localhost:8787` |
| `VELLAM_WARD_KEY` | Local API access key for `#/ward` |
| `VELLAM_STACK` | Stack used by the web deployment script; defaults to `vellam` |
| `AWS_REGION` | Region used by the web deployment script; defaults to `ap-south-1` |

For example, start the local API with a ward key in PowerShell:

```powershell
$env:VELLAM_WARD_KEY = "choose-a-local-development-key"
npm run dev:api
```

### Development commands

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check both TypeScript workspaces |
| `npm test` | Run the test suite without AWS or network access |
| `npm run build` | Build Lambda bundles and the frontend |
| `npm run verify` | Run type checks, tests and builds |
| `npm run offline` | Start the local drill desk with no cloud dependencies |
| `node engine/scripts/offline/start.ts --phones` | Preview the phone drill on this computer. See the [setup guide](docs/phone-drill.md) for real phones. |
| `npm run backtest` | Replay Cyclone Michaung across Chennai localities |
| `npm run backtest -- 2024-10-15` | Replay another date |

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/assess?lat=13.0827&lon=80.2707` | Assessment, evidence, outlook and guidance |
| GET | `/places` | Listed places |
| GET | `/city` | Stored city snapshot |
| GET | `/track-record?lat=13.0827&lon=80.2707` | Forecast rain compared with recorded rain |
| GET | `/reports?lat=13.0827&lon=80.2707` | Nearby reports |
| GET | `/reservoirs` | Reservoir bulletin |
| POST | `/reports` | Submit a resident report |
| POST | `/alerts` | Subscribe to alerts |
| POST | `/checkins` | Register a volunteer check-in |
| POST | `/checkins/{id}/safe` | Confirm a check-in using its token |
| POST | `/checkins/{id}/remove` | Remove a check-in using its token |
| GET | `/ward` | Ward view; requires `x-ward-key` |

```bash
curl "http://localhost:8787/assess?lat=13.0827&lon=80.2707"
```

See the [router](engine/src/api/router.ts) and [tests](tests) for request validation and
examples. Production API throttling is configured in the [SAM template](infrastructure/template.yaml).

## Deployment

Install and authenticate the AWS CLI and SAM CLI, then review
[`infrastructure/samconfig.toml`](infrastructure/samconfig.toml) for your own stack,
region and Amplify app settings. The checked-in configuration targets the existing Vellam
deployment; change those settings before deploying to another account.

```bash
npm ci
npm run deploy:platform
npm run deploy:web
```

The web deployment reads the API URL from CloudFormation outputs, builds the frontend,
uploads it to Amplify and waits for the deployment result.

Optional production configuration in AWS Systems Manager Parameter Store:

| Parameter | Type | Enables |
| --- | --- | --- |
| `/vellam/ward-key` | SecureString | Protected ward console |
| `/vellam/cloudflare-account-id` | String | Photo analysis account |
| `/vellam/cloudflare-token` | SecureString | Photo analysis authorization |

Without a ward key, the console remains unavailable. Without photo credentials, reports
are saved without an AI verdict. Never commit access keys or tokens. See the
[deployment guide](docs/technical-guide.md#9-deploy-it) for configuration and replay commands.

## Validation

The latest local release check passed **187 tests**, TypeScript checks and production builds.
CI runs these checks on pushes to `main` and on pull requests.

| Evaluation | Observed result | Interpretation |
| --- | --- | --- |
| December 2023 development replay | 17 of 17 documented flooded localities reached HIGH or SEVERE, with 65 of 65 flagged overall | We refined the rule on this storm. [Paired results](docs/accuracy/decision-log.md) cannot establish forecast accuracy. |
| October 2024 replay | 43 SEVERE, 18 HIGH and 4 WATCH across 65 localities | No matched observed-flood dataset was collected for this date |
| [December 2015](docs/backtest-2015-12-01.md) | 65 of 65 localities reached HIGH or SEVERE | [IMD daily totals](docs/accuracy/imd.md) adjust the hourly model. The replay excludes history derived from this same flood. |
| [November 2021](docs/backtest-2021-11-11.md) | 65 of 65 reached HIGH or SEVERE | Outcomes have not been independently labelled. |
| [Cyclone Fengal](docs/backtest-2024-11-30.md) | 61 of 65 reached HIGH or SEVERE | All 7 matched GCC areas were flagged. Two named areas were outside the list. |
| [Dry-day control](docs/backtest-2024-05-01.md) | 65 of 65 stayed LOW | One control cannot establish a false alarm rate. |

See [adding another Indian city](docs/city-data.md) for the data format, validation command and rollout checks. Only Chennai has a detailed production map today.

Read the [December 2023 results](docs/backtest-2023-12-04.md),
[October 2024 results](docs/backtest-2024-10-15.md) and
[evaluation discussion](docs/technical-guide.md#4-what-we-measured).

**Open evaluation work:** calibrated ensemble probabilities, labelled real flood photos,
tide-factor validation, performance outside Chennai, and field feedback from residents and
responders. The system does not model drainage capacity or water flow through streets.
Data can be incomplete or stale, and translations need review.

## Repository map

```text
engine/src/core/       Pure rules: assessment, rain bursts, tide, ensemble, SOS triage and code
engine/src/sources/    Weather, terrain, reservoir, map and photo adapters; circuit breaker
engine/src/pipeline/   Staged jobs: place context, rain with stale fallback, snapshot, city grid
engine/src/features/   Place view, reports, alerts, check-ins, SOS, LoRa mesh, ward console
engine/src/api/        HTTP routing, persistence and Lambda handlers
engine/src/data/       Chennai datasets and major Indian cities
android/              Kotlin + Compose app: risk, map, SOS with offline, SMS and LoRa paths
gateway/              Python LoRa (Meshtastic) gateway: disk outbox, acknowledgements, status back
engine/scripts/       Local server, backend build and historical replays
web/                  React interface, maps, offline support and translations
infrastructure/       SAM template and Amplify deployment script
tests/                Automated tests
docs/                 Production architecture, LoRa demo runbook, technical guide, evaluations
```

## Contributing

Issues and pull requests are welcome. Useful contributions include reproducible flood
observations, source reliability improvements, reviewed translations and accessibility
feedback. For a bug, include the location, date, expected behavior and reproducible steps.
Use synthetic examples when reporting check-in issues and keep personal contact details private.

For code changes, keep assessment rules separate from source adapters, add tests for
behavior changes and run `npm run verify`. Document new thresholds and their evidence.

## Credits

Built by **DoodleByte**: Gowtham K, Jaya Suriya T R and Pranav A S.

Data and infrastructure include Open-Meteo, ECMWF forecasts via Open-Meteo, Terrain Tiles,
OpenStreetMap contributors, the volunteer Chennai flood map and Chennai Metro Water.
Guidance references IMD, NDMA and Tamil Nadu disaster management resources. Product photo
analysis uses Cloudflare Workers AI. See [data sources and licenses](docs/technical-guide.md#10-data-and-licences)
for attribution, frontend assets and third-party terms.

Claude Code assisted with implementation, tests, infrastructure, documentation and interface
translations. The documentation refresh was assisted by Codex. Flood risk levels are
determined by documented rules; the photo model is an optional source of report evidence.

Code is available under the [MIT license](LICENSE). Data and third-party assets retain
their respective licenses.
