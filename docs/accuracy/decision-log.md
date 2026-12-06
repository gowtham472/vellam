# Accuracy decision log

Every decision that changes what Vellam says, or what data it says it from: what was decided,
why, the evidence, and the measured effect. Newest first. The rules version in each entry is
recorded on every assessment (`Assessment.provenance.rulesVersion`), and every assessment
writes its rule-by-rule trail to the decision log stream (`Assessment.decisions`; one JSON line
per assessment in CloudWatch, or `engine/decisions.local.jsonl` locally).

How to add an entry: change one thing, rerun `npm run backtest -- <date>` for each storm in
`web/src/storms.ts`, and record before and after here. A change without a measured effect is
recorded as such.

## Decisions

### D-008 · 2026-12-06 · The 3D water spreads from water, not from every low pixel

**Decided.** The 3D view's water slider used to paint every pixel below the level blue (a
"bathtub"), flooding sealed hollows no water can enter. It now floods only cells joined to a
mapped river, lake, canal or the sea by ground at or below the level
(`engine/src/core/inundation.ts`): priority-flood outward from the water, which gives each cell
the lowest level at which water reaches it, in O(n log n) for the 768 by 768 pixel view.

**Why.** A sealed low spot is not under water just because it is low; showing it so would tell
someone to move a car out of a street that stays dry, or to leave one in a street that does not.

**Effect.** Velachery (12.9756, 80.2207): water from mapped water first reaches the spot at 6.0 m;
209 mapped water features seed the flood. The page says the slider is geometry, not a forecast.

### D-007 · 2026-12-06 · Terrain cells summarise all their pixels · rules 2026.12.3

**Decided.** Each 300 m cell of the catchment grid was the height of the one 38 m pixel at its
centre. It is now the 25th percentile of every pixel in the cell (about 64).

**Why.** The elevation is a surface model: roofs and trees only ever raise it, so one pixel can be
a rooftop, and a low percentile of many pixels is nearer street level.

**Effect.** Measured over the 65 localities: 24 reach the 1.5 km² upstream threshold (21 before).
21 localities crossed the threshold one way or the other, which shows how sensitive drainage
traced on a 30 m surface model is in a city this flat. Backtests: Michaung 2023 53 SEVERE, 10 HIGH,
2 WATCH (was 55, 8, 2), still 16 of 17 documented localities caught; October 2024 37 HIGH, 24
WATCH, 4 LOW (was 36, 26, 3). Treat the upstream factor as the least certain factor until A-5.

### D-006 · 2026-12-06 · D8 drainage can no longer loop · rules 2026.12.3

**Decided.** Shallow hollows (up to 3 m, elevation noise) are filled and deep ones kept, by running
priority-flood a second time with each deep hollow's bottom as an outlet; every cell is then
routed down the steepest of its eight neighbours on that one surface (Barnes, Lehman and Mulla
2014).

**Why.** A cell in a shallow hollow was routed on the filled surface while its neighbours followed
the real ground, so a pit and the cell beside it could drain into each other forever, and land
upstream of the loop was counted as not reaching the place. A property test on 40 random rough
terrains fails on the old code and passes on the new.

**Effect.** With the same heights, the upstream area grows where loops were losing land (for
example Vyasarpadi 0.81 to 3.78 km², Pulianthope 1.17 to 5.31 km²); 23 localities reach the
threshold (21 before).

### D-005 · 2026-12-06 · Record every rule decision and its data · rules 2026.12.2

**Decided.** Each assessment carries `provenance` (rain provider, dataset, model, model cell,
gap hours; elevation model; rules version) and `decisions` (each rule applied, in order, with
its inputs: rain class, bursts, every factor and weight, susceptibility, tide lock, each window,
reservoir floor, reports floor, final level). The pipeline writes one line per assessment to the
decision log.

**Why.** An answer that cannot be traced cannot be checked, and accuracy work needs past answers
to compare with what happened.

**Effect.** No change to any level (all 148 earlier tests unchanged; 9 new tests).

### D-004 · 2026-12-06 · Missing rain is never read as dry · rules 2026.12.2

**Decided.** An hour the source leaves empty used to become 0 mm (`rain[i] ?? 0`). Now gaps of
up to 3 hours are filled with the mean of the hours either side and reported
(`quality.rainGapHours`); a longer gap fails the request, so a live answer falls back to the last
complete forecast and a replay reports the place as missing.

**Why.** A gap during a storm read as a dry spell and lowered the level silently. Found while
checking sources: `models=ecmwf_ifs` returns 72 empty hours for December 2015, which the old code
would have read as no rain during Chennai's worst flood.

