# Vellam: the six-minute pitch

Three minutes of slides, then a three-minute live demo. The deck is
`presentation/Vellam_HackForSocialCause.pdf` (5 slides). Keep
`presentation/Vellam_HackForSocialCause_full_backup.pdf` (14 slides) open in another window
for questions.

Say it in your own words. The lines below are what each part must land. Rehearse with a timer
twice: the demo is tight.

## The plan at a glance

| Time | On screen | Part | Judging criteria it answers |
| --- | --- | --- | --- |
| 0:00 to 0:10 | Slide 1, Cover | Who we are | Presentation |
| 0:10 to 1:00 | Slide 2, The Problem | Why this matters in Chennai | Relevance, Social Cause Impact |
| 1:00 to 2:00 | Slide 3, The Solution | What Vellam does, for whom | Functionality, Creativity, Social Cause Impact |
| 2:00 to 3:00 | Slide 4, Vellam Architecture | How it is built | Technical Strength |
| 3:00 to 5:45 | Slide 5, then the live app | It works, end to end | Functionality, Creativity, Presentation |
| 5:45 to 6:00 | Slide 5, Thank you | Close, team | Teamwork, Social Cause Impact |

## 1. Cover (0:00 to 0:10)

**Slide 1: Cover.**

> "We are Team DoodleByte from Sri Sairam Engineering College. This is Vellam, street-level
> flood preparedness and community response for Chennai."

## 2. The Problem (0:10 to 1:00)

**Slide 2: The Problem.** Point at the three cards, then the three numbers.

> "In December 2015 Chennai flooded and hundreds of people died. In December 2023 Cyclone
> Michaung flooded it again. Both times the rain was forecast two days ahead. The warning
> arrived; it never reached the street."
>
> "Three things fail. Forecasts stop at the district, in millimetres: nobody knows what 200 mm
> means for their lane. When the water rises the phone network goes down with the power, just
> when people need to call for help. And rescue teams get calls from everywhere, in any order,
> with no way to tell who is most at risk or who is close to whom."
>
> "345 mm in a day in 2015. 196 mm at Meenambakkam in 2023. This is not rare; it repeats."

*Relevance: the Environment and Sustainability theme, a real city, real dates. Impact: lives,
not convenience.*

## 3. The Solution (1:00 to 2:00)

**Slide 3: The Solution.** Point at the blue strip (before and during), then the four roles.

> "Vellam does both halves: know before the water, get help when it comes."
>
> "**Before:** a 48-hour outlook for every street, in four plain levels, built from the forecast
> rain, the ground height, the drains, the 2015 flood record, the reservoirs and the tide. It
> shows its reasons, the place in 3D, and the water rising across it."
>
> "**During:** an SOS asks for facts, not a priority: how deep, is it rising, who is with you.
> Vellam computes the priority the same way for everyone. It goes by app, by SMS, or with no
> network at all over LoRa radios that relay it to a rooftop gateway."
>
> "Four roles, each with its own space: the **resident**, the person **in danger**, the
> **volunteer** checking on a neighbour, and the **responder** who sends the boats."

*Creativity: facts in, priority out; a flood model that shows its reasons; an SOS that works
with no network. Functionality: every role on this slide is built.*

## 4. Vellam Architecture (2:00 to 3:00)

**Slide 4: Vellam Architecture.** Trace it left to right with your hand.

> "Clients on the left: the web app, the Android app, the LoRa gateway in Python, and any phone
> by SMS."
>
> "In the middle, AWS, serverless. API Gateway calls one API function with 22 routes. A
> scheduler runs the snapshot of every place every three hours and the city grid every hour.
> DynamoDB holds SOS requests, reports and check-ins; SNS sends the alerts; keys live in
> Parameter Store."
>
> "On the right, open data: ECMWF rain through Open-Meteo, terrain, OpenStreetMap, the lake
> levels. Each source has a circuit breaker, so a failed source is reported, never read as
> 'no rain'."
>
> "Dashed boxes are what we add before a public launch: CloudFront, per-person accounts, an SMS
> number. Deployed with SAM from one template, 168 automated tests in CI."

*Technical strength: code quality (tests, CI), architecture (layers, ports, breakers),
scalability (serverless, zero idle cost, throttled routes, cache planned).*

## 5. Live demo (3:00 to 5:45)

