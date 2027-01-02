# Vellam team brief | 2 January 2027

**[Explore the interactive architecture](https://gowtham472.github.io/vellam/)** · Open **Wiring designer** for the [full-screen circuit and simulation](https://gowtham472.github.io/vellam/wiring.html). Choose **Parts list** to download the [Excel quote](field/Vellam-SOS.xlsx) or **Print kit** for the [three A4 sheets](field/Vellam-Print-Kit.pdf). See the [architecture guide](architecture.md) for the E220 implementation.

## Current shared relay prototype

For judges, open [Field system](https://gowtham472.github.io/vellam/#field-demo), select full screen and send the four fictional requests. Houses 1 and 3 prefer Wi-Fi. Houses 2 and 4 prefer Bluetooth. Follow the stored tickets to the officer desk and back. Describe concurrent access as a proposed deployment feature. The [handbook](https://gowtham472.github.io/vellam/Vellam-Handbook.pdf) describes why the current bench setup still requires an operator.

**Offline demonstration.** Open [wiring.html](field/wiring.html) locally. Choose **Wi-Fi → BLE handover** and run the SOS. Watch the phone change from Queued to Saved to Seen, then check the return echo at the desk. Explain that this is a browser simulation. [Drill instructions](field/relay-uart.md#virtual-wiring)

The [E220 drill](../gateway/drill/e220/README.md) uses the ESP32 Wi-Fi page first. For Bluetooth fallback, switch the running relay with BOOT and use the Android app. Both modes share one ticket and queue. A second ESP32 connects the ward laptop by USB. The laptop records each request in SQLite and sends status updates back through the same radio path.

**What the resident sees.** Queued means the relay saved the request. Saved at ward confirms database storage. Operator acknowledged means a person marked the case seen. Team confirmation is separate. A phone echo confirms the client returned the status. It cannot establish that a resident read it.

**Evidence.** [Q49](../decison.md#e220-drill) records software tests with two fictional tickets and simulated wireless links. The firmware compiled and the Android debug APK built. Physical delivery, power endurance and range remain unverified. Radio transmission starts disabled.

## Earlier local Wi-Fi drill

The [local exercise](phone-drill.md) connects a browser to a nearby computer over Wi-Fi with the internet disconnected. The computer saves the test SOS and an operator can reply. No app download, SIM, Bluetooth pairing or household SOS button is required.

### What changed?

Previously the gateway could hold a request during an outage, but a confirmation depended on a cloud server. We then tried a dedicated button per home. The team has chosen shared Wi-Fi and existing phones to reduce household cost. The button and radio experiments remain available for comparison.

| Step | Resident | Local operator |
|---|---|---|
| Join | Scan the Wi-Fi QR or select the network manually. Stay connected if the phone warns about missing internet. | Provide a protected network and the numeric page address. |
| Identify | Open the private card link or enter the test code. Check the house shown. | Issue one private ticket per fictional home. |
| Send | Submit a test SOS. A saved response means this local computer has the case. | Review the case. A retry with the same ticket returns the same case. |
| Check again | Reopen the ticket from any connected phone to check progress. | Mark seen, record mock team acceptance and close the exercise. |

**What works in software.** The English and Tamil page and local desk are built. The automated test submitted 100 requests using 50 fictional tickets. Exactly 50 cases remained. It checked a reply to H017, rejected an invalid ticket and checked that a desk restart preserved the case. These were local software clients.

**What still needs testing.** No 50-phone Wi-Fi trial has run. A local receipt says nothing about a distant ward until a separate link delivers the case there. A shared radio bridge, automatic welcome screen, visitor access, protection of real records and a welfare plan for people unable to use phones remain open. Use fictional cases only.

## What to read

| Document | What it contains |
|---|---|
| [Team brief](team-brief.md) | Share this page first. It is the index for the team. |
| [Q27 in the decision log](../decison.md#phone-only) | Why phones and shared Wi-Fi were chosen. Earlier Q&A preserves the options considered. |
| [Phone drill](phone-drill.md) | Router and Pi setup, private cards, sample budget, instructions and failure tests. |
| [Home router pilot](field/home-routers.md) | Two isolated Wi-Fi networks can share one local desk. Includes the software test, backup power calculations and a physical drill to run. |
| [Phone trial sheet](field/phone-trials.csv) | Blank sheet for measuring joins, retries and correct replies. Never enter a private ticket. |
| [System architecture](architecture.md) | Shared relay, ward return path and current limits. |
| [E220 setup and acceptance checks](../gateway/drill/e220/README.md) | Board provisioning, Android fallback, desk setup and physical drill. |
| [Research review](offline-research.md) | Prior work, welfare checks, coverage, cost and the limits of earlier simulations. |
| [Blackout drill](field/blackout-drill.md) | Test planning, evidence, power and operator handover. Includes earlier button tests. |
| [Budget calculator](field/budget.html) | Download and open locally. Earlier shared-site and button scenarios. See the phone drill for current assumptions. |
| [Receiver examples](field/synthetic-links.csv) | Fictional site data for comparing independent paths. |
| [Button test sheet](field/press-log.csv) | Earlier physical-button test format. |
| [LoRa build](../gateway/drill/lora/README.md) | Separate radio experiment, parts, pins and firmware. |
| [Button setup](../gateway/drill/README.md) | Earlier isolated Wi-Fi button and desk exercise. |
| [Cloud gateway](../gateway/README.md) | Existing Meshtastic-to-server path. |
| [Project overview](../README.md) | Wider flood app and development commands. |
| [Contributor instructions](../AGENTS.md) | How to keep the running Q&A up to date. |

## For developers

For the shared relay, run `python gateway/drill/e220/check_relay.py` and `node gateway/drill/e220/check_page.mjs` from the project root. The following files describe the separate laptop-hosted exercise.

The [resident page](../engine/scripts/offline/phone.html) submits a code to the [resident server](../engine/scripts/offline/phones.ts). The [startup script](../engine/scripts/offline/start.ts) enables this only with `--phones`. The [local desk](../engine/scripts/offline/desk.ts) stores cases and the [operator page](../engine/scripts/offline/console.html) stays on the local computer. Run the [HTTP test](../gateway/drill/check_phones.py) before borrowing phones. The [previous change list](https://github.com/gowtham472/vellam/commit/5256ed414cc97779e066f95f67ce50c5fabdaf23) covers the earlier prototype.
