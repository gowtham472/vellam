# Adding detailed data for another Indian city

Chennai is the only detailed production map. A coordinate elsewhere can still receive an assessment based on available inputs. The new importer supports separate water maps, flood histories, named places and grids for other Indian cities. It does not create survey data, train a forecasting model or enable a second city's alerts.

## Prepare the data

Use the [synthetic example](../tests/fixtures/city-packs.json) to check your export. The two locations near Pune and the example.org data sources exist only for software tests. Never publish them as a real map.

| Field | What to supply |
| --- | --- |
| `id`, `name`, `revision` | Unique lowercase city slug, display name and release identifier. Change the revision with every data update. |
| `places` | 1–150 distinct public locality names and reference points, each with numeric `lat` and `lon`. Use WGS84 decimal degrees, latitude first. Keep private addresses and household IDs out. |
| `water` | Source URL, survey bounds in south, west, north, east order, names, kinds and samples. Each sample is [latitude, longitude, zero-based name index, zero-based kind index]. Sample water edges along their length. A lake's centre alone misses shoreline risk. |
| `history` | Optional source URL, its own survey bounds, pairs of latitude and longitude for recorded flooding, and `through` as YYYY-MM-DD. Use the last included event date or a conservative later cutoff. Omit the layer when unknown. Unreported streets have unknown outcomes. |
| `grid` | Numeric south, west, north, east and step in degrees within the water map. At most 1,000 cells. Check storage and execution time on a trial run. |

Give public HTTPS source references without tokens or query strings. Record survey dates, permissions, resolution, coverage gaps and attribution with the import. Use non-overlapping city rectangles, including their edges. The bounds check is a geographic sanity check. It cannot verify municipal boundaries or whether a layer is complete. A partial dataset needs a smaller, truthful coverage area.

## Check a release candidate

1. Export a JSON array with **all additional cities**. Run `npm run city:check -- path/to/candidate.json`. To exercise just the format, run `npm run city:check -- tests/fixtures/city-packs.json`.
2. Review the points on a map with a local partner. Check coordinate order, duplicate samples, the edges of coverage, inland and coastal sites, and known places on both sides of water. Verify that no history observation comes from a later event than the stated cutoff.
3. Replace [city-packs.json](../engine/src/data/city-packs.json) with the reviewed array, keeping every approved city. Run `npm run city:check` and `npm run verify`. Deploy the engine first to a test environment. The registry ships with the Lambda bundle.
4. Run the snapshot function with `{"city":"your-id","date":"YYYY-MM-DD"}` for each historical event. The history layer is excluded on and before its cutoff. Weather and release observations make this a retrospective check. Compare with dated, independent street observations, including confirmed dry places and at least one dry day. Save forecasts before storms to measure misses, false alarms and warning lead time.
5. For a live trial, invoke the snapshot and grid functions separately with `{"city":"your-id"}`. Check that the snapshot has eight windows, no missing localities and the right revision. Repeat grid runs until pending and failed counts are zero. A revision change requires new snapshots and grids. Confirm result sizes fit DynamoDB and that upstream weather request rates and Lambda duration fit the deployment.
6. Use `GET /cities`, `/places?city=your-id`, `/city?city=your-id&date=YYYY-MM-DD`, `/grid?city=your-id` and `/assess?city=your-id&lat=...&lon=...`. Street assessments automatically select data by coordinates. Existing URLs without a city keep their default behaviour. Unknown city IDs on these routes fail explicitly.

## Before public use

Chennai has dedicated river and reservoir links. Add and verify equivalent feeds, emergency contacts and locally calibrated thresholds where needed. Test the language and map framing with residents. The public replay catalogue and default schedules remain Chennai-focused. Configure separate schedules and a city-specific dashboard and subscription policy before expanding service. Running a new city's snapshot never authorizes a Chennai broadcast.

The [integration tests](../tests/city-readiness.test.ts) exercise a synthetic city, version changes, data cutoffs, invalid requests and failed replays. They cannot establish real-world coverage or accuracy. Keep SOS available at every level.

