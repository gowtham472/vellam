# Vellam: the six-minute pitch

Two minutes on the problem and the solution, one minute on the stack and the architecture,
then the three-minute live demo in [demo-3min.md](demo-3min.md). Times are spoken time;
rehearse with a timer. Say it in your own words: the lines below are what each part must land.

## 1. Problem and solution (2:00)

| Time | Say | On screen |
| --- | --- | --- |
| **0:00 to 0:25** | "In December 2015 Chennai flooded and hundreds of people died. In December 2023 Cyclone Michaung flooded it again. Both times the rain was forecast two days ahead. What was missing was not the warning. It was knowing what the warning meant for *my* street, and getting help once the water came." | Landing hero |
| **0:25 to 0:50** | "Three things fail. First, forecasts are given for a district, in millimetres, and nobody knows what 200 mm means for their lane. Second, when the water rises, the phone network goes down with the power, just when people need to call for help. Third, the people sending rescue boats get calls from everywhere, in any order, with no way to tell who is most at risk or who is close to whom." | Still the hero |
| **0:50 to 1:20** | "Vellam handles both halves: know before the water, get help when it comes. **Before:** a 48-hour outlook for every street, in four plain levels, built from the forecast rain, the ground height, the drains, the 2015 flood record, the reservoirs and the tide. It shows its reasons, the place in 3D, and the water rising across it, so you can see where it goes first. Then the nearest higher ground." | The four role cards |
| **1:20 to 1:50** | "**During:** an SOS asks for facts, not a priority: how deep, is it rising, who is with you. Vellam computes the priority the same way for everyone. It goes by app, by SMS, or with no network at all over LoRa radios that relay it kilometres to a rooftop gateway. The ward officer sees one queue. Nearby requests are grouped into one job per boat, and the team gets a link with every location that keeps working offline." | |
| **1:50 to 2:00** | "We are honest about accuracy. The rain on the worst day of 2023 is within 2% of the airport gauge. The levels are not yet proven predictions, and we have a plan to prove them." | |

Keep the honesty line. If asked, the numbers and the plan are in
[accuracy/plan.md](accuracy/plan.md): 193 mm against 196 mm at Meenambakkam on the worst 24
hours, 16 of 17 documented flooded localities flagged in 2023, but 63 of 65 flagged overall,
so there is no false-alarm measure yet.

## 2. Tech stack and architecture (1:00)

| Time | Say |
| --- | --- |
| **0:00 to 0:20** | "Three clients: a web app that works as an installable PWA, an Android app, and any phone over SMS. A LoRa gateway in Python on the Meshtastic library, for when there is no network at all." |
| **0:20 to 0:45** | "One engine in TypeScript, in layers: pure rules at the core with no I/O, data sources behind ports, each with a circuit breaker, so a failed source is reported, never read as 'no rain'. It runs on AWS Lambda behind API Gateway, with DynamoDB for SOS requests, reports and check-ins, CloudFront in front of the city snapshot, and SNS for alerts. Deployed with SAM." |
| **0:45 to 1:00** | "Rain is ECMWF's model at 9 km through Open-Meteo; ground height is the Copernicus elevation model; rivers and lakes from OpenStreetMap. The drainage is the standard D8 method on a filled surface, and the 3D water spreads only from mapped water across lower ground. 168 automated tests. Every answer records the data and every rule that fired." |

A diagram for this minute: the System overview in [architecture.md](architecture.md).

## 3. Live demo (3:00)

Follow [demo-3min.md](demo-3min.md). Two changes since it was written:

- **3D is on the main map.** On any place card press **3D street**, or the cube button at the
  top right. The map tilts with buildings and terrain; drag the **water level** slider on the
  right edge up and watch the water spread from the rivers and the sea. The note under the
  slider says at what level water first reaches the spot.
- **Dispatch.** In the responder console, the **Dispatch** tab shows open requests grouped
  into one job per team. Name the team, press **Assign and share**, and send the message by
  WhatsApp or SMS. **Preview team view** opens what the team sees: each stop with its
  distance and direction from the team's GPS, working with no network once Vellam has been
  opened on that phone. **Mark rescued** there removes the request from the queue.
