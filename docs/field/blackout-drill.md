# Vellam | Blackout drill and buying gates

**For the current phone-only trial**, start with the [phone guide](../phone-drill.md) and [phone trial sheet](phone-trials.csv). The button demonstration below is an earlier experiment. Use the power, failure and operator handover checks for both.

**Dry training exercise only.** Use test IDs, fictional people and prearranged mock teams. No distress traffic to public systems. No going into water or onto unsafe roofs. Assign a controller who can halt immediately. Get host permission and confirm equipment approvals and local restrictions before over-air tests. Keep normal emergency access available on a separate device. See [research](../offline-research.md) and [software and wiring](../../gateway/drill/README.md).

## Run a three-minute demonstration

| Time | Action | Evidence to show |
|---|---|---|
| 0–25 s | Show the local Pi, isolated network, independent power, absent uplink and printed case list. | Say which equipment is physical and which is simulated. |
| 25–65 s | Hold the physical button for three seconds, or use the bench sender with `--drop-first`. | One saved case, conditions unknown. Only the bench option deliberately drops a reply. |
| 65–110 s | Mark seen, confirm an agreed test team code after a mock read-back. | Distinct saved, seen and accepted states, plus what the button actually received. |
| 110–150 s | Restart the desk process with the same data directory. | Original case, status and device confirmation preserved. Do not pull power from a live SD card in a public demo. |
| 150–180 s | Show one failed measurement alongside one successful one. | State tested range, worst location and remaining failures, or explicitly say loopback only. No field claims without logs. |

Keep a recording of the real test and a labelled software fallback. The strongest evidence is a repeatable failure and recovery with two observers.

## Engineering sequence

