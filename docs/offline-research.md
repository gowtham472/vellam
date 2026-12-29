# Vellam | How to get a flood SOS through a blackout

**Current decision, 29 December 2026.** [Q27](../decison.md#phone-only) selects phones on shared Wi-Fi for resident access. [The phone drill](phone-drill.md) covers the current setup, trial and budget. The button studies below document earlier alternatives. Their radio simulations do not measure phone capacity.

[Running Q&A and the 50-house study](../decison.md#burst) · The 40-home simulation below explores a different timing model. Its short recovery slots do not implement the 433 MHz kit’s transmit guard.

**Follow-up for the ₹5,000 physical prototype** — [two-way 433 MHz LoRa build](../gateway/drill/lora/README.md).
The new small-scale experiment uses an ESP32 and Ra-02 at each end and optionally one relay.
It shares the local desk and does not use the private LoRaWAN network considered below for scale.
Hardware validation remains pending.

**Decision record 01 · Proposed for Chennai · Research review 28–29 December 2026**

**Decision owners for a pilot** — a ward operations lead, a local residents’ or disability organisation, the radio engineer and the team maintaining the equipment. No partnership or field result is implied.

## Earlier button proposal

Build one **staffed, battery-backed receiving point** for an apartment block or compact group of homes first. A resident holds a button. A computer at the receiving point records the request, tells the button it was saved, and shows the operator whether the button got that reply. A second signal means a human reviewed it. A third requires a team to accept the task. Even if every mobile tower and the internet are unavailable, these exchanges can work within the tested local footprint.

The hardest question is **which households still have no confirmed contact, and who is responsible for each of them?** A ward can act on that list. It cannot act on an average range claim.

1. **Build now under ₹4,000.** Borrow a Wi-Fi Raspberry Pi, display and power supplies. Test a ₹434-class ESP32 physical button over the Pi’s own 2.4 GHz access point. The [offline drill](../gateway/drill/README.md) includes a desk, sender, test firmware and repeatable failure exercise. This is a building-scale experiment.
2. **For separated houses, test a private local LoRaWAN network.** Borrow compliant IN865 end devices and a multi-channel concentrator. Keep the network server, application, register and operator in the ward. Prefer direct one-hop transmission to elevated receivers. Use a second independently powered receiver with a local link to the same desk where tests justify it. There is no public operator or cloud in this path.
3. **For an isolated block, move decision-making closer.** Where the ward is out of reach, give a staffed building desk responsibility for a defined list of homes, plus an agreed handoff to the ward. The resident must be told which desk holds the request. Without an onward path or a local responder, the only defensible claim is local receipt.
4. **Do not fund a city grid yet.** Test 10 homes, then 40. Select the smallest combination of measured sites that survives one site loss. Expand only with an owner, funded maintenance, accessible controls, demonstrated power endurance and a response drill.

[Run it](../gateway/drill/README.md) · [Interactive budget](field/budget.html) · [Reproduce the calculations](../scripts/offline-study.py) · [Plan listener sites](../scripts/ward-sites.py) · [Field protocol](field/blackout-drill.md)

## What the research changes

Chennai had real telecom disruption during Michaung. The city also already has forecasting, a control room, ward committees and alternate communications. A practical offer is to get structured, verified neighbourhood requests to the people already coordinating response. Propose an exercise with the ward committee and an association in one apartment cluster and a nearby low-rise street, with one nominated official controlling any outward communication. [Contemporary reporting](https://www.newindianexpress.com/states/tamil-nadu/2023/dec/05/cyclone-michaung-mobile-networks-downedby-outagesin-chennai-2638740.html) · [Tamil Nadu flood forecasting FAQ](https://chennaifloodmonitor.tn.gov.in/Master/FAQ) · [GCC plan §8.15](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=180) · [GCC control-room communications](https://portal.chennaicorporation.gov.in/gcc/pdf/CDMP_2025.pdf#page=150).

| Prior work | What already exists | Useful question for Vellam |
|---|---|---|
| [FLOODLINK, Bangladesh, IEEE abstract](https://ieeexplore.ieee.org/abstract/document/11747927) | Household distress device, LoRa, hub display and confirmation. Evidence reviewed at abstract level. | What fraction of *all* households gets a verified return message when everyone presses, one site loses power and the desk restarts? |
| [Milesight WS101](https://www.milesight.com/iot/product/lorawan-sensor/ws101) | Commercial IN865-capable Class A button with indicator and buzzer. | Can the exact SKU show distinct **application** states offline and report which was received? A transmit beep cannot establish this. Obtain written confirmation and a loan unit. |
| [IIT Kharagpur and collaborators, CRIMP](https://facweb.iitkgp.ac.in/~niloy/PAPER/2019-CRIMP.pdf) | Offline crisis maps, local devices and opportunistic transfer, including a campus experiment. | How can two disconnected desks reconcile a case without dispatching twice? Measure time to handoff and age of stale messages. |
| [Australian Red Cross TeleRedi](https://www.redcross.org.au/media/releases/2026/teleredi-wa/) | Opt-in welfare checks with escalation of unanswered calls. | Can the operator distinguish a failed link, a failed device and an unanswered human prompt well enough to avoid an unmanageable queue? |
| [LoRa Alliance TR007, congestion guidance](https://lora-alliance.org/wp-content/uploads/2021/05/TR007_Developing_LoRaWAN_Devices-v1.0.0.pdf#page=17) and [Van den Abeele et al.](https://arxiv.org/abs/1705.05899) | A common event can synchronise retries. Downlinks compete with successful uplinks. | Budget acknowledgements, recovery, status and check-ins together. Measure the worst household and whole-group completion. |

The defensible contribution is the **measured combination** of delivery evidence, welfare checks that account for outages, and site selection by cost per reachable household. This is a targeted review. It establishes close prior work and a testable question, without asserting worldwide novelty.

## The proposed offline path

```text
Now, one building                     Next, scattered homes
ESP32 button                          Approved IN865 button
   ⇅ local Wi-Fi                         ⇅ one radio hop
Pi access point + desk                Listener A        Listener B
   ⇅ on-site screen                        ↘ local LAN ↙
Named operator                        Local LoRaWAN server + ward desk
   ⇅ in-person handoff                            ⇅
Co-located response lead              Authorised dispatcher + team read-back
```

**Offline** here means cold boot without WAN, SIM, SMS, external Wi-Fi, public DNS, cloud login, new maps, online time or weather. Local radios, power, a preloaded register and trained operators still have to exist. A battery-powered Pi can create its own network. Put the desk at the receiving site so the first useful action crosses no other network. The test program uses a Pi-attached display for the console, keeping it off the resident network. [Raspberry Pi hotspot setup](https://www.raspberrypi.com/tutorials/host-a-hotel-wifi-hotspot/).

For the wider test, connect both listeners by independent, protected local links. An Ethernet switch, point-to-point Wi-Fi bridge or private fibre run must have backup power at **both** ends. A roof that can only reach AWS through 4G adds nothing during total outage. If connected sites share one switch, desk or power source, that component remains a single point of failure. Keep a warm spare with a recovery procedure and a numbered paper register. Test losing the desk itself separately.

A private network server is feasible. [ChirpStack Gateway OS Full](https://www.chirpstack.io/docs/chirpstack-gateway-os/index.html) includes one on supported hardware. On Raspberry Pi OS another option is a separately installed local stack. Preinstall everything and prove join, rejoin, persistence, MQTT and application replies offline. A [Heltec V3](https://heltec.org/project/wifi-lora-32-v3) has an SX1262 node radio. A pair can test raw point-to-point communication. For multi-channel reception use a concentrator such as [SX1302](https://www.semtech.com/products/wireless-rf/lora-core/sx1302) in an appropriate approved gateway. Check the actual [regional plan](https://www.thethingsnetwork.org/docs/lorawan/frequency-plans/) with the equipment supplier.

| Option | Fit and cost | Critical weakness | Decision |
|---|---|---|---|
| Supervised wired call points with local annunciator | Strong option for a single building with existing protected wiring, low radio maintenance | Cable routing, cut detection, floor penetrations and isolation need a professional site quote | Include in the building survey. Keep an independent offline option for radio shadows. |
| Button on Pi Wi-Fi | Lowest incremental cost with lab kit, no phone or existing router | Short and variable indoor reach, continuously powered prototype, one AP | First physical demonstration and local control case |
| Two raw LoRa nodes | Simple point-to-point range experiment, limited capacity | Requires justified RF configuration, reliable firmware and channel access. One receiver can be busy transmitting. | Only with suitable equipment and compliance review |
| Meshtastic or MeshCore | Useful for a small number of trained mobile operators | Retransmissions add load. Hop success and mesh reach say little about desk receipt. Existing Android handoff is manual. | Compare during a drill, keep it separate from the alert channel |
| Local LoRaWAN, multiple listeners | Higher initial shared cost, central scheduling, no internet required | Backhaul, downlink capacity and battery usage still constrain it | Preferred wider-area pilot candidate if two-way surveys pass |
| Phone-only Bluetooth, public SMS, cloud | Useful additional paths where available | Depend on nearby devices, people, phone charge, or carriers | Optional complement. No dependency for a button press. |

### Where the return path fails

A Class A device listens in two short windows after an uplink. If the application misses them, the next downlink must wait for another uplink. A network ACK only establishes a network event. It cannot prove a database write, operator action or dispatch. [Device classes and windows](https://www.thethingsnetwork.org/docs/lorawan/classes/).

* Keep one incident ID through retries. Commit at the responsible desk before generating **Saved here**. Retries return the latest known state without opening another case. A gateway which has only buffered the packet may display **Stored at building, ward unconfirmed**.
* Show **Seen** only after a named operator acts. **Team accepted** requires a team read-back with the same ID. Reserve **En route** for a separate departure report. Never infer safety, arrival or an ETA. On a timeout show **No confirmation, use the agreed backup now** while continuing bounded retries.
* In the drill the button echoes the last verified status. The desk highlights incomplete returns. No echo means unknown, including possible echo loss. Even a valid echo cannot prove a person read the device. In LoRaWAN piggyback this state on the next allowed poll. Drop background telemetry first. Do not copy the Wi-Fi polling rate to LoRa.
* For a distant office use a co-located authorised radio operator and a fixed read-back format — incident ID, zone, observed need, time, accepting desk and team reference. No access to government channels is assumed. If there is no live link, only authorised personnel already moving on a safe route should carry a sealed case list or an encrypted transfer. Log receipt separately. A scheduled handoff can be delayed indefinitely.
* Assign each block to one dispatch owner before the season. Allow a backup to take over only through explicit handover or the ward's recorded failover procedure. Partitioned desks can both record an alert, but cannot guarantee exactly one dispatch while disconnected. Mark ownership conflicts for voice reconciliation. On reconnect append events keyed by incident, issuing desk and local revision, preserve both histories and never replay old open cases as fresh SOS calls. This replication is future work.

## Radio permission is a procurement gate

The notes' 865–867 MHz shorthand is incomplete. India's [G.S.R. 853(E), rules 3–5 and Tables I–IV](https://www.dot.gov.in/static/uploads/2025/07/84f33f09e137fa81930f44bcd5f2d238.pdf#page=136) ([short Gazette extract](https://www.thc.nic.in/Central%20Governmental%20Rules/use%20of%20low%20power%20Equipment%20in%20the%20frequency%20band%20865%20to%20868%20MHz%20for%20Short%20Range%20Devices%20Exemption%20from%20Licence%20Rules%2C2021.pdf)) describes conditional shared use at 865–868 MHz. Table I includes general alarms and lists 25 mW ERP, 1% duty cycle and FHSS provisions of at least 58 channels with occupied bandwidth up to 50 kHz. Table II lists 500 mW ERP, adaptive power control, bandwidth up to 200 kHz and limits of 10% for network access points and 2.5% otherwise for qualifying equipment. The 2 W RFID entry is a different application.

Do **not** assume an alarm button qualifies under Table II, that an arbitrary 125 kHz raw configuration meets Table I, or that a region preset establishes compliance. Before transmitting, obtain the exact model's WPC ETA evidence, antenna and ERP calculation, proposed category, implemented power control, duty accounting, bandwidth and current applicable approvals in writing from the supplier and qualified lab. Check the final assembled configuration, including Wi-Fi. Refer to [DoT's ETA service](https://www.eservices.dot.gov.in/equipment-type-approval-eta). No product approval was verified here. Until cleared, use software loopback or an appropriate approved test setup.

## Why a burst can overwhelm a quiet network

Run `python scripts/offline-study.py` from the repo root. These are **calculations and simulations**, independent of the software test and any future RF trial.

For an illustrative 26-byte *raw* LoRa frame, 125 kHz, coding rate 4/5, explicit header, CRC, eight-symbol preamble and low-rate optimisation for long symbols, [Semtech §4.1.1.7](https://cdn.sparkfun.com/assets/7/7/3/2/2/SX1276_Datasheet.pdf#page=31) gives the following. LoRaWAN framing changes the numbers.

| Spreading factor | One frame | 40 request/reply pairs on one channel | Desk transmit time for replies alone |
|---|---:|---:|---:|
| SF7 | 61.7 ms | 4.94 s | 2.47 s |
| SF9 | 205.8 ms | 16.47 s | 8.23 s |
| SF12 | 1,646.6 ms | 131.73 s | 65.86 s |

Even perfect scheduling cannot put the last row into one minute on one half-duplex channel. These are airtime floors, before turnaround, echoes, operator status, interference and regulatory transmission limits. Adding ten sites on the same channel that all answer can waste scarce downlink capacity. Elect one reply path per request.

**Experiment.** 1,000 simulated bursts of 40 requests per strategy, fixed seed, SF9, one receiver, 10% independent random loss each way in addition to destructive overlap, 40 ms turnaround. Each home draws a first attempt in a 20 s window. Two optional 20 s recovery rounds use either random start times or a preassigned half-second slot per home. Timing error is fixed per home, uniform within ±100 ms in the last row, clipped at the round edges. A successfully confirmed home stops. Only the initial receipt is modelled.

| Strategy | Stored at desk | Home received reply | Bursts where all 40 got replies |
|---|---:|---:|---:|
| One attempt | 31.7% | 17.2% | 0/1,000 |
| Random retries | 76.4% | 54.7% | 0/1,000 |
| Assigned recovery slots, ideal timing | 99.3% | 97.1% | 286/1,000 |
| Same slots, ±100 ms error | 87.3% | 66.1% | 0/1,000 |

The high average still leaves at least one home unconfirmed in 714 of the ideal-timing bursts. Test smaller groups and staggered recovery before adding relays. A synchronisation beacon, receive time, drift and missed-beacon fallback all cost power or airtime. Prefer a prompt first SOS in practice, then bounded, randomised recovery if unsynchronised. The first 20 s dispersion above is an experiment, not a suggested delay before calling for help. Compare an immediate first press in hardware.

The model excludes capture, different spreading factors, external networks, regulatory throttling, clock acquisition, building shadows, correlated power loss, app processing variation, relays, echoes and subsequent status. It does not predict real PDR or establish a permitted configuration. Do not describe the simulated percentages as a field improvement.

## Make the Silence Map a welfare workflow

An automatic heartbeat says a device is alive. **Only a deliberate human response can count as a check-in.** A person can be unable to press even while their radio works. Keep an SOS queue, a human welfare queue and a separate infrastructure fault list. Never change a request to safe because a radio answered.

For a future drill, pre-enrol consenting homes by opaque code, preferred contact method, access needs and an agreed check-in window. Include a way to pause when away. Define an incident round locally by operator action following an official advisory or observed conditions. An offline button cannot learn a cloud risk change by itself. Test delivery of a round-specific prompt on scheduled wakeups, or agree a paper timetable in advance. Give **OK** a distinct, tested control and keep it separate from SOS. The current one-button firmware supports SOS only.

| Evidence at the deadline | Operator action |
|---|---|
| Explicit SOS at any time, even after OK | Open immediately. Do not wait for a welfare window or silence threshold. |
| Prompt receipt verified, no human response, nearby paths healthy | Open a welfare case, assign a trained checker and an agreed safe contact method. Show time waiting and consented access need. |
| Device heard recently but prompt receipt unknown | Check delivery and contact by another agreed channel. Keep welfare unknown. Never call it a refusal. |
| One device silent, adjacent ones reachable | Flag both an individual contact gap and possible device failure. The person remains on the list. |
| Several homes and an independently powered reference node disappear | Raise a zone communications incident, try the second receiver and escalate the unresolved list as a group. Preserve individual cases and oldest times. |
| Fresh human OK | Clear only that round’s welfare task after checking for newer SOS. No automatic closure of an active SOS. |

Install one reference transmitter on separate power in each test building, and compare its two-way test with household responses. A reference transmitter represents one path only. Its success cannot validate every apartment. For the drill, test a trigger of at least three missed replies and at least half of an enrolled group of six or more, alongside the reference failure. Compare it with simple individual escalation. These are test settings. Never delay an existing high-concern case to reach the trigger. Stagger prompts by block, stop routine traffic when SOS backlog rises, and keep a paper roster for a total failure.

Measure false welfare checks per 100 expected responses, uncontacted at deadline, missed scripted distress, time to assigned checker, and operator minutes per round. A team that takes two minutes per follow-up can handle only 15 cases per person in 30 minutes. Five percent non-response among 1,000 homes produces 50 checks, requiring at least four such operators even before breaks. Availability of staff must cap enrolment.

### The forecasting weakness is measurable

The [December replay](backtest-2023-12-04.md) flagged 63/65 localities (96.9%) while catching 16/17 known flooded places (94.1%). Of 48 unlabelled localities, 47 were flagged. Calling those 47 false alarms would be wrong. A warn-all baseline would catch one more known flood at the price of two extra alerts. This result cannot justify automatically activating hundreds of household checks. The [later decision log](accuracy/decision-log.md) also changes the HIGH/SEVERE split, so freeze the exact rule version before comparing storms.

Select fixed observation points **before** the next event, stratified by model risk, housing and elevation. Record time, location precision, observed depth class, explicit dry, uncertain or unobserved, original forecast issue time and independent source. Use safe stationary observations and agreed records. Never turn missing reports into dry labels. Compare to warn-all and rainfall-only on a held-out storm and ward, reporting counts, recall, precision, false-positive rate, lead time and unknown fraction. Keep gauge-corrected replays separate from forecast tests. [NRSC’s 7 December 2023 map](https://www.nrsc.gov.in/sites/default/files/pdf/DMSP/TN_7_12_2023_Michaung_Cyclone1of2.pdf) is later than the 4 December replay and marked for official use. Seek suitable authorised, time-matched observations. Do not treat an uncoloured pixel as proof of a dry home.

## Money and maintenance

### Prototype purchase decision

Prices below are catalogue observations during this review. Obtain a delivered quote and approval details before ordering.

| Item | Cash allowance | Basis |
|---|---:|---|
| One classic ESP32 30-pin board | ₹434 | [Robocraze listing](https://robocraze.com/products/nodemcu-32-wifi-bluetooth-esp32-development-board30-pin) displayed ₹434 including taxes. Its description said ₹399. |
| Large switch, four labelled LEDs, resistors, jumpers, breadboard | ₹350 | Planning allowance |
| Simple dry bench enclosure and labels | ₹300 | Planning allowance, no weather rating |
| Delivery, cable or contingency | ₹400 | Planning allowance |
| Pi with Wi-Fi, storage, display, keyboard, supplies and backup power | ₹0 incremental | Borrow from lab. Include them at replacement cost before grant or deployment estimates. |
| **First working target** | **₹1,484** | **₹2,516 headroom against ₹4,000.** No field enclosure, independent second path or long-range radio included. |

A [Heltec WiFi LoRa 32 V3 listing](https://robocraze.com/products/heltec-wifi-lora-32-v3-sx1262-esp32-s3-development-board) displayed ₹2,955, while its description said ₹2,299. Two at the higher price are ₹5,910 before any extras. Two at the lower price are ₹4,598, already above the normal cap. Borrow a pair, or secure an all-in quote first. Confirm the exact variant, matched antennas, radio approval and a usable data cable. Do not assume a finalist grant is available up front.

### Three-year operating scenarios

These are sensitivity tests using the notes' targets of ₹1,500 per finished button, ₹8,000 per shared or bridge site, ₹25,000 per desk kit, 25% installation and spares on hardware, and 18% of installed cost each year. The ₹1,500 target is especially uncertain for a finished certified long-range unit. Two desk kits model primary and spare, with any concentrator, backup supply and link assumed inside the kit allowance. Price them separately before procurement. No network-wide coverage is implied.

| Scenario | Initial | Annual equipment upkeep | Three years, before labour | Per enrolled home/month | With ₹1.2 lakh/year extra labour |
|---|---:|---:|---:|---:|---:|
| 40 direct buttons, one desk, initial validation only | ₹1,06,250 | ₹19,125 | ₹1,63,625 | ₹114 | ₹364 |
| 200 direct buttons, two desks | ₹4,37,500 | ₹78,750 | ₹6,73,750 | ₹94 | ₹144 |
| 40 direct buttons, eight shared points for 160 others, two desks | ₹2,17,500 | ₹39,150 | ₹3,34,950 | ₹47 | ₹97 |
| 200 buttons plus eight bridge sites, two desks | ₹5,17,500 | ₹93,150 | ₹7,96,950 | ₹111 | ₹161 |

The mixed case gives only 40 homes direct service. A shared point is useful only when a designated contact can operate it safely from inside the same accessible building. It cannot substitute for a home button for someone isolated in a flat. At these assumptions one ₹8,000 site costs more than five ₹1,500 buttons. It saves hardware at six or more substituted devices only if service is genuinely comparable. Do not require residents to travel through floodwater.

**A way to preserve individual access.** In one dense building, compare a shared long-range bridge and 20 lower-cost local buttons against 20 direct long-range buttons. The local button must cost less than ₹1,100 fully equipped to beat ₹30,000 before common overhead. With two ₹8,000 independent bridges the ceiling drops to ₹700. A ₹434 board leaves just ₹266 for everything else in that case. If the quotes or coverage fail, choose direct units or professionally wired call points. Do not claim savings from bare board prices.

**Sustainability test.** Use a ward or association maintenance contract as the base, with CSR or college support for equipment and subsidised households. Secure annual funds and a signed duty roster before expansion. Resident priority must never depend on payment. For the 200-direct case with the illustrative labour allowance, annualised whole cost is about ₹3.45 lakh. At 80% collection from 200 contributors that is about ₹180 per paying household per month, or ₹144 with full collection. This is a break-even calculation. No willingness to pay was measured. A public contract can instead cover the gap. ₹1.2 lakh/year is a sensitivity input for incremental work, **not a staffing quote for 24/7 coverage**. Rescue crews, boats, premises, certification, unrecovered power and link expenses, and major replacement events exceed the model where not separately covered. Collect three written quotes and test low and high replacement rates.

Use cost per **verified reachable** home-month alongside nominal unit cost. At ₹150, annual labour of ₹1.2 lakh and three-year amortisation, the 200-direct model needs at least 192 equivalent paying homes at full collection. If only 160 of 200 consistently reach the desk, the effective cost exceeds ₹179 per reachable home-month and uncovered homes need another plan. Publish the uncovered count.

### Why rooftop squares are a poor purchasing rule

The [bundled history](../engine/src/data/chennai-flooded-2015.json) is 22,425 sampled points from 7,851 street features. Recomputing occupied squares at 16 origin offsets gives 7,221–7,310 at 200 m, 4,315–4,381 at 300 m and 2,093–2,147 at 500 m. Geometry alone puts corners 141, 212 or 354 m from a centred radio. There may be no roof there. Neither propagation nor people nor a second path is measured. The [field method](field/blackout-drill.md) prices combinations of tested sites instead.

The older 300 m case also assumes 100 gateways for 50,000 homes, **500 homes per gateway on average**. A literal 40–50 per gateway implies 1,000–1,250 gateways for single attachment. If every home must be heard by two receivers and the cap applies per receiver, it implies 2,000–2,500 receiver slots of that size. These are consistency checks, not recommended counts. Specify active burst size, total enrolled devices and receiver diversity separately before citing a Chennai figure.

## What changed in this repository

| Evidence | Consequence |
|---|---|
| [Existing Python service](../gateway/vellam_gateway/service.py) stores in SQLite, calls the remote API and polls heartbeats. [Android](../android/app/src/main/java/org/vellam/android/data/SosRepository.kt) opens other apps for SMS or Meshtastic. | These paths remain additional channels. A resident without service can still be waiting for the remote API. |
| [New isolated desk](../engine/scripts/offline/desk.ts) and [sender](../gateway/drill/wire.py) use authenticated 26-byte packets, a per-device counter, SQLite commit before reply, return echoes and an operator-controlled workflow. | No cloud credentials, WAN calls or phone required. The local screen orders unknowns alongside P1 for immediate review. Only observed facts go through [shared triage](../engine/src/core/triage.ts). These rules require field review and currently reject overlapping vulnerability counts. |
| [Existing mesh reply](../engine/src/features/mesh.ts) now distinguishes server storage from team status and rejects ID reuse from a different sender path. | No blanket stay-put advice. The legacy mesh still relies on the reported node ID. Its last-gateway routing and 50-update heartbeat cap can lose status changes when many arrive between polls. Replace the timestamp cursor with acknowledged per-device revisions and paginated replay before relying on it. |
| [Isolated integration check](../gateway/drill/check.py), desktop Node 24 and Python 3.12 | 500 sequential synthetic calls over loopback UDP, 100 first replies deliberately discarded, 500 unique rows and 499 initial echoes with one intentionally withheld. After process termination and restart the final call retained state and completed review, team acceptance and closure. Browser drill verified the P1 example and return states. **No measured radio range, flood performance, Pi power-loss test or rescuers involved.** |

Before real enrolment, verify device and operator identity, key provisioning, physical tamper controls, confidentiality, replay recovery, encrypted register and backups, access audit, signed data retention policy and safe removal. HMAC authenticates the drill messages but leaves the opaque identifier visible and linkable. Never put household coordinates or health information on a public mesh. The legacy VL1 message contains both location and personal facts. The tracked `web/.env.local` still contains a gateway variable with an apparent sample marker. The new ignore rule only protects future untracked files. Audit historical use and rotate any real credential. Avoid placing gateway secrets in web configuration. Check current obligations with the partner, including [MeitY’s phased commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf#page=2).

**Pilot decision.** Start with a supervised, dry, no-public-network exercise. Advance only on the [field gates](field/blackout-drill.md). The most useful demonstration is a dropped reply followed by one intact case, an explicit human decision, and a verified return signal. A second demonstration should show what the operator sees when a whole building disappears.
