# Velachery • Ward 177 Wi-Fi planning study
29 December 2026 | Vellam | Survey design only

**Start with a borrowed access point. Do not order 589 units from this drawing.** The question is whether a phone inside each home can get a correct reply from the desk on reserve power. No ward-wide indoor measurements, verified current flat roster or site agreements were available. No point on this map authorises drilling, cabling or electrical work.

[Offline map](ward-177.html) · [Four scale maps](ward-177.pdf) · [Base image](ward-177.png) · [Base coordinates](sites-50m.csv) · [GIS layer](sites-50m.geojson)

Download the HTML and open locally. Choose **one** radius at a time. Tap a point or select its ID, zoom to a neighbourhood, show the assumed circles or cable lines and export the chosen scenario. Coordinates in the CSV run longitude then latitude. External map links need internet. Location labels are the nearest mapped place, not official subdivisions. Nearest named road may be some distance away. Streets are proxies for adjacent permitted mounting sites. Orange infill dots need a site inside the block. Locate switches in separately approved protected buildings. No switch is intended to sit on a roadway.

## What the map measures

The [GCC Ward 177 final map](https://chennaicorporation.gov.in/gcc/delimited_ward/DELIMITED_WARD_MAPS_OF_GCC/FINAL_Z13_WARD_177_2018.pdf) shows the new ward combines parts of three old wards. Compare the [area sabha street list, pp. 653–660](https://chennaicorporation.gov.in/gcc/area_sabha/pdf/gazette.pdf#page=653) and [GCC delimitation](https://portal.chennaicorporation.gov.in/gcc/delimited_ward/pdf/2018_delimitation.pdf#page=181). This study covers one municipal ward, not Velachery assembly constituency.

- Geometry only from [Chennai Wards, OpenCity via ArcGIS](https://www.arcgis.com/home/item.html?id=ac1d4314999f47819e09e10658d942b5), Name 177, object 11. The item's fictitious demo attributes were excluded. Compared shape and landmarks with GCC. Treat border premises as uncertain. Local metre approximation at 13° N, 108,500 m per degree longitude and 110,630 m per degree latitude. Approximately 2.7825 km².
- [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), India quadkey 123312212, 2026-02-03 release, © Microsoft under [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/). Used 4,283 polygons with centres inside. Added 161 closed OpenStreetMap building ways with centres inside that did not intersect the selected Microsoft polygons. Gaps, merged roofs, sheds and commercial premises are possible. The 4,444 outlines are neither a house count nor an occupancy estimate.
- Roads, place labels and additional buildings © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Study extent](https://www.openstreetmap.org/#map=15/12.9781/80.2240). The exported derived site data is offered under ODbL 1.0. Building and road outlines are simplified for display.
- Sampled outlines at vertices and at intervals up to 12 m, deduplicated to 0.1 m and retained 32,957 positions inside the boundary. Started with 7,085 street samples along selected road classes every 12 m. Added inland infill candidates near points beyond street reach. Greedily picked sites covering the most outstanding points, then removed redundant sites in reverse order. All sample points were within the assumed radius in each matching plan before coordinate rounding. Counts are feasible geometric layouts, not proven minima. No wall, height, interference, capacity, path loss or occupancy calculation is implied.
- Grouped up to four APs at a possible switch within 65 m straight-line distance, preferring fuller groups and shorter runs. An isolated AP can need its own switch location. Actual routes, network capacity, surge protection, rights of way and backhaul must be engineered. **35.8% of sampled points have only one geometric AP in the 50 m plan.** This layout does not survive every single failure. When reach falls to 35 m at the same locations, 71.8% of sampled points remain in range. Re-plan using actual field results.

## Budget in Indian rupees

The budget assumes an existing usable local backbone with protected upstream power and permission to connect each switch. Public internet access alone is insufficient. Every hop must work when WAN service and mains power fail.

| Assumed reach | APs | Infill included | Switch groups | All new access equipment | Half reused |
|---|---:|---:|---:|---:|---:|
| 25 m | 2,046 | 427 | 558 | ₹4.76 crore | ₹2.72 crore |
| 35 m | 1,101 | 94 | 327 | ₹2.68 crore | ₹1.54 crore |
| 50 m | 589 | 11 | 200 | ₹1.55 crore | ₹89.32 lakh |
| 75 m | 272 | 0 | 134 | ₹90.74 lakh | ₹52.38 lakh |

| 50 m model | Unit cost | Count | Amount |
|---|---:|---:|---:|
| [EAP225-Outdoor reference](https://ltonlinestore.com/tplink-ac1200-eap225-outdoor-gigabit-access-point) | ₹6,300 | 589 | ₹37,10,700 |
| Cabling and terminations allowance | ₹2,000 | 589 | ₹11,78,000 |
| Site check, mounting and configuration allowance | ₹1,500 | 589 | ₹8,83,500 |
| [Four-port PoE switch reference](https://www.moglix.com/tp-link-5-ports-gigabit-desktop-switch-with-4-ports-poe-tl-sg1005p/mp/msnnkqgyx1wv9x) | ₹2,949 | 200 | ₹5,89,800 |
| Backup power system allowance | ₹30,000 | 200 | ₹60,00,000 |
| Existing local backbone connection allowance | ₹5,000 | 200 | ₹10,00,000 |
| Primary and spare desk, storage, display and power allowance | ₹70,000 | 2 | ₹1,40,000 |
| Contingency | 15% | | ₹20,25,300 |
| **Initial total** | | | **₹1,55,27,300** |

The AP listing displayed ₹6,300 in the body despite a lower title price. Hardware is illustrative. Confirm [AP power and PoE](https://www.tp-link.com/in/business-networking/omada-wifi-outdoor/eap225-outdoor/v3/) and [switch revision](https://www.tp-link.com/in/business-networking/unmanaged-switch/tl-sg1005p/). The reference switch is unmanaged. Use an isolated network and budget a managed alternative if required. A [₹17,950 battery listing](https://www.halovolt.com/products/shakti-12-12v-100ah-lithium-inverter-battery/) is a price anchor only. At 60 W measured load, 80% usable capacity and 80% conversion, eight hours requires 750 Wh nominal per cluster. A 24-hour target would require 2,250 Wh. Obtain qualified site designs and endurance tests for all active equipment, including upstream switches. The ₹30,000 figure does not promise a runtime.

Half reuse means 294 APs including cabling and 100 switches with working backup are available at no purchase cost in the 50 m case. Retain configuration, connection, desks and contingency. Total ₹89,31,935. Measure compatibility and count donated equipment at replacement cost in long-term budgets. As a sensitivity, 10% annual equipment upkeep on the all-new baseline is ₹15.53 lakh/year. No labour roster, wayleaves, fibre trenching, leases, major civil works, extra building-floor radios, secure service development, redundant paths or rescue operations are included. If the local backbone is missing, get a separate route quote. A LoRa link cannot simply replace all local switching and server functions.

## Trial before procurement

1. Borrow one AP and a desk. Rotate through representative streets, including sites 077, 190, 266, 308, 434, 467 and 533 in the 50 m plan, plus an orange infill point. Use a host-approved safe position in dry conditions. Collect baseline results before a second AP is introduced.
2. Get a consented, private list of every dwelling by floor, including informal homes and edge streets. Never publish those records. Try the [phone exercise](../../phone-drill.md) at the weakest occupied indoor point with doors closed, using low-cost Android devices and iPhones. Record every planned attempt, including failed joins, in the [trial sheet](../phone-trials.csv). Compare the phone uplink, saved reply, return after reconnection, and actual ward acceptance separately.
3. Test peak use, a failed access point, a failed switch, power cut and internet disconnection. Follow [Cisco site survey guidance](https://www.cisco.com/c/en/us/support/docs/wireless/5500-series-wireless-controllers/116057-site-survey-guidelines-wlan-00.pdf). Optimise measured links in small zones with the [site selector](../../../scripts/ward-sites.py). Re-test after moving sites. Keep every untested house on an explicit unresolved list.
4. Procure only after signed hosts, protected backhaul and maintenance quotes. A partial street trial or percentage of roof points can never certify every home. Phones with no battery and residents unable to use a phone need an assisted welfare plan.
