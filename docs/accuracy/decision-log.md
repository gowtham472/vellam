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

### D-011 - 2027-01-01 - Adjust historical rain with IMD daily grids - rules 2027.01.3

The [method and paired results](imd.md) update D-010 replay counts and the earlier ERA5 limitation. The 2015 record is recoverable at daily grid scale. Keep the history exclusion. No live thresholds changed. The new GCC Fengal comparison covers seven of nine named areas. Both versions catch all matched cyclone positives. October alerts rose from 37 to 61, so A-1 still needs independent gauge comparison and A-2 still needs verified negatives.

### D-010 · 2027-01-01 · Separate city data and exclude later flood records · rules 2027.01.2

**Decision.** Use the flood layer only inside its own coverage and strictly after its last included event. Chennai's year-only history has a conservative cutoff of 31 December 2015. Apply each city's own water, history and data revision. Keep Chennai reservoir links local. See the [import guide](../city-data.md).

**Paired software check.** Reused the archived weather, terrain, catchment and release inputs from D-009 for 65 places on each date. The [1 December 2015 replay](../backtest-2015-12-01.md) goes from 2 SEVERE, 3 HIGH, 42 WATCH and 18 LOW to 2 SEVERE, 2 HIGH, 15 WATCH and 46 LOW. This replaces the earlier 2015 result below. The quality of the coarse rainfall estimate remains a serious limitation. Excluding observations from the storm itself prevents them from influencing its rating.

The HIGH and SEVERE totals for the other runs stayed at 64 on [4 December 2023](../backtest-2023-12-04.md), 37 on [15 October 2024](../backtest-2024-10-15.md), 62 on [30 November 2024](../backtest-2024-11-30.md), 65 on [11 November 2021](../backtest-2021-11-11.md) and zero on [1 May 2024](../backtest-2024-05-01.md). Archived rain and release observations, present-day terrain and water maps still make these retrospective scenarios unsuitable for measuring advance forecast skill.

### D-009 · 2027-01-01 · Check nearby history under very heavy rain · rules 2027.01.1

**Why.** In the Michaung development replay, Perungudi's reference point lay 201 m from a mapped street that flooded in 2015. The 200 m cutoff excluded it. The other place factors did not fire. With 191.8 mm over 24 hours, the old table therefore returned WATCH. [Sphere India, page 1](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) reported inundation in both Perungudi and Velachery.

**Rule.** Keep the direct 60 m and 200 m thresholds. Immediately outside the 200 m boundary, sample the existing history layer at eight compass points 45 m from the query, half the nominal width of a GLO-90 terrain cell. Require complete map coverage and at least four points within 200 m of mapped flooding. In a very heavy rain window where no other place factor applies, raise WATCH to HIGH. The check cannot add to existing weights, counteract raised ground or produce SEVERE. The distance and vote are experimental choices. The [IMD classification](https://mausam.imd.gov.in/imd_latest/contents/pdf/forecasting_sop.pdf#page=110) defines the rainfall band only. The probes check sensitivity to location and can all see the same street.

**Paired software replay.** We used the same archived weather, terrain, catchment, reservoir and map inputs for 65 localities on each date. The baseline is 2026.12.3, including D-007. Earlier tables predating that terrain change have different HIGH and SEVERE counts. No required input failed in these runs. The totals below count localities at HIGH or SEVERE over 48 hours. A changed six-hour window need not change the overall level.

| Start date | Previous | Revised | Changed six-hour windows | Newly flagged localities |
| --- | ---: | ---: | ---: | --- |
| [4 Dec 2023](../backtest-2023-12-04.md) | 63 | 64 | 7 | Perungudi |
| [15 Oct 2024](../backtest-2024-10-15.md) | 37 | 37 | 0 | None |
| 30 Nov 2024 | 60 | 62 | 8 | Egmore and Perungudi |
| 11 Nov 2021 | 65 | 65 | 5 | None |
| 1 Dec 2015 | 5 | 5 | 0 | None. The rainfall archive badly underestimates this storm. |
| 1 May 2024 | 0 | 0 | 0 | None. The model recorded no rain in the tested windows. |

**Interpretation.** Four of eight probes met the rule at Perungudi. The Michaung replay identified 17 of 17 documented positives, previously 16. It flagged 47 of 48 places with unknown outcomes. These are development results. On the additional November 2024 date, reporting described flooded roads in [Perungudi](https://www.newindianexpress.com/cities/chennai/2024/Dec/01/heavy-rains-inundate-south-chennai-residents-face-flooding-sewage-overflow-poor-drainage-issues) and waterlogging [near Egmore](https://news.abplive.com/news/india/cyclone-fengal-makes-landfall-between-tamil-nadu-puducherry-causes-heavy-rains-disruption-chennai-andhra-pradesh-1734824). We checked those reports after examining the changed places. They cannot establish a city-wide detection or false alarm rate. The zero-rain control checks software response only.

**Reproduce.** Run `npm run backtest -- 2023-12-04`, replacing the date for each row. The output counts overall changes attributable to the history check. Adding `--write` updates the report and the app's generated summaries for the two displayed dates. For independent validation, freeze the rule and time-stamped forecasts before new storms. Score matched wet and dry observations at the same place, time and lead time. Keep unobserved points out of the confusion matrix and report their count separately.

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