**Slide 5 stays up for a second**, then switch to the browser. Follow the setup in
[Before you present](#before-you-present) first.

| Time | Show | Say | Criteria |
| --- | --- | --- | --- |
| **3:00 to 3:25** | Map. Dock **Storms**, then **Cyclone Michaung**. Red pins pulse; tap the first card. | "4 December 2023, replayed through the same rules. Most urgent places first, each with its reasons." | Functionality |
| **3:25 to 3:45** | **3D street** on the card (or the cube button). Drag the **water** slider up. | "The same place in 3D. Raise the water and see where it reaches first. The red line is the level where it reaches this spot." | Creativity, user experience |
| **3:45 to 4:10** | Press **S**. **Waist**, **Elderly +1**, **Water still rising**: it turns **P1**. **Send SOS**. | "People give facts, never a priority; asked to choose, everyone chooses the worst. Waist-deep, rising, an elderly person: P1, the same for everyone." | Functionality, Impact |
| **4:10 to 4:30** | Terminal 3: press **Enter**. Messages arrive from the mesh; acknowledgements go back. | "No phone network at all: LoRa radios relay the same code to a rooftop gateway. It writes every request to disk first, then posts it, and answers over the radio." | Creativity, Technical strength |
| **4:30 to 5:20** | Responder tab: the queue, P1 first, with radio signal and hops. **Dispatch** tab: requests grouped into one job per boat. Name the team, **Assign and share**, then **Preview team view**. | "One queue, whatever channel each request came by. Nearby requests become one trip. The team gets a link: every stop, the shortest route along the streets, and it keeps working offline." | Functionality, Impact |
| **5:20 to 5:45** | In the team view, **Mark rescued**: the stop fades off the route. Back to the queue: it is gone. | "Rescued, and the queue updates. From the forecast to the rescue boat, in one system." | Functionality |

## 6. Close (5:45 to 6:00)

**Back to Slide 5: Thank you.**

> "We built it as three: [Name 1] on the flood engine and the data, [Name 2] on the web and
> Android apps, [Name 3] on the LoRa gateway and the cloud. Vellam supplements 112 and official
> warnings; it shows its reasons, and it keeps working when the network does not. Thank you."

*Teamwork: say each name and part. Fill in the names and adjust the split before you present.*

## Before you present

Ten minutes earlier, three PowerShell terminals at the repository root.

1. **Terminal 1, the API** (builds the city snapshot, about 40 seconds; wait for
   `City snapshot ready`):

   ```powershell
   $env:VELLAM_MESH_KEY="demo-mesh-key"; $env:VELLAM_WARD_KEY="demo-ward-key"; npm run dev:api
   ```

2. **Terminal 2, the web app:**

   ```powershell
   npm run dev:web
   ```

3. **Terminal 3, the gateway.** `cd gateway`, then type this **without pressing Enter**:

   ```powershell
   $env:VELLAM_API_URL="http://localhost:8787"; $env:VELLAM_GATEWAY_KEY="demo-mesh-key"; python -m vellam_gateway run --simulate scenarios/demo.txt --gateway-id velachery-roof --name "Velachery roof" --lat 12.9756 --lon 80.2207 --heartbeat 10
   ```

4. **Warm up**, so nothing loads on stage:
   - Open http://localhost:5183/#/replay/2023-12-04 once (the replay builds in about 15 s).
   - Open one place in 3D so the terrain tiles are cached.
   - Open http://localhost:5183/#/sos and **allow location**.
   - Second tab: http://localhost:5183/#/ward, key `demo-ward-key`, **Open the console**.
   - Light theme, browser zoom 100%, full screen. Deck open on slide 1 in another window.

5. **Network:** the map tiles, the 3D terrain and the team's street route need the internet.
   The forecast comes from Open-Meteo, which has a daily request limit: check a live place the
   morning of the pitch, and lean on the Michaung replay if it is refusing.

## If something goes wrong

| Problem | Recovery |
| --- | --- |
| The map is blank | Wait three seconds, or reload; keep talking. |
| The replay says "being prepared" | Press **Try again** after ten seconds. |
| SOS says "Location needed" | **Try again** and allow location; or go straight to the LoRa part. |
| The gateway command fails | Show the queue with the web SOS only; say the gateway was tested end to end. |
| The team route shows straight lines | The route server was not reached; say "it falls back to straight lines and uses the saved route offline". |
| Running late | Skip the 3D step; never skip the SOS and the dispatch. |

## Questions: which backup slide to show

Backup deck slide numbers.

| If they ask about | Show | Say |
| --- | --- | --- |
| How a level is decided | 4, Flood Risk Levels | Rules you can read; every answer names its data and the rules that fired. |
| How the SOS works with no signal | 5, SOS and Connectivity | App, queued on the phone, SMS code, LoRa mesh: one request, counted once. |
| The LoRa network | 6, LoRa Mesh Unit | One ward is one unit: home radios, rooftop relays, a gateway. Only the gateway needs the internet. |
| What it costs | 7, LoRa Unit Costs | About ₹2,500 a home radio, ₹5,500 a relay, ₹10,600 a gateway; an example ward about ₹94,000 in parts. |
| Dispatch and the team link | 8, Rescue Dispatch | Grouped within 600 m, up to 12 people a trip; the team link works offline. |
| Architecture in detail | 9, Vellam Architecture | Same as slide 4 of the main deck. |
| Why these technologies | 10, Tech Stack | Each choice has its reason and when to revisit it. |
| Is it accurate? | 11, Accuracy | 193 mm against 196 mm at Meenambakkam on the worst day of 2023. The levels are not yet proven predictions: they flag 63 of 65 places, so there is no false-alarm measure yet. The plan to prove them is on the slide. |
| Is it ready to launch? | 12, Current Status | What runs today, and what blocks a launch: accounts, an SMS number, a field pilot. |
| What next | 13, Roadmap | One ward pilot first, then the city. |

**Honest limits, if pressed:** the LoRa path is tested with a simulated radio, not yet on
physical radios. The ward console uses one shared key today; per-person accounts come before
real use. The street route uses the public OpenStreetMap router; a launch runs its own.
