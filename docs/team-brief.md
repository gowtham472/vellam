# Vellam team brief | 30 December 2026

**[Explore the interactive architecture](https://gowtham472.github.io/vellam/)** · Select a route, then choose any component to see what it does. Dashed connections are proposed.

**Residents use an ordinary phone.** The new drill connects a browser to a nearby computer over Wi-Fi with the internet disconnected. The computer saves the test SOS and an operator can reply. No app download, SIM, Bluetooth pairing or household SOS button is required.

## What changed?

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
| [System architecture](architecture.md) | What runs on the local computer and where the proposed ward link would go. |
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

The [resident page](../engine/scripts/offline/phone.html) submits a code to the [resident server](../engine/scripts/offline/phones.ts). The [startup script](../engine/scripts/offline/start.ts) enables this only with `--phones`. The [local desk](../engine/scripts/offline/desk.ts) stores cases and the [operator page](../engine/scripts/offline/console.html) stays on the local computer. Run the [HTTP test](../gateway/drill/check_phones.py) before borrowing phones. The [previous change list](https://github.com/gowtham472/vellam/commit/5256ed414cc97779e066f95f67ce50c5fabdaf23) covers the earlier prototype.