**Effect.** No change on the three storms replayed (their records have no gaps); prevents a
silent false LOW.

### D-003 · 2026-12-06 · ERA5 replays are labelled as understated

**Decided.** Replays before 2017 use ERA5 by name, and each says in its evidence that ERA5
under-records city storms, with the measured comparison.

**Why.** For the 24 hours to 08:30 on 2 December 2015, ERA5 gives 50.8 mm over Chennai; IMD
reported 345 mm ([NASA Earth Observatory](https://earthobservatory.nasa.gov/images/87131/historic-rainfall-floods-southeast-india)).
The model sees 15% of the rain. It is the only hourly record available before 2017.

**Effect.** Measured on the 1 December 2015 replay: 65 localities, **2 SEVERE, 3 HIGH, 42 WATCH,
18 LOW**. Chennai's worst modern flood is rated mostly WATCH because of the rain data, not the
rules. Until A-1 is done, the 2015 replay must not be shown as evidence the rules work.

### D-002 · 2026-12-06 · Replays from 2017 use the IFS analysis, named

**Decided.** `models=ecmwf_ifs` for replays from 2017, `era5` before.

**Why.** For December 2023 the archive default already returned IFS (same cell, same values),
but nothing in the code said so, and the default changes with the date. IFS at about 9 km
resolves different values for Nungambakkam and Meenambakkam; ERA5 puts both in one cell.

**Effect.** Michaung 2023 unchanged (55 SEVERE, 8 HIGH, 2 WATCH; 16 of 17 documented localities
caught). October 2024 unchanged (36 HIGH, 26 WATCH, 3 LOW). Against gauges, IFS is close on the
wettest 24 hours (193 mm against 196 mm at Meenambakkam) but about 35% low over three days
([data-sources.md](data-sources.md)).

### D-001 · 2026-12-06 · The live forecast model is named: ECMWF IFS

**Decided.** `models=ecmwf_ifs` on every forecast request.

**Why.** The provider's default chooses a model per location and may change without notice; the
answer then rests on an unnamed model. The default's grid cell over Chennai matches only IFS of
12 models queried, so naming it keeps today's behaviour and makes it explicit and recorded.

**Effect.** None today by construction; future provider changes can no longer alter answers
silently.

### D-000 · Before 2026-12 · Thresholds in force

Recorded from the code, where each has its reasoning (`engine/src/core/assess.ts`,
`reports.ts`, `triage.ts`):

| Threshold | Value | Basis |
| --- | --- | --- |
| Rain classes | 15.6, 64.5, 115.6, 204.5 mm in 24 h | IMD classification |
| Burst | 50 mm in 3 h counts as heavy | Judgement; drains overflow on intensity |
| Soaked ground | 115.6 mm in the previous 72 h | IMD very heavy; 64.5 mm marked 47 of 65 places HIGH on 15 Oct 2024 |
| Flooded in 2015 | street within 60 m (+2), area within 200 m (+1) | 60 m reaches 25% of random city points, 200 m 62% |
| Low ground | 5 m or lower | Surface model noise; 2 to 3 m called Velachery raised ground |
| Depression / raised ground | 5 m below / 10 m above the 1 km ring median | Same |
| Near water | 100 m (+2), 300 m (+1) | Judgement |
| Susceptibility | weight 1 SOME, 2 or more HIGH | Judgement |
| Reports | one report WATCH at most; two agreeing reach HIGH | Anonymous reports can be false |

## Open accuracy tasks

| Id | Task | Why it matters | What done looks like |
| --- | --- | --- | --- |
| A-1 | Gauge-corrected replays: scale the model's hourly rain so each IMD day matches IMD gridded gauge rainfall (or GPM IMERG) | The 2015 replay sees 15% of the rain; 2023 sees about 63% over three days | Replays within 20% of gauge daily totals; 2015 replay rerun and logged |
| A-2 | Negative controls in the backtest: localities documented as **not** flooded, and dry days | 63 of 65 places HIGH or worse in 2023 shows the rules do not discriminate; positives alone cannot show false alarms | A precision figure next to the catch rate |
| A-3 | IMD district warnings as a minimum level | Official warnings must never be contradicted downwards | Level never below the district colour; logged as a decision step |
| A-4 | Calibrate weights against outcome labels (resident reports with photos, corporation complaints, Sentinel-1 flood extents) | The weights are judgements | A fitted model beside the rules, compared in the backtest |
| A-5 | Ground-only elevation where available (city or drone LiDAR) | The surface model counts rooftops | Low-ground and depression factors recomputed and backtested |
| A-6 | Track record against gauges, not the model's own analysis | The current track record compares the model with itself | Day-ahead forecast against IMD station rain |
