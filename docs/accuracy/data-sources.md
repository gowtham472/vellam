# Data sources

Every input Vellam uses, what it actually is, how it was checked, and what it gets wrong.
Checked against the live services on 2026-12-06 unless stated. Every assessment records the
rain model, the model cell, the elevation model and the rules version it used
(`Assessment.provenance`), so any answer can be traced back to this table.

## Rain

| Use | Source | Model / dataset | Resolution | How it was checked | Known limits |
| --- | --- | --- | --- | --- | --- |
| Live forecast, 3 days back and 2 ahead | [Open-Meteo forecast API](https://open-meteo.com/en/docs) | **ECMWF IFS HRES** (`models=ecmwf_ifs`), named explicitly since rules 2026.12.2 | about 9 km | The default's grid cell (12.970, 80.182 for Velachery) matches only `ecmwf_ifs` among 12 models queried | One cell covers several localities; convective bursts are smoothed |
| Chances of each level | [Open-Meteo ensemble API](https://open-meteo.com/en/docs/ensemble-api) | ECMWF ensemble, 50 members and control (`ecmwf_ifs025`) | 0.25°, about 28 km | In the code since the start; member count checked by tests | Coarser than the deterministic forecast, so its chances are for the wider area |
| Replays from 2017 | [Open-Meteo historical weather API](https://open-meteo.com/en/docs/historical-weather-api) | **ECMWF IFS analysis** (`models=ecmwf_ifs`) | about 9 km | Same cell and values as the default for December 2023 | Low over several days, close on the peak (below) |
| Replays before 2017 | Same | **ERA5 reanalysis** (`models=era5`) | 0.25°, about 31 km | IFS returns no data for 2015 (72 of 72 hours empty); ERA5 does | **Far too low for city storms** (below). Each such replay says so in its evidence |
| Forecast track record | [Open-Meteo previous runs API](https://open-meteo.com/en/docs/previous-runs-api) | Day-ahead forecast against what the model later analysed | about 9 km | Existing tests | Compares the model with itself, not with gauges |

### Rain compared with gauges

Gauge figures are as reported by the sources linked, which cite IMD. IMD's daily window runs
from 08:30 to 08:30 IST; model sums use the matching hours.

| Event | Gauge (reported) | Model | Model as share of gauge |
| --- | --- | --- | --- |
| Chennai, 24 h to 08:30 on 2 Dec 2015 | 345 mm ([NASA Earth Observatory](https://earthobservatory.nasa.gov/images/87131/historic-rainfall-floods-southeast-india), [The Weather Channel](https://weather.com/news/news/chennai-india-floods-december-2015)); station average 286 mm ([World Weather Attribution](https://www.worldweatherattribution.org/chennai-floods-december-2015/)) | ERA5: 50.8 mm (Nungambakkam and Meenambakkam fall in one 31 km cell) | **15%** |
| Meenambakkam, 24 h to 05:30 on 4 Dec 2023 | 196 mm ([The News Minute](https://www.thenewsminute.com/tamil-nadu/chennai-records-highest-amount-of-rainfall-since-2015-floods), [The South First](https://thesouthfirst.com/news/chennai-region-sees-heavy-downpour-for-12-hours-as-cyclone-michaung-is-at-its-closest-to-city)) | IFS: 193.4 mm, wettest 24 h of 3 to 5 Dec | about 99% (windows differ by a few hours) |
| Nungambakkam, 3 to 5 Dec 2023 | about 470 mm ([The News Minute](https://www.thenewsminute.com/tamil-nadu/chennai-received-more-rainfall-in-2023-compared-to-2015-a-look-at-rainfall-statistics)) | IFS: 301.4 mm | about 64% |
| Meenambakkam, 3 to 5 Dec 2023 | about 420 mm (same) | IFS: 254.6 mm | about 61% |

These are news reports of IMD readings, not IMD's own published records; replacing them with
IMD station data is task A-1 in the decision log.

## Terrain and water

| Use | Source | What it is | Resolution | Known limits |
| --- | --- | --- | --- | --- |
| Height, low ground, depressions | [Open-Meteo elevation API](https://open-meteo.com/en/docs/elevation-api) | Copernicus DEM GLO-90 | 90 m | A **surface** model: rooftops count as ground in built-up areas, so height differences under a few metres are noise. The thresholds are 5 and 10 m for that reason |
| Land draining to a place | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium) | A blend; over India mostly SRTM | about 30 m source, read at zoom 12; each 300 m cell is the 25th percentile of its ~64 pixels | Traces drainage over the surface, not through drains or canals; results are sensitive to rooftop noise (decision D-007) |
| Where water can reach in 3D | Same tiles at zoom 14, and water features from the OpenFreeMap vector tiles | Priority-flood from mapped water (decision D-008) | about 9 m pixels over a 30 m source | Water features only where the map tiles have loaded; drains, walls and pumps not modelled |
| Water bodies, Chennai | OpenStreetMap, bundled (`engine/src/data/chennai-water.json`, built by `scripts/fetch-water.py`) | Lakes, rivers, canals, drains as mapped | Vector | As complete as OSM volunteers made it; dated by the build |
| Water bodies elsewhere | [Overpass API](https://overpass-api.de) | OpenStreetMap, live | Vector | Same; rate-limited |
| Sea level for tide lock | [Open-Meteo marine API](https://open-meteo.com/en/docs/marine-weather-api) | Modelled sea level including tide | Ocean model cell | A model, not a tide gauge |

## History and reports

| Use | Source | What it is | Known limits |
| --- | --- | --- | --- |
| Streets flooded in 2015 | [osm-in/flood-map](https://github.com/osm-in/flood-map) | Streets residents marked as flooded during December 2015 | Crowd-sourced, uneven by neighbourhood, one event; a street missing is not a street that stayed dry |
| Reservoir releases | [CMWSSB lake levels](https://cmwssb.tn.gov.in/lake-level) | Chennai Metro Water's daily table, read from HTML | No API; the reader fails loudly if the layout changes |
| Residents' reports | Vellam users | Depth at a point, optional photo checked by a model | Anonymous; one report alone raises a street to WATCH at most |
| Places listed | OpenStreetMap locality centres (`engine/src/data/chennai-places.json`) | 65 Chennai localities, major Indian cities | One point per locality |
| Rain classes | [IMD heavy rainfall classification](https://rsmcnewdelhi.imd.gov.in/uploads/archive/8/8_f9822f_heavy%20rainfall%201506.pdf) | 24-hour thresholds 15.6, 64.5, 115.6, 204.5 mm | Daily classes applied to rolling 24-hour sums |
| Backtest truth | Relief agency situation reports and press (`docs/backtest-*.md`) | Localities named as flooded | Positives only: no record says where it stayed dry |

## Not used, and why

| Source | Why not yet |
| --- | --- |
| IMD gridded daily gauge rainfall (0.25°, imdpune.gov.in) | The right truth for rain, but daily, not hourly, and needs a download pipeline: task A-1 |
| GPM IMERG (NASA, 0.1°, half-hourly) | Needs an Earthdata account and a processing pipeline: candidate for A-1 |
| IMD district warnings | No stable machine-readable feed found: task A-3 |
| C-FLOWS (NCCR / MoES Chennai flood warning) | Not publicly accessible as data: task A-4 |
