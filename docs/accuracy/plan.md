# Accuracy: what we can claim, and the plan

## What we can say today, with evidence

| Claim | Evidence |
| --- | --- |
| Every answer is traceable | Each assessment records the rain model and the model cell it came from, the elevation model, the rules version, and every rule that fired with its inputs; one decision-log line per assessment |
| The rain comes from a named, high-resolution model | ECMWF IFS at about 9 km, chosen explicitly (D-001), the model the provider's default already resolved to over Chennai |
| Missing data is never read as "no rain" | Gaps are filled from neighbouring hours and reported, or the request fails over (D-004); tested |
| On the worst 24 hours of Cyclone Michaung, the rain is close to the gauge | IFS 193.4 mm against 196 mm reported at Meenambakkam ([data-sources.md](data-sources.md)) |
| Drainage tracing is the standard method, implemented correctly | D8 flow directions on a priority-flood conditioned surface (Barnes et al. 2014); loop bug found and fixed, with a property test (D-006) |
| The 3D water is hydrologically connected | Water spreads only from mapped water across lower ground (D-008); tested |
| The revised 2023 development replay flagged all 17 documented flooded localities | It flagged 65 of 65 overall. See the [paired IMD comparison](imd.md). |

## What we must not claim

- That the levels are **accurate predictions**. We used Michaung to refine the rules.
  The 48 localities without labels cannot tell us how often the model raises false alarms.
- That the **2015 replay** recovers street or hourly peaks. [IMD daily adjustment](imd.md) retains modelled timing.
- That the **upstream factor** is reliable: on a 30 m surface model in a city this flat, small
  changes in how heights are read move a third of the localities across its threshold (D-007).

## The plan, in order

| Step | What | Data | How we know it worked |
| --- | --- | --- | --- |
| 1 | **Gauge-corrected rain.** Scale the model's hourly rain so each IMD day (08:30 to 08:30) matches IMD's gridded gauge rainfall; use GPM IMERG where gauges are missing | IMD 0.25° daily gridded rainfall ([IMD Pune](https://imdpune.gov.in)); NASA GPM IMERG half-hourly 0.1° | Replays within 20% of gauge daily totals at Nungambakkam and Meenambakkam; 2015 rerun |
| 2 | **Negative controls.** Add localities documented as *not* flooded in each storm, and dry days | Corporation situation reports listing affected wards; dry-season dates | A false-alarm rate (precision) beside the catch rate (recall) |
| 3 | **Outcome labels.** Satellite flood extents for past storms | Sentinel-1 SAR (Copernicus, free) flood maps for Dec 2015, Dec 2023, Oct 2024; UNOSAT / Copernicus EMS where published | Every locality labelled flooded or not per storm, not only the press-named ones |
| 4 | **Calibrate the weights.** Fit the factor weights and thresholds to the labels from step 3 with logistic regression, keeping the rules as the explanation | Steps 1 to 3 | Cross-validated across storms: trained on two, tested on the third |
| 5 | **Ground, not rooftops.** Replace the surface model with a ground model where one exists | Bare-earth DEMs (FABDEM, 30 m, buildings and trees removed; city or drone LiDAR where available) | Low-ground, depression and upstream factors recomputed and backtested |
| 6 | **Official warnings as a floor.** Never show a level below IMD's district warning | IMD district nowcasts and warnings | Logged as a decision step on every answer |
| 7 | **Track record against gauges.** Compare day-ahead forecasts with IMD station rain, not with the model's own analysis | IMD station observations | A forecast skill score per station, shown on the place page |

Each step is recorded in [decision-log.md](decision-log.md) with its before-and-after backtest.