1. **Days 1–2.** Agree who owns the console at each shift, the fallback contact and the maximum review time. Run the 500-call software exercise. Prepare one preloaded Pi and ESP32. Obtain a second independent supply. Confirm cold boot with no WAN, SIM, external time, cloud keys or maps. Check elapsed time with a stopwatch. A Pi with an incorrect clock must not silently corrupt incident order.
2. **Days 3–5.** Verify every lamp and control with users. Test a lost reply, unplug the link, fill a disposable test volume, simulate a stuck key and reboot the button mid-incident. A failed commit must produce zero positive receipts. Test a power cut on expendable media with backups and lab supervision. Record actual watt-hours and brownouts. Test the desk, screen, AP, switches and radios together.
3. **Days 6–8.** Survey 10 agreed fixed locations including inside rooms, behind closed doors, lower and upper floors, people standing between antenna and receiver, a street-facing window, different times and normal versus reserve power. Repeat stationary observations in safe wet weather only when permitted. No range estimate from line of sight alone. Use authorised equipment for each link under comparison.
4. **Days 9–10.** Borrow additional nodes for bursts of 5, 10, 20 and eventually 40 and 50 as equipment permits. Record the first request, all retries, the desk commit and the household receipt separately. Test one site disabled, then the shared switch, then the active desk. Verify a second route works with the primary truly off. With two boards, a multi-path result is unavailable. Label any traffic injection as synthetic. [50-house test and limits](../../decison.md#burst).
5. **Days 11–13.** Run scripted staff handover, an unanswered welfare case and a whole-building outage as tabletop scenarios. Reconcile a duplicate mock case at two desks and reject a stale closure. Freeze the build, rerun the worst case, record coverage gaps and demonstrate one recovery. Keep unvalidated features out of the physical demo.

## Collect evidence without hiding failures

Use the [press log header](press-log.csv). Give **every deliberate press** a unique ID before sending. Retries increment attempts on that row. A failed press remains in the denominator. Leave unobserved times blank and record why. Use anonymous site labels and a common monotonic time origin from a test observer or synchronised video. Never subtract clocks with unknown offset. Log the intended press independently of the receiver. Keep low-battery, no-packet and no-return failures separate. Avoid private mapping data in the repo.

* Primary endpoint — fraction of planned presses receiving the **correct authenticated saved receipt** within 60 seconds. Also record within 10 and 30 seconds. A desk echo is valuable evidence but may itself be lost. Verify at the button independently.
* Secondary endpoints — fraction stored, fraction of whole bursts completed, time to operator review and team read-back, duplicate dispatches, wrong indications, latency p50/p95 among successes with failures alongside, lowest-performing home, downtime, restarts and Wh/day. Report by site, condition, floor and accessibility needs. In a simulation report whole-burst results as well as per-packet results.
* Baselines — one send, bounded random retries, and independently powered second listener with a single selected return path. If testing raw slots include timing drift and beacon loss. Randomise the order within each location. Test ordinary and burst use on different days. Keep equipment, location, packet size and transmit configuration fixed when comparing retry methods.
* Initial screen — 30 deliberate presses per home, candidate site and condition, at least 29 correct round trips per 30. This is a siting filter, never a safety assurance. Ten homes × three sites × two conditions × 30 = 1,800 presses. Spread tests over sufficient days to meet permitted airtime limits. Stop on any false positive.
* Suggested gate for a larger **supervised drill** — ≥99% timely correct responses over at least 500 new physical attempts, ≥95% per tested location and condition with at least 30 each, no false receipts, no duplicate assignment, all scripted critical prompts reviewed within the partner's agreed interval, and a successful operator handoff. Test at least 20 independent peak bursts and publish incomplete-burst counts. A persistent blind spot blocks expansion there. Recheck after any antenna, firmware or building change. These are engineering targets subject to the partner’s risk assessment.
* Even zero failures in 500 independent trials gives a one-sided 95% upper bound of about 0.60% on failure probability, computed as `1 - 0.05 ** (1/500)`. A thousand packets from one kitchen do not represent a thousand independent households. Report uncertainty by site and event. Any sign-off for real use needs independent safety assessment and appropriate authority.
* Suggested power trial — measure through an entire 24-hour duty cycle, then test the partner’s outage target under full load. For 48 h at a measured 5 W, 80% conversion efficiency and 80% usable reserve fraction, nominal storage needed is `5 × 48 / (0.8 × 0.8) = 375 Wh`. A 20,000 mAh pack rated at 3.7 V is 74 Wh nominal, about 9.5 h at that load under those assumptions. Include screen and standby listener power, ageing, safe changeover and the risk of power-bank auto-shutoff. Use certified supplies and a qualified installer.

## Buy from the measured links

Aggregate one row per home, site and condition using [this synthetic example](synthetic-links.csv). Include all enrolled homes, even a home with zero replies. Enter zero attempts for a missing measurement so the gap is visible. Compare against an independent roster. Prices are the installed incremental cost of each listening site in whole rupees. Count a round trip only when a single isolated site delivered the correct durable response by the selected deadline. Group sites that share a roof, power source or common failure path under one conservative failure-group ID. Test shared components separately.

```sh
python scripts/ward-sites.py docs/field/synthetic-links.csv
python scripts/ward-sites.py docs/field/synthetic-links.csv --conditions normal
python scripts/ward-sites.py docs/field/synthetic-links.csv --conditions normal backup peak
```

For at most 16 sites per planning area the tool enumerates combinations. It minimises installed listener cost with two distinct qualifying failure groups per listed home in every requested condition. Missing rows never qualify. It assumes the same selected pair per home works in every condition. In the synthetic example normal power alone picks B+C at ₹16,000. With reserve power B fails H2, so A+C wins at ₹17,000. A+B alone could never qualify because both use roof1. Requiring the untested peak condition returns no plan and names both homes.

This is an equipment shortlist. It does not verify collision capacity, hidden dependencies, unlisted homes, link budget, staffing, an independent dispatch desk or real geographical coverage. Test the combined network before procurement.

## Ownership for a monsoon

| When | Responsible person and evidence |
|---|---|
| Enrolment | Volunteer and resident rehearse a test, agree consent, preferred language, accessible controls, backup route and how to pause or withdraw. |
| Monthly | Custodian runs a scheduled button-to-operator drill, checks batteries and escalation times, and logs missing devices for repair. No live alarm during a test. |
| Before monsoon and after resident changes | Ward lead verifies the confidential register, shifts, alternates, spare kits, safe response routes, key replacement and both listening paths. |
| At activation | Operator verifies backup power, local clock, contacts, reporting threshold and who owns the unresolved queue. Maintain a paper copy with access controls. |
| Shift change | Outgoing and incoming operators read back unresolved IDs, age, accepted teams and incomplete returns. Both sign. |
| Recovery | Review failures and coverage gaps with residents, reconcile all IDs, delete expired drill data according to policy, replenish supplies and rerun failed locations. |
