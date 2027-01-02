# Chennai historical rainfall adjustments

1 January 2027 · Rules 2027.01.3 · Local replay results

The rainfall gap in December 2015 was in the model input. [IMD Pune](https://imdpune.gov.in/cmpg/Griddata/Rainfall_25_NetCDF.html) publishes daily 0.25° rainfall grids. Credit Pai et al. (2014), MAUSAM 65(1), 1–18. [BREEZE, table 1](https://mausam.imd.gov.in/chennai/imsimd/archives/BREEZE%20Vol_20-2_May2021.pdf#page=25) also lists 294 mm at Nungambakkam and 494 mm at Tambaram. The [event study](https://ametsoc.net/eee/2015/17_india_precip.pdf#page=2) identifies the 08:30 IST observation boundary.

## Reproduce

Download the annual IMD NetCDF files for 2015, 2021, 2023 and 2024 as `dist/imdYYYY.nc`. With SciPy installed run `python scripts/extract-imd.py` then `npm run backtest -- 2015-12-01` or another date below. Archive revisions can change the hourly series. The table uses the same archived hourly inputs and terrain on both sides.

The [extractor](../../scripts/extract-imd.py) checks the calendar axis and omits negative fill codes. The [adjuster](../../engine/src/pipeline/imd.ts) uses the nearest valid grid centre within 35 km, including inland cells for masked coastal points. This distance is a modelling choice. The extract covers four daily totals ending two days before through one day after each start date. Other hours retain model values. Each complete day uses its gridded total divided by the original model sum. Half of the 08:00 hour belongs to each adjacent day. Recombining into hourly bins preserves mass but loses sub-hour timing. Provenance records the original model, selected grid coordinates, dates and both totals. Days without a model rain pattern cannot be redistributed. Forecasts and series with reported gaps bypass adjustment.

## HIGH or SEVERE out of 65

| Event | Original | Adjusted | Matched flooded areas flagged |
|---|---:|---:|---|
| Michaung | 64 | 65 | 17/17 in both |
| Fengal | 62 | 61 | 7/7 in both |
| October 2024 | 37 | 61 | Unknown |
| November 2021 | 65 | 65 | Unknown |
| December 2015 | 4 | 65 | Unknown |
| May 2024 dry control | 0 | 0 | No alerts in either run |

[Fengal evidence, GCC section 4.4](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) names nine areas. The [comparison](../backtest-2024-11-30.md) identifies two unmatched names and two geographic aliases. The positive matches predated this change in the sense that the old levels also flagged these areas. The labels are new.

## Limits

The day ending 2 December 2015 has 329.34 mm at 13.25° N, 80.25° E and 349.63 mm at 13° N, 80° E. These spatial averages cannot recover the 494 mm peak at Tambaram. Modelled hour intensities, runoff, short bursts and the placement of the peak remain uncertain. The six-hour assessment endpoints differ from IMD reporting times. The 2015 flood map stays excluded from its own replay.

The October jump is a warning about possible overprediction. Verify against withheld hourly gauges, inundation and dry streets before changing live thresholds. A single dry control and positive-only reports cannot establish precision, specificity or forecast accuracy.
