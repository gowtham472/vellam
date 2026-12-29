# Vellam team brief | 29 December 2026

## What changed?

**Before**, a phone could pass an SOS to a radio. The gateway could keep it while the internet was down, but the resident had to wait for the cloud server to accept it before getting a confirmation.

**Now**, we have a separate offline prototype. The proposed hardware is a home button, two LoRa radios and a Raspberry Pi at the ward office. The software on the Pi can save a call and send a reply locally. The original internet service remains available.

Imagine H017 and H018 both send their first SOS. The desk sees two houses. If H017 sends the same SOS again because its reply was lost, the desk still has only two cases. A reply to H017 cannot light up H018's button. A saved call, a human review and a team's acceptance are three different milestones.

**What we tested.** Fifty simulated homes produced 50 distinct cases. We deliberately ignored ten replies and retried. No extra cases appeared. We also restarted the desk and checked that only H017 received its team update.

**What still needs proof.** Real radios may talk over one another. Giving each home a turn and sending replies in groups of ten has only been simulated. A Proteus-style circuit is still pending. We have no measured street range or real 50-radio test. The ₹2,988 direct and ₹4,122 relay estimates assume borrowed equipment, including the Pi and power. They cover a one-home demonstration.

## Does every home need a button?

**No. Keep phone reporting as the default.** A phone lets a resident report a changing location, water depth and medical needs. When public networks fail, test a nearby battery-backed Wi-Fi point that accepts calls locally and forwards them to the ward by radio. This phone bridge is proposed. A phone alone cannot use the kit’s LoRa channel.

The case for a dedicated button is a person who needs a way to call from inside the home when the family phone is away, unusable or inaccessible and a shared call point is out of reach. Offer one by consent only after testing the return signal, accessible controls, backup power, maintenance and operator response. Someone who cannot press a button also needs a welfare-check plan.

At an assumed ₹1,500 per equipped home, 50 buttons cost ₹75,000. Ten cost ₹15,000. The ₹60,000 difference is a hardware allowance, not net savings. Price the shared equipment, power and staffing too. Ten is an example, not a limit on eligibility. [See Q26 for the trade-offs and trial](../decison.md#phones).

## Reading order

Everyone should start with the first two items. The other documents are grouped by task. Paths refer to the project root. The reading pack contains the documents and planning files only. Links to source code and older reference material require the repository.

| File | Change | Who should read it and why |
|---|---|---|
| [decison.md](../decison.md) | New | Everyone. Q01–Q08 cover 50 homes, acknowledgements, the link and cost. Q24 covers circuit simulation. |
| [docs/offline-research.md](offline-research.md) | New | Everyone. Research, alternatives, weak points and what still needs testing. |
| [gateway/drill/lora/README.md](../gateway/drill/lora/README.md) | New | Hardware. Parts, pins, programming, direct radio and optional relay. |
| [gateway/drill/README.md](../gateway/drill/README.md) | New | Software. Run the local desk and the short-range Wi-Fi drill. |
| [docs/field/blackout-drill.md](field/blackout-drill.md) | New | Test leads. How to run a drill and count failures. |
| [docs/field/press-log.csv](field/press-log.csv) | New | Testers. Blank results sheet for every planned press. |
| [docs/field/synthetic-links.csv](field/synthetic-links.csv) | New | Site planners. Fictional data for comparing receiver locations. |
| [docs/field/budget.html](field/budget.html) | New | Finance. Open locally in a browser and change cost assumptions. |
| [README.md](../README.md) | Updated | Project overview and links to the new work. |
| [docs/architecture.md](architecture.md) | Updated | Developers. How the local experiment relates to the original system. |
| [gateway/README.md](../gateway/README.md) | Updated | Developers. Original cloud gateway, reply wording and failure handling. |
| [AGENTS.md](../AGENTS.md) | New | Contributors. How to keep the question log current. |
| [docs/team-brief.md](team-brief.md) | New | This handover and file inventory. |

## Other changed files for developers

These files are in the working tree, outside the reading pack. Names within a folder share the path in bold.

**Updated**

- Project root — `.gitignore`, `package.json`
- **engine/src** — `core/triage.ts`, `features/mesh.ts`
- **tests** — `mesh.test.ts`

**New**

- **engine/scripts/offline** — `console.html`, `desk.ts`, `start.ts`
- **gateway/drill** — `check.py`, `main.py`, `press.py`, `wire.py`
- **gateway/drill/lora** — `bridge.py`, `burst50.py`, `check_50.py`, `check_lora.py`, `enrol.py`, `home.py`, `load.py`, `radio433.py`, `relay.py`, `ward-via.py`, `ward.py`
- **scripts** — `offline-study.py`, `ward-sites.py`
- **tests** — `offline.test.ts`
