# Vellam decisions and open questions

**Current resident access · [Q27](#phone-only).** Phone only. The button kit remains an earlier experiment.

**Last updated 30 December 2026** · The filename `decison.md` is intentional. This is the running Q&A for the project. It combines the 28 December discussion notes with the subsequent offline design, purchase plan and 50-house exercise. The newest answer takes precedence where plans changed.

**Current scope** — A supervised [phone-only drill](docs/phone-drill.md) on shared Wi-Fi with a local operator. Fifty distinct identities have been exercised in software. No physical 50-phone trial, distant ward link or rescue service has been established.

[Phones or buttons](#phones) · [50 simultaneous calls](#burst) · [Blackout path and buying](#build) · [Operations and welfare](#ops) · [Research and cost](#research) · [Drill and jury](#drill) · [Future entries](#future)

**Reading the answers** — **Built** means code exists. **Bench** means a specified software check ran. **Proposed** means a design or test still needs validation. **Historical** preserves an earlier estimate or decision. **Open** means there is no verified answer yet.

<a id="burst"></a>

## 29 December 2026 · Fifty houses at once

### Q01. What if 50 households all press SOS at exactly the same time?

**Answer · Built limit.** A radio cannot identify a message it never decodes. The single ward Ra-02 listens on one frequency with one set of parameters and takes turns transmitting and receiving. All 50 original transmissions can collide. A stronger one may get through. The database can handle separate cases once requests arrive. The radio link is the limiting step.

**Decision · Proposed.** Give each enrolled home a reserved transmission time, using a ward timing signal independent of the internet. Divide 50 homes into five groups of ten. Each group gets one radio broadcast with **ten separately authenticated answers**. A home stays unconfirmed until its own entry verifies. Retry only unresolved requests in their assigned times. Pause routine check-ins, suppress unnecessary polls and keep a separate fallback route. This is a candidate for testing, not a feature of the installed firmware.

The current v1 driver sends a 26-byte packet in about 0.205824 s and waits at least 3.2 s after transmission before sending again. Fifty individual replies alone occupy 10.2912 s of transmission. From the start of the first reply through the end of the fiftieth, the lower bound is `49 × 3.2 + 50 × 0.205824 = 167.0912 s`. That excludes initial access, missed packets and slow storage. The [ward firmware](gateway/drill/lora/ward.py) can skip a reply when the guard is active. The home must ask again. Its random retry delay helps spread attempts, without reserving airtime. A same-channel relay adds transmissions.

[Current radio code](gateway/drill/lora/radio433.py) · [Semtech airtime formula, section 4.1.1.7](https://cdn.sparkfun.com/assets/7/7/3/2/2/SX1276_Datasheet.pdf#page=31) · [LoRaWAN downlink research](https://arxiv.org/abs/1705.05899) · [DG-LoRa research on grouped responses](https://doi.org/10.3390/s21041444). Those studies give background. The numbers here use Vellam's own raw LoRa settings.

### Q02. How does the ward know which house called, even if all 50 are on their first call?

**Answer · Built and bench checked.** Give each physical button a different random device ID, secret key and printed local code such as H017. Register it on the ward Pi first. In a supervised exercise, pair the button with the operator and have the volunteer read the code back from its installed location. The Pi maps the ID to the code. Keep any consented address, floor, access instructions and household needs in a protected offline register. The drill contains codes only. Never put the private register in this file.

| What the operator sees | Meaning |
|---|---|
| H017 · #1 | The first incident on button H017 |
| H018 · #1 | An independent incident, even in the same second |
| H017 · #1 again | A retry or status request. Return the existing state |
| H017 · #2 | A new incident after the previous drill was closed |

The on-air v1 message has a version byte, type byte, 4-byte ID, 4-byte persistent incident counter and 16-byte HMAC-SHA256 tag. The desk verifies it with the registered 32-byte key. The SQLite primary key is **(device ID, incident counter)**. The button saves the active counter before sending and resumes it after reboot. An unknown older counter, foreign key or altered message gets no positive reply. A known old case can return its recorded status without reopening. The operator must read back **both** house and incident. Neither a timestamp nor a signal strength is a household ID.

[Enrolment script](gateway/drill/lora/enrol.py) creates H001 through H050 on request, with separate credentials. The desk rejects duplicate IDs, keys and labels at startup. Card headings and action dialogs include the house and incident. Each board takes one registration. Copying a registration to two boards makes them indistinguishable to the desk. Keep a board-to-code installation record and test each separately. Preserve the registry, counters and database together. Retire and re-enrol a replaced device with a fresh identity. Never reset the counter under the old key.

### Q03. If every radio can hear the answer, why does only the correct button light up?

**Answer · Built.** After a successful local commit, the [desk](engine/scripts/offline/desk.ts) constructs a reply with the same device ID and counter, the recorded state and that button’s authentication tag. The [button](gateway/drill/wire.py) checks the whole reply against its own key and current incident. H018 cannot accept H017's reply. H017 on call #2 cannot accept its own old #1 reply. The button rejects a lower state within a running session. Only the counter persists across reboot, so durable protection against stale status after restart needs further work.

| What failed | Result and action |
|---|---|
| First request lost | No case exists at the ward. Red stays on. Retry the same request. A ward cannot count this press without independent evidence. |
| Pi unavailable or write failed | No positive receipt. Restore the desk, retry the same case and use the agreed fallback. |
| Request saved, return lost | Operator can already act. Duplicate request retrieves the latest state. Never create a second assignment for the retry. |
| Home got the answer, its echo was lost | The desk keeps return delivery unconfirmed. The button may already show the new state. Obtain another echo or independent read-back. |
| Wrong address, invalid tag or stale call | Ignore it. Never light a positive status from a timeout, radio hop or packet addressed to a neighbour. |
| Entire link fails | Escalate through the prearranged local contact procedure. Log the affected area, protect the open cases and restore power or another tested path. |

**Current timing.** A 3-second hold starts one active call. Following a send the button waits up to 8 s for the answer. Failure adds a 5, 10, 20, 40, then 60 s delay plus 0–2.04 s of jitter. A valid response triggers a one-way echo. The next status poll follows about 12–14 s after that echo. These settings suit a small drill. They can overload a busy channel. A resident must have an alternative if red persists. Never ask someone to wait through every retry before seeking help.

### Q04. What exactly is the proposed 50-house radio schedule?

**Answer · Host model only.** Use a repeating 50-second cycle for one directly reachable cluster. This proposal requires a new mode on **both** endpoints and on the Pi. It makes no change to the v1 radio profile in the build guide.

| Seconds from ward cycle start | Homes | Request start times, one per home | Ward group response starts |
|---|---|---|---|
| 0 | All | Listen for a 26-byte timing beacon | No case acknowledgement |
| 0–10 | H001–H010 | 0.60 through 4.65, every 0.45 s | 5.60 |
| 10–20 | H011–H020 | 10.60 through 14.65 | 15.60 |
| 20–30 | H021–H030 | 20.60 through 24.65 | 25.60 |
| 30–40 | H031–H040 | 30.60 through 34.65 | 35.60 |
| 40–50 | H041–H050 | 40.60 through 44.65 | 45.60 |

1. **Synchronise.** Preassign each group and slot. The ward needs a persistent increasing cycle number, authenticated timing and a recovery procedure after power loss. The beacon schedules access only. A press can occur at any time. Persist it immediately, use the next valid slot and display pending. A missed beacon skips that cycle in this model. Repeated misses require the independent fallback. Test cold starts, drift and continuous listening energy. Never let all unsynchronised devices transmit together.
2. **Collect.** For example, H017 transmits at 13.30 s. Verify each request, check its assigned position, and commit it individually. Stop collecting before the scheduled response. A slow or failed commit leaves that entry empty. With these timings the nominal interval between the last uplink ending and reply starting is about 0.744 s, including Pi, USB and radio turnaround. Measure it under load.
3. **Reply.** At 15.60 s send group two a single packet. It has a 6-byte header (version, group, cycle) and ten fixed 17-byte entries (state and 16-byte tag). H017 checks entry seven using its own key. The tag binds the group, cycle, position, ID, full incident counter and state. An absent entry is all zeros. A bitmap saying only “slot seven heard” could confirm a stale call, so it is insufficient.
4. **Recover.** If H017 fails verification, repeat its same case at 63.30 s given the next beacon. If the whole group loses its reply, all ten use their separate times again. Do not repeat the other forty SOS calls. A future status request should carry the latest verified state in that home's own slot. Keep separate evidence for a missing echo. Set an operator deadline for unconfirmed cases and try another agreed contact.
5. **Respect the radio limits.** A 176-byte reply takes about 0.902144 s. A beacon and five replies total 4.716544 s per 50 s, about **9.43%** ward transmit airtime. The gap to the next beacon is about 3.50 s. This leaves little margin under the conditional 10% option in Q08. Measure actual transmissions and the applicable accounting window, include all overhead and extend the cycle if needed. No extra ward retries, relay traffic or v1 polling are budgeted.

**Open implementation work.** The [host experiment](gateway/drill/lora/burst50.py) builds and checks example grouped receipts. The installed driver caps packets at 27 bytes. It needs FIFO reconfiguration for a 176-byte transmission, new USB framing, timing and replay handling, group assembly after commit, clock recovery, and revised status and echo handling. A long reply may have a higher loss rate and makes ten outcomes dependent on one transmission. Benchmark against smaller groups and a private multi-channel network. This schedule trades some quiet-period response speed for a defined opportunity during a burst.

### Q05. What evidence do we actually have for 50 users?

**Answer · Bench.** With the interactive desk stopped, run these from the repository root with Node 24 and Python 3. They use temporary registrations or a synthetic model. No live keys or radios are needed.

~~~sh
python gateway/drill/lora/check_50.py
python gateway/drill/lora/burst50.py
~~~

* **Actual application test.** Fifty independent loopback sockets submitted call #1 before any answers were read. Ten first replies were ignored and retried. The desk retained 50 rows and 50 saved-state echoes. The button verifier rejected 2,450 cross-house combinations and 50 wrong counters. After a desk restart only H017 got the team update. A separate host check constructed five group frames from committed rows and rejected missing, altered, stale and misdirected entries.
* **Separate baseline.** The [500-call check](gateway/drill/check.py) used one bench identity, 100 discarded first replies, 500 stored cases and 499 initial echoes with one deliberately withheld. The [radio harness](gateway/drill/lora/check_lora.py) simulates hardware and a relay. None of these exercises 50 physical transmitters.

**Simulation.** All 50 calls are pending at the first beacon. Independent loss applies to each home's beacon, uplink and reception of the response. Additional whole-group loss drops a broadcast for everyone in that group. Start error is drawn uniformly for each attempt. Overlapping requests fail. USB and commits are assumed timely. Only the first correct saved reply is modelled. There is no operator load, echo traffic, weak-house bias, persistent outage or relay. Each row comes from 1,000 synthetic bursts using seed 20261229.

| Loss per reception | Extra group loss | Timing error | All 50 confirmed by 50 s | By 100 s | By 150 s | Individual calls confirmed by 150 s |
|---|---|---|---:|---:|---:|---:|
| 1% | 0% | ±50 ms | 225 | 970 | 1,000 | 100.00% |
| 5% | 5% | ±50 ms | 0 | 245 | 758 | 99.38% |
| 5% | 5% | ±200 ms | 0 | 77 | 547 | 98.52% |

The ideal aligned case finishes at 46.50 s. The second scenario leaves at least one home waiting in **242 of 1,000 bursts** even at 150 s. At 50 s in that scenario 90.40% of cases were stored and only 81.85% confirmed. With every group reply suppressed in a lossless uplink test, all 50 were saved and zero confirmed. These are assumptions and counterexamples, never measured range or service guarantees. A customer pressing just after a slot, a cold boot or a persistent blind spot can take longer.

**Decision.** Track individual confirmations and the fraction of whole groups completed by deadline, including every planned press. Keep the 60-second target as a test, with a separate clock for operator response. The single-radio proposal has not passed a 50-home field gate. Test smaller independently served clusters and a second path if either target fails. A second receiver listening to the same collisions does not double airtime.

<a id="build"></a>

## 28–29 December 2026 · Offline path and purchasing

### Q06. How can SOS reach a ward office kilometres away when the Pi's Wi-Fi covers one building?

**Answer · Current physical target.** Put the receiving radio and the Pi **at the ward office**. Wi-Fi has no job in the long-distance leg. Both ends use radio transceivers. The operator opens the local screen at `http://127.0.0.1:8790/`. No external router, mobile network, phone, cloud login, internet time, weather call or AWS request is required during the exercise. Download and provision software beforehand.

~~~text
Home switch → ESP32 + Ra-02  ─── LoRa ───→  Ra-02 + ESP32 → USB → Pi → SQLite → operator
Home lamps  ← ESP32 + Ra-02  ←── LoRa ───  Ra-02 + ESP32 ← USB ← Pi ← recorded state
                 Home echoes the state it verified back to the desk
~~~

* **First try a direct path.** Move both ends to safe, higher, outward-facing positions with similar antenna orientation. Test closed rooms, wet conditions when safe, real obstructions, reserve power and both directions. Neither advertised kilometres nor the old 150–300 m indoor assumption establishes coverage.
* **If one hop fails**, use a third powered unit at a permitted intermediate location that can reach both ends. Test each leg, then the complete round trip. The included relay adds a wrapper to the authenticated message. Select `relay` on the middle board and `ward-via` at the ward. Switch it off and the path should break. Automatic fallback and routing through multiple repeaters remain open.
* **If the ward is unreachable**, a staffed local desk can own a defined block and acknowledge local storage. Record onward receipt separately through a tested private link, authorised operator read-back, or secure transfer on an already safe, authorised route. Never imply that a distant ward has a copy without evidence. No link means no guaranteed onward delivery.

**Historical.** A Pi hotspot, a ward browser on `192.168.4.1` and a third radio for summaries were considered. The [₹1,484 building drill](gateway/drill/README.md) remains a local Wi-Fi comparison. The long-distance kit uses a directly attached operator display, loopback UDP 8791 and USB serial. It avoids exposing a rescue console to nearby phones.

### Q07. What exactly should we buy and how do we build it within ₹5,000?

**Answer · Current estimate.** Buy the two-endpoint setup first, subject to Q08. The [illustrated connection table, product links, flash commands and troubleshooting](gateway/drill/lora/README.md) are the build instructions. These are planning prices from the 29 December review, with allowances. Stock, actual approvals and delivered totals require confirmation.

| Quantity and part | Amount |
|---|---:|
| 2 classic ESP32-WROOM 30-pin 4 MB CP2102 boards, Robocraze TIFCC0162 | ₹868 |
| 2 Ai-Thinker Ra-02 SX1278 433 MHz SPI modules **with breakout**, TechyTron TT-8EC9C70AACA4 | ₹812 |
| 2 matching 433 MHz 50 Ω U.FL/IPEX 3 dBi antennas | ₹48 |
| 2 USB data cables, boards, headers, wiring and capacitors | ₹610 |
| Large normally open button, 4 LEDs, 4 separate 470 Ω resistors and labels | ₹150 |
| Shipping and contingency | ₹500 |
| **Direct total** | **₹2,988** |
| **Alternative total including one relay** | **₹4,122** |

Borrow a Pi 4, 64-bit desktop OS, microSD, peripherals, screen, power supplies, USB banks and tools. The Pi is the gateway computer. If the ₹406 breakout is unavailable the ₹861 substitute brings the direct plan to ₹3,898 and puts the three-unit option over ₹5,000. Reserve capacity for shipping. ₹5,000 buys a **link demonstration**. At ₹864 each for board, radio and antenna, 50 home sets alone cost ₹43,200 before switches, power, receivers, installation and upkeep. Borrow extra nodes for scale testing.

1. Fit matching antennas before operation. With power off, wire 3V3 only, common GND, SCK 18, MISO 19, MOSI 23, NSS 21, RST 22. Add 100 µF with correct polarity and 100 nF ceramic across the radio supply. Check supply stability. Never drive the Ra-02 from 5 V.
2. On the home board connect GPIO27 through the switch to ground. Red 25, amber 26, blue 33 and green 32 each need their own resistor to the LED, cathode to ground. Label every position so colour is not the only clue.
3. Start the desk on the Pi to create credentials. Use dedicated boards, check SPI, then load one `home` and one `ward` using the [loader](gateway/drill/lora/load.py). Numbered home enrolment is optional. Stop programming before running the bridge. Avoid erasing an existing board or duplicating its registration.
4. Disconnect internet and Wi-Fi. Run `node engine/scripts/offline/start.ts` and `gateway/.venv/bin/python gateway/drill/lora/bridge.py /dev/ttyUSB0` in separate Pi terminals, using the actual ward USB port. Press, verify a saved return, review, record mock team acceptance, close, drop a reply and repeat.

**Historical.** The original ₹4,000 goal allowed ₹5,000 exceptionally. Two Heltec WiFi LoRa 32 V3 high-band units at roughly ₹4,600–5,200 left little room for the rest. A ₹29,000–39,000 option with RAK4631 kits, three Heltecs, Pi, batteries and cases was deferred. Arduino/RadioLib was an early firmware suggestion. The present pair uses MicroPython, Python on the Pi and the existing TypeScript triage rules under Node. Never mix the two bands or use an ordinary ASK pair for this kit.

### Q08. Which radio settings and permissions apply in India?

**Answer · Procurement check still open.** The kit uses raw LoRa at 433.920 MHz, SF9, 125 kHz, coding 4/5, preamble 8, explicit header, CRC and nominal +5 dBm. India's [DoT compilation, G.S.R. 347(E), rules 3 and 5](https://www.dot.gov.in/static/uploads/2025/07/84f33f09e137fa81930f44bcd5f2d238.pdf#page=127) describes a conditional 433.05–434.79 MHz option in row 1 with 10 mW ERP maximum, ≤10% duty cycle, EN 300 220 and type approval. Shared-band interference is possible. A software setting alone does not establish compliance.

Before ordering for over-air use, verify current requirements, exact assembly, antenna, measured ERP, occupied bandwidth, duty accounting and applicable [WPC equipment approval](https://www.eservices.dot.gov.in/equipment-type-approval-eta) with the supplier and qualified lab. Remain on software checks or an appropriately authorised lab setup if coverage is unclear. No precise SKU approval or regulatory cost has been established here.

**Historical clarification.** The early “865–867 MHz licence-free” shorthand missed conditions. The [865–868 MHz rules and equipment categories](docs/offline-research.md#radio-permission-is-a-procurement-gate) need separate assessment for any IN865 pilot. A region menu, RFID limit or seller claim does not settle the question. The 433 MHz kit is a separate experiment from LoRaWAN or Meshtastic.

### Q09. Which network architecture should we use as coverage grows?

**Answer · Proposed.** Begin with direct buttons and a staffed desk. Compare professionally supervised wired points in protected buildings, a powered shared bridge where cost and access justify it, and **private local LoRaWAN** with a ward-hosted network server and multiple listeners for dispersed homes. Borrow approved equipment to compare actual return delivery and battery life. A LoRaWAN network acknowledgement alone cannot establish application storage or dispatch.

* Prefer quiet household buttons and fixed elevated sites. Survey a second independently powered receiving path per home, including protected local backhaul to the desk. Count shared roofs, power, switches and computers as common failure risks. Test site loss and desk loss separately.
* Compare Meshtastic and MeshCore for trained mobile users on a separate exercise. Relaying by every resident consumes airtime. Earlier hop-count, flat-terrain distance and 100-node congestion anecdotes are hypotheses. The unidentified US project remains open. A 40–50-home group is a load-test size, never an assumed gateway capacity.
* Keep one recorded dispatch owner for each block. A second listener can forward duplicate packets to that desk. A partitioned second desk requires explicit takeover and later reconciliation. Preserve incident, issuing desk and revision histories, flag conflicts and never replay old open calls as new ones. Automatic AWS reconciliation and inter-desk failover are future work.

### Q10. What happens to phones and the existing cloud app?

**Answer · Separate paths.** Retain mobile data to the cloud, SMS where carrier service remains and optional handoff to a paired radio. An ordinary phone has no LoRa interface. [Android](android/app/src/main/java/org/vellam/android/data/SosRepository.kt) hands SMS or Meshtastic to another app. Do not promise unattended failover. A nearby shared Wi-Fi-to-radio node for phone users is proposed and would need access and load controls. A household button needs no phone or Bluetooth.

The [legacy gateway](gateway/vellam_gateway/service.py) still depends on cloud acceptance for its server reply. [Mesh handling](engine/src/features/mesh.ts) now distinguishes storage from a team response and rejects conflicting sender paths. It still relies on a reported node identity. A 50-update heartbeat cap and timestamp cursor can skip revisions. Add per-device revision acknowledgement and paginated replay before relying on it. That issue is independent of Q01's radio collisions. The [isolated local desk](engine/scripts/offline/start.ts) is the blackout implementation. It does not synchronise to AWS.

<a id="ops"></a>

## 28–29 December 2026 · People, maintenance and failures

### Q11. What should the resident and ward operator see?

**Answer · Built for drills.** Red means sending or contact currently unconfirmed. Amber means saved on this Pi. Blue means a human marked it seen. Green means the operator recorded an identified team's acceptance after read-back. No light certifies rescue. Red beside another light means the other state is last known. All lamps off could mean idle, ended drill or power loss. The home returns a signed echo so the operator can distinguish a sent reply from a verified device receipt. A device receipt cannot prove that a person saw it.

All explicit calls are visible immediately after storage. A basic button cannot observe depth, medical needs or occupants. Unknown cases join the first review group alongside P1. Use [shared triage](engine/src/core/triage.ts) only on confirmed observations. Current validation rejects overlapping vulnerability counts, so leave uncertain cases for human review. Decide criteria with the ward partner. Priority never depends on payment. Record team code, time and case read-back, and hand open requests to the next shift. Agree staffing and maximum review times before expanding access.

### Q12. How do we find a household that cannot press the button?

**Answer · Proposed Silence Map.** With consent, keep a separate welfare list for expected human replies. An authorised person opens a check-in round during elevated risk. Stagger prompts. Suspend routine traffic during SOS congestion. A device heartbeat establishes device contact only. Never infer human safety or close an explicit SOS because a heartbeat or human OK arrived.

| Observation | Action |
|---|---|
| Explicit SOS | Immediate case, independent of welfare round |
| Delivered prompt, no human answer, neighbouring links healthy | Contact the agreed checker by a safe method, prioritising time, observed conditions and consented needs |
| One silent device, delivery unknown | Treat contact as unknown. Try another agreed channel and investigate the device |
| Multiple silent homes and reference device down | Raise a zone communications incident, try the second route and retain the individual list and original times |
| Fresh human OK | Resolve only that welfare round after checking for a newer SOS |

The proposed test trigger is at least three missed replies and at least half of six or more enrolled homes, plus failure of an independently powered reference node. A high-concern case need not wait. One reference success cannot verify every room. No automatic boat dispatch from silence. Test missed scripted distress, false welfare checks, operator minutes and outstanding households. At two minutes per check, 50 follow-ups need 100 person-minutes, at least four people to finish in 30 minutes even without breaks. The radio system alone cannot solve an unstaffed desk.

### Q13. How do we prevent failure after a year on the shelf?

**Answer · Partly built.** A 3-second hold limits accidental presses and repeat holds do not create another active call. Add supervised cancellation, low-battery indication, power-on self-test, accessible labels or tones, an appropriate weatherproof enclosure and reachable mounting after testing. Extra medical or trapped controls need usability evidence. There is no present battery supervision, certified enclosure or automatic cancellation.

Use an installer and the resident for a monthly complete exercise. Before monsoon or after a move, verify the address mapping, consent, controls, spare kits and fallback contact. During activation check the desk clock, backup supply, queue owner, next shift and paper roster. Measure the Pi, screen, radios and local links together. As an example, 5 W for 48 h at 80% conversion and 80% usable reserve requires 375 Wh nominal. Validate real consumption, bank auto-shutoff and safe changeover. Use the [field checklist](docs/field/blackout-drill.md).

### Q14. What about privacy, fake alerts and security?

**Answer · Partly built.** Use one key per device and a persistent incident counter. Authentication leaves radio IDs and traffic patterns visible. The new raw link omits names, coordinates and health details. The older VL1 path can expose location and personal facts. Keep all drills synthetic, the local console physically supervised and the register separate. A leaked key, duplicated board, stolen device, interference or broken radio still needs a response plan.

Before real use, establish controlled enrolment, revocation, encrypted backups, restore tests, access logging, operator identity, consent, withdrawal and retention rules. Audit the tracked `web/.env.local` gateway variable and rotate it if it ever held a real credential. Ignoring a path does not remove prior copies. Do not place gateway keys in web settings, screenshots, archives or this log.

<a id="research"></a>

## 28–29 December 2026 · Evidence and economics

### Q15. How can Vellam stand out and which ideas already exist?

**Answer · Research direction.** Demonstrate what still works when public communications fail. Show one press, consistent review, named team acceptance and the return message that the resident's device actually verified. Measure who still has no confirmed contact after a burst or a site outage. Chennai already has [inundation forecasting](https://chennaifloodmonitor.tn.gov.in/Master/FAQ) and [municipal disaster operations](https://portal.chennaicorporation.gov.in/gcc/pdf/CDMP_2025.pdf#page=150). Offer a complementary last-mile service owned by a local partner.

[The research review](docs/offline-research.md) identifies prior work on household LoRa distress and confirmation (FLOODLINK), commercial buttons (Milesight), offline crisis maps (CRIMP), welfare checks (TeleRedi) and return-channel congestion. Q04 also builds on existing scheduled-access and group-response research. No claim of being first in India or of winning a competition is justified. The valuable evidence would be a repeatable blackout drill with a residents' association, disability group, NSS unit or ward volunteers, including failures, costs and a response owner.

### Q16. Is the flood prediction accurate enough to trigger mass welfare checks?

**Answer · Evidence insufficient.** The [4 December 2023 replay](docs/backtest-2023-12-04.md) caught 16 of 17 documented flooded localities but warned 63 of 65. Forty-seven flagged places had unknown ground truth. They cannot be labelled false positives or assumed dry. A warn-everywhere baseline would have caught one additional documented flood at a cost of two more alerts. Freeze the rule version because the [accuracy decisions](docs/accuracy/decision-log.md) have since changed.

Collect independent, time-matched flooded, explicitly dry, uncertain and unobserved sites across risk levels and elevations. Preserve issue times, depth classes, source and location precision. Review consented SOS and water reports after storms, accounting for who could not report. Evaluate a held-out ward and storm against rainfall-only and warn-all baselines. Publish recall, precision, false alarm rate, lead time and unknown fraction. Keep a human activation decision for welfare rounds. Never use a risk score to suppress explicit distress.

### Q17. Can web, weather data and dispatch scale during a storm?

**Answer · Open.** Load-test the AWS path under a common-event spike, including queues, retries, throttling, costs and outage recovery. Cache weather by location and time, label stale results and keep live weather out of the blackout path. [Open-Meteo's terms](https://open-meteo.com/en/terms) limit free use to non-commercial cases with rate limits including fewer than 10,000 calls per day. Check current usage and licensing, and plan paid service or self-hosting as applicable. A production response service requires a partner with a funded 24/7 roster, trained alternates and safe dispatch procedures. No partner is implied.

### Q18. How many repeaters would Chennai need and what would they cost?

**Answer · Survey before purchasing.** The [historical file](engine/src/data/chennai-flooded-2015.json) has 22,425 sampled points from 7,851 street features including suburbs. It does not count households. Earlier cost sketches assumed ₹8,000 per site, 100 gateways at ₹25,000 and 25% installation and spares. Moving the grid origin changes the counts. A central radio could be 354 m from a 500 m square's corner before accounting for obstructions.

| Square | Original estimate | Occupied cells with 16 grid origins | Historical network estimate |
|---|---:|---:|---:|
| 200 m | 7,245 | 7,221–7,310 | ₹7.6 crore |
| 300 m | 4,335 | 4,315–4,381 | ₹4.6 crore |
| 500 m | 2,117 | 2,093–2,147 | ₹2.4 crore |

**Historical.** ₹1,500 × 50,000 priority homes added ₹7.5 crore, giving roughly ₹10 crore at 500 m or ₹12 crore at 300 m, around ₹2,000–2,400 per home. The early 200-home sketch added ₹3 lakh for buttons to a ₹6–7 lakh network for 5 km² at about 56 sites. These assumptions exclude staffing and rescue teams. Even the more conservative 300 m grid is not a rollout plan.

**Current method.** Start with 10 homes, then 40 and 50 under load. Test actual return paths in normal, reserve-power and peak conditions, including failures. The [site selector](scripts/ward-sites.py) compares up to 16 candidate sites, requiring two independent qualifying failure groups for every listed home across conditions. In the [synthetic data](docs/field/synthetic-links.csv), B+C cost ₹16,000 under normal power. A+C cost ₹17,000 when backup is required. Adding an untested peak condition produces no qualifying plan. Check the independent household roster and shared infrastructure separately.

### Q19. How could this be maintained affordably?

**Answer · Illustrative three-year scenarios.** Prioritise direct accessible buttons where reaching a shared point would be unsafe or impossible. Compare a wired point, a shared bridge and individual radios in the same building. Do not count an inaccessible shared point as coverage. One ₹8,000 bridge for 20 homes leaves less than ₹1,100 per local button to beat 20 direct ₹1,500 units. Two independent bridges reduce that threshold to ₹700.

| Scenario | Setup including 25% overhead | Monthly per enrolled home, 3 years | With ₹1.2 lakh/year extra labour |
|---|---:|---:|---:|
| 40 direct, one desk | ₹1,06,250 | ₹114 | ₹364 |
| 200 direct, two desks | ₹4,37,500 | ₹94 | ₹144 |
| 40 direct and eight shared points serving another 160, two desks | ₹2,17,500 | ₹47 | ₹97 |
| 200 direct plus eight bridges, two desks | ₹5,17,500 | ₹111 | ₹161 |

These model ₹1,500 per equipped button, ₹8,000 per shared site, ₹25,000 per desk and annual equipment upkeep of 18% (earlier range 15–20%). The extra labour line is a sensitivity test. It does not price continuous staffing, boats, premises, approvals, external links or major replacements. With 80% collection, the 200-direct scenario with extra labour needs about ₹180 per paying home per month. Neither demand nor willingness to pay has been measured.

Seek three local installed quotes, annual maintenance funding from a ward or association contract and subsidies or CSR support for capital and vulnerable residents. Count replacement power supplies, installation, inspection, operator time, training and spares. Never sell priority. [Interactive cost model](docs/field/budget.html) · [Reproduce calculations](scripts/offline-study.py).

<a id="drill"></a>

## 28–29 December 2026 · Proof, presentation and next steps

### Q20. How do we prove the radio solution and decide whether to expand?

**Answer · Proposed gates.** Start on software, then authorised dry bench equipment, then actual locations. Use [the drill protocol](docs/field/blackout-drill.md) and [press log](docs/field/press-log.csv). Log a planned press independently before transmitting, including cases the Pi never sees. Record the same case across retries, commit, verified home response, returned echo, review, team acceptance and closure. Use a common observer clock. Maintain ordinary emergency access separately.

* Compare one send, bounded retries, scheduled groups and a second independent listener with one controlled reply path. Include distance, doors, low floors, approved wet-weather observations, weak batteries, a full disk, desk restart, disabled site, missing beacon, lost group response and a whole-building outage. A two-board demo cannot prove redundant paths.
* The earlier [40-sender model](docs/offline-research.md#why-a-burst-can-overwhelm-a-quiet-network) yielded 97.1% individual confirmation but just 286/1,000 complete bursts with ideal recovery slots. It omitted the v1 guard, later status traffic and other costs. Q05 models a different 50-home design. Neither result substitutes for measurements.
* Borrow 10–20 radios for initial concurrency and work up through 5, 10, 20, 40 and 50 independent units. Record physical versus injected load. For each home and condition, 29/30 correct replies within 60 s is a provisional placement screen. Stop on any false confirmation. Do not hide failed trials in averages.
* Proposed expansion gate for a **larger supervised drill** includes ≥500 physical attempts, ≥99% timely correct returns, ≥95% per location and condition with at least 30 attempts each, zero false receipts or duplicate assignments, successful handover and timely review. Include at least 20 independent peak bursts. At 50 homes that alone means 1,000 presses. Report complete groups, worst home, p50/p95 delay, missing responses, operator minutes and Wh/day. Agree acceptance with the operator first. Test a complete power and staffing cycle.

### Q21. What should we show a jury, and what can we honestly claim?

**Answer · Demo plan.** In 30 seconds show the problem and disconnected network. In 90 seconds have a juror hold the button away from the Pi, show the ward case and verified return, then a human action. Use 30 seconds for a deliberately lost reply, one intact record and test results. Finish with 30 seconds on costs, who maintains it and remaining failures. Keep a recorded backup. Mark synthetic results clearly. A relay being unplugged currently breaks the relay path. Only demonstrate recovery that actually works. Show silence as a tabletop scenario unless verified independently.

**Historical and conditional.** The supplied notes mention a three-minute national pitch on 10–12 January 2027, a 6–7 slide deck with AI-use disclosure, an earlier six-minute script and five-slide deck, and possible ₹6,000 finalist funding. Confirm finalist status, dates, current [event rules](https://mybharat.gov.in/pages/hack-for-social-cause) and payment timing independently. The purchase plan assumes zero grant.

### Q22. What should happen in the 13-day plan and afterwards?

**Answer · Proposed sequence.** Days 1–4 establish ownership and fallback, obtain approved parts, provision the Pi, verify the button and rehearse power loss. Days 5–8 measure both directions and fix failures. Days 9–10 run the largest available burst and introduce the welfare exercise only if delivery is reliable. Days 11–13 repeat the hardest failure, record evidence, freeze the build and rehearse. Cut optional features before testing. Afterwards compare shared Wi-Fi, Meshtastic, MeshCore, scheduled raw LoRa and a private local LoRaWAN pilot using the same scorecard with a real ward partner.

<a id="future"></a>

## How to continue this record

### Q23. Where will future discussions go?

**Answer · Agreed.** Keep the exact root filename `decison.md`. Add each new substantive question and solution here in the same task. Give the entry a date and next Q number, include evidence or a reproducible test and mark remaining uncertainty. When an answer changes, link the old and new entries and retain the reason for the change. Keep detailed code, technical guides and datasets in their own files and link them here. Use fictional codes in examples and exclude keys and personal details.

The [repository instruction](AGENTS.md) carries this convention into future work in this workspace. The separate accuracy log remains the version-by-version record of model changes.

## 29 December 2026 · Circuit simulation and team handover

### Q24. Can we build and run the actual circuit virtually?

**Answer · Paused.** The requested next step is an editable electronic schematic in Proteus or a comparable circuit simulator. The browser-only lab idea was dropped. Q05 tests the message handling and estimates radio timing. Neither exercise runs an electronic schematic. No Proteus project or replacement circuit has been built.

Proteus was not found in the checked installation locations. [Labcenter's demo restrictions](https://www.labcenter.com/free-trial/) prevent saving work and simulating custom microcontroller designs. Its [MicroPython support list](https://www.labcenter.com/products/proteus-vsm-for-micropython/) also limits each schematic to one MicroPython processor. Simulator choice, licence availability and a working model of the Ra-02 remain open. A simulated radio link cannot establish actual building-to-ward range.

### Q25. What changed and what should the team read?

**Answer · Handover.** The existing cloud service remains. A separate local ward desk now saves and answers test calls without internet. Q01–Q05 distinguish software checks from the proposed 50-home radio schedule. Q06–Q08 cover the physical build and its limits. See the [team reading guide and full change list](docs/team-brief.md). No live rescue service or measured radio coverage is claimed.

<a id="phones"></a>

## 29 December 2026 · Choosing who needs a button

### Q26. Why pay for a physical SOS button when people already have phones?

**Superseded for resident access by [Q27](#phone-only).**

**Recommendation · Proposed pilot.** Keep phones as the first choice for anyone who can reliably use one. Q07 describes a one-home engineering test. It is not a recommendation to buy one per household. Q10 and Q19 remain the basis for comparing channels and costs.

**The strongest case for a button** is a person alone upstairs, with the family phone away and no safe access to a shared point. A reachable, independently powered button with a tested radio path can still identify the registered home and get a ward receipt. The value comes from independent access at that moment. It disappears if the radio, power or staffed desk is unavailable.

| Situation | What to provide or test |
|---|---|
| Data works, residents are travelling or need to describe injuries | Prefer the phone. Confirm current location and details. A fixed button identifies an installation address only. |
| Only cellular texting works | Offer SMS with explicit delivery status. Do not rely on it in a complete carrier outage. |
| Public service fails but the phone works | Test a battery-backed local Wi-Fi page and a shared LoRa bridge to the ward. Test connecting without internet, languages, accessibility, congestion and return messages. The existing Wi-Fi button drill does not implement this phone bridge. |
| No usable phone, no accessible shared point or difficulty using an app | Offer an opt-in home button where the resident can reach and operate it. Test alternatives to a three-second hold, visible labels, sound or vibration as needed. Avoid asking anyone to cross floodwater to reach a shared point. |
| Person cannot operate either device | Agree a consented check-in and welfare plan under Q12. Silence cannot establish distress or safety. |
| Battery flat, unit submerged, household moved, radio blocked or gateway failed | Verify mounting, battery health and address mapping. Test monthly and after moves. Provide an independent fallback. A second receiver sharing the same power can fail with the first. |
| Accidental press, repeated requests, phone plus button for one incident | Review before closure. Same-button retries merge. Cross-channel matching needs human confirmation to avoid losing a separate emergency or sending two teams. |
| Fifty calls, failed return or no operator | Test Q01–Q05 at peak. Show unconfirmed status, staff the queue and escalate overdue calls. A database receipt does not mean a rescuer has accepted. |

**Budget.** At Q19’s illustrative ₹1,500 per equipped button, 50 cost ₹75,000. Ten cost ₹15,000. With two additional shared sites at ₹8,000 each the mixed example costs ₹31,000 before common costs, leaving ₹44,000 of headroom against all 50 buttons. This assumes those sites actually reach the remaining 40 households. The bridge price is an assumption. Compare like-for-like installation, redundancy, batteries, support and staffing over three years. Ten is an example, never a quota.

**Decision test.** In a supervised dry drill, give the same households a phone-only trial, a local phone bridge trial and a dedicated-button trial. Include a missing phone, inaccessible controls, a failed shared site and a burst. Measure how many additional residents can independently obtain the correct ward receipt within 60 seconds, the worst location and cost per additional household reached. Fund the least costly accessible arrangement that works for each household. No field comparison has run.

[Android local-only hotspot documentation](https://developer.android.com/develop/connectivity/wifi/localonlyhotspot) · [Flood precautions](https://www.ready.gov/sites/default/files/2025-02/fema_full-suite-hazard-info-sheets.pdf#page=13)

<a id="phone-only"></a>

## 29 December 2026 · Phone-only resident access

### Q27. How can a resident join quickly and send an SOS without public networks?

**Decision.** Use an ordinary phone and a shared, powered Wi-Fi access point. Replace the Q26 household button proposal. Test a locally hosted English/Tamil page with a network QR and a separate private house card. Keep Bluetooth out of the critical path because browser support varies and Web Bluetooth requires a secure context. A captive welcome page is optional. Always print a numeric local URL and manual instructions.

**Built and software tested.** [Phone drill](docs/phone-drill.md) runs on the same computer as the local desk. The HTTP exercise submitted 100 requests for 50 test tickets, retained 50 cases and checked a targeted status, echo, restart and access separation. The demo limits each ticket to one case. It uses HTTP and possession of a card, so it is restricted to an isolated synthetic exercise.

**Open.** Test real Android and iPhone joins, accessible languages, repurposed routers, power cuts, load, independent routes, private identity, visitors and households without a working phone. The remote radio bridge and automatic welcome page remain proposals. Distinguish local storage from ward acceptance. A phone-only system still needs an agreed human welfare procedure for unreachable residents.

### Q28. Which page should the team share for the current plan?

**29 December 2026 · Documentation.** Start at the [team brief](docs/team-brief.md). It links to the [current setup and budget](docs/phone-drill.md), [architecture](docs/architecture.md) and [trial sheet](docs/field/phone-trials.csv). The earlier radio kit remains available for experiments. Its cost and range assumptions do not establish the cost or reach of the phone network.

<a id="system-diagram"></a>

### Q29. How do the phone, local desk, ward and cloud fit together?

**29 December 2026 · Architecture.** See the [four-page diagram](docs/vellam-architecture.pdf) and [editable overview](docs/architecture.md#full-system-and-return-paths). The Q27 drill ends at a local operator. The original cloud service has its own dispatch flow. Forwarding to a distant ward, returning ward receipts and reconciling both systems after an outage remain proposed. The Q27 software test covers local cases only.

### Q30. Where can the team explore the actual flows in the web app?

**29 December 2026 · Built locally.** Open How it works → Explore the system architecture or use `#/architecture`. The [interactive diagram](web/src/views/ArchitectureView.tsx) replaces Q29’s static pages as the main view. Select a path or component to inspect it. Dashed lines identify proposed connections. This view describes the design without sending traffic or monitoring a live deployment.

### Q31. Which interactive link should the team share?

**29 December 2026 · Publishing.** Share the [standalone architecture diagram](https://gowtham472.github.io/vellam/). GitHub Pages serves the exported diagram from the gh-pages branch independently of the Amplify app. The [export instructions](docs/architecture.md) explain how to refresh this snapshot when the source changes.

<a id="offline-architecture"></a>

#### Q31 follow-up. How should the diagram compare offline SOS routes?

**30 December 2026 · Architecture update.** The [Offline SOS view](https://gowtham472.github.io/vellam/#offline-sos) shows the current [Wi-Fi phone drill](docs/phone-drill.md), a proposed Bluetooth Low Energy (BLE) fallback through a volunteer phone, and the [earlier LoRa button experiment](gateway/drill/lora/README.md). Q27 still sets the primary route. The proposed LoRa link between desks remains separate. “Regional language” describes the interface goal. Available languages depend on the client.

**Evidence and limits.** Checked the light-only interactive diagram in Chrome, including the route filters, icons, component details, size control and narrow layouts. These checks cover the design only. BLE forwarding, end-to-end ward receipts for phone reports and real-world coverage still need development or field tests.

#### Why did Full system show disconnected sections?

**30 December 2026 · Revised view.** The first layout repeated components in separate route diagrams, hiding the connections between them. [Full system](https://gowtham472.github.io/vellam/) now uses one canvas with shared components. The route buttons still isolate individual paths. Chrome checks at three widths found all 30 components connected through 35 links. Dashed paths remain proposals. The diagram cannot establish field performance.

#### Where is the updated architecture deployed?

**30 December 2026 · Deployment verified.** [Open the diagram inside Vellam](https://vellam.d3tsllqujf4lwr.amplifyapp.com/#/architecture). AWS Amplify job 24 succeeded for the web app on the vellam branch. Chrome loaded the new build and showed the connected light view with 30 components and 35 links. The standalone GitHub Pages file matched the tested export. Backend services and infrastructure were unchanged. This release does not activate BLE or the proposed ward bridge.
