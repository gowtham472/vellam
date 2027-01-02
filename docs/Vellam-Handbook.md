# Vellam · Flood warnings and offline SOS

Engineering handbook and field trial guide · 2 January 2027 · 432069e


## 01 · The system in one incident

**Reader's guide · 2 January 2027**  
This handbook describes Vellam at repository revision 432069e. The main example uses invented ticket labels A and B. The prototype is a supervised exercise. It cannot summon rescue. All descriptions of future field operation are proposals unless there is explicit test evidence.

### What the resident needs to know

Suppose rain has cut mobile data and the street has lost power. The first question is whether any powered local device can hear the phone. A cached forecast can still appear when the answer is no. A visible page alone tells us nothing about the path to the ward.

A resident in range joins the relay's Wi-Fi and opens its numeric address. The browser asks the relay to store one fictional incident. The relay can do that while the ward is unreachable. The phone can now show **Queued**. If the ward desk later saves the incident, a matching receipt travels back. The phone asks again and can show **Saved**. A person at the desk must act before it can show **Seen**.

That sequence is the central design decision. It gives a resident useful evidence at each step and makes an outage visible. Changing the colour of a button immediately after tapping Send would tell the resident nothing about delivery.

### Four different products inside one project

| Capability | What makes it work | What a blackout changes |
|---|---|---|
| Street assessment | Forecast inputs, terrain, mapped context and versioned rules | New outside observations and server calculations may stop. A saved answer retains its original time. |
| Connected response | API, incident store, ward tools, team updates and optional notification services | Internet-dependent routes fail separately. SMS still needs a working mobile service and a receiving endpoint. |
| Local SOS drill | Phone, powered relay, two radios, ward receiver, USB bridge and local desk | Can be designed to work with every external service disconnected. Requires local power, coverage and prior setup. |
| Wiring designer | Self-contained browser model of both assemblies | Can rehearse faults offline. Running it never sends a case to a physical receiver. |

### Reading the evidence

**Implemented** means a code path exists. **Software-tested** means a defined exercise passed, sometimes with simulated devices. **Measured in the field** would require real equipment, conditions and records. There is no demonstrated ward-wide radio range, household count, battery runtime or emergency service agreement in this release.

## 02 · The two assemblies

**Read left to right for a request and right to left for a receipt.** Wi-Fi or Bluetooth Low Energy (BLE) carries a short local exchange. LoRa crosses the gap between sites. USB carries the last exchange between the ward receiver and the ward computer.

![Two ESP32 and E220 assemblies with coloured jumpers, power bank, resident phone and ward computer](assets/offline-wiring-overview.png)

### Where each connection ends

1. **Inside the home.** The phone uses ordinary Wi-Fi or the installed Android BLE client. It has no LoRa module. An access poster opens a local address only after the phone has joined the correct hotspot.
2. **At the relay.** The ESP32 serves the local request, checks the ticket against its preloaded roster and keeps the latest state in non-volatile flash. The E220 carries bytes supplied by the ESP32. The radio cannot decide that a case was saved.
3. **Across the neighbourhood.** For the bench, the pair of E220s is the entire LoRa network. There is no internet node between them. The two radios take turns transmitting. An extra forwarder would add another power supply, delay and failure point.
4. **At the ward.** The second ESP32 passes the radio frame over USB. The local program and database are the authority for accepted cases. The laptop supplies power to this receiver. Turning the laptop off can remove both reception and storage at once.

Open the [interactive designer](https://gowtham472.github.io/vellam/wiring.html) to inspect individual leads. The drawing enlarges details. Compare the actual labels and connector orientation before assembly.

## 03 · Prototype and proposed field installation

| Decision | Supervised bench today | Candidate field installation |
|---|---|---|
| Who can connect | Two fictional tickets demonstrate separate cases. A ticket is bound to one drill incident. | Provision and revoke credentials safely. Support multiple incidents per household without merging unrelated requests. |
| Local access | One ESP32 hotspot or one BLE service. An operator switches the whole relay. | Residents select either service from home. Compare continuous dual access with an independent local access point. |
| Coverage | One relay and one receiver in a controlled trial | Several surveyed sites with a defined ownership and maintenance plan. No promised radius. |
| Radio path | Direct transparent UART radio pair | Coordinate multiple senders and return routes. Evaluate repeaters only after finding measured gaps. |
| Power | Precharged bank and laptop battery | Size protected backup for the full load at every site and test recovery while occupied. |
| Ward | One local operator desk and USB bridge | Staff shifts, backup desk, protected records, delivery monitoring, escalation and verified handovers. |
| Data | Fixed registration, sequence and state | Define minimum necessary location, changing need, consent, expiry and reconciliation. |
| Recovery | Preserve flash and database for a single drill | Reconcile independent stores after outages with an auditable conflict policy. No automatic cloud merge in this prototype. |

### What can be shared

Several homes could reach one neighbourhood access point. That does not mean all homes are reachable from a particular installation. The difficult direction may be the phone transmitting back through a wall. A successful downlink outside the building is poor evidence of an indoor return path.

Keep the local and long-distance design questions separate. More LoRa coverage cannot repair a weak phone connection. Better home Wi-Fi cannot rescue a stopped ward process. Test both directions of each link before adding another radio.

### What the prototype buys us

One complete path exposes the most consequential failures cheaply. It lets the team observe a pending case, lose a reply, retry without opening a second case, confirm an operator action and check the phone echo. Buying additional relays before this works would multiply the places where the same fault could occur.

## 04 · Access without touching the relay

**Design requirement for field use.** A person indoors should never have to reach an outdoor relay or know which neighbour controls its power. No resident should be asked to cross floodwater to change a mode. The current supervised exercise does not satisfy this requirement.

### Why the button exists

The running relay reads a stored mode and creates one adapter. Holding BOOT for at least two seconds and releasing it changes the saved mode and restarts the controller. Everyone using the old connection is disconnected. The saved queue survives. On suitable boards a steady GPIO2 light identifies Wi-Fi and a blinking light identifies BLE. Neither light means the ward saw a case.

The ESP32 can offer both services in principle. They share the same 2.4 GHz radio and take turns. Espressif's [coexistence table](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/coexist.html) lists potential instability while clients join or use an ESP32 hotspot alongside BLE. A working advertisement on an empty bench does not answer the question of loaded operation.

### Two trials to run before choosing hardware

**Trial A · Same board.** Keep the local page and BLE service available together. Feed both through one durable ticket handler. Bound how long a slow HTTP client can occupy the loop. Check BLE reads during Wi-Fi association, flash commits and LoRa polling. Measure memory, resets, lost replies and energy. No new component is assumed for this experiment.

**Trial B · Separate access point.** A backed-up access point supplies the local network. The relay joins it as a Wi-Fi client and serves BLE directly. Residents on that network must be able to reach the relay. Confirm client isolation settings, a stable local address and a replacement poster. This adds equipment, configuration, power demand and maintenance. The ₹4,000 bench estimate does not cover it.

### Switching from the resident's point of view

Concurrent services solve availability at the relay. Automatic selection on a phone is a separate client feature. A proposed app would first check the same incident on reconnect, preserve an uncertain send and reject a reply meant for another request. A browser cannot be assumed to launch the native BLE client. Today the resident must use the Android screen with the correct permissions. A relay power failure or sufficient distance can defeat both methods.

## 05 · Follow one case through a lost reply

Consider ticket A. The ward operator has a local desk. The first return packet is lost. The following is a worked trace, with no assumed travel time.

| Event | Phone knows | Relay keeps | Ward keeps |
|---|---|---|---|
| Before sending | No active case | Registered and idle | No incident row |
| Local send committed | Queued once the reply arrives | Pending incident A | No evidence yet |
| First poll reaches desk | Queued | Pending A | One committed row |
| Receipt lost | Queued | Pending A | Same row |
| Retry with same identity | Queued | Checks reply before saving | Looks up A and returns current status |
| Phone queries again | Saved | Verified saved state | Saved |
| Officer marks seen | Previous state until a fresh query | Previous state until next poll | Seen |
| Next poll and query | Seen | Verified seen state | Seen |
| Phone echoes display | Seen | Latest echoed status | Records display evidence after radio delivery |

### Why these words matter

A **local timeout** can happen after a successful write. It is unsafe to infer failure and create a second incident. **Saved** is a machine result. **Seen** requires a person at the ward. **Team confirmed** records an additional operator action. **Ended** closes the exercise. None of these establishes arrival at a household.

If the phone leaves after the desk commits, the desk can be ahead of the phone. On returning, use the same ticket. A user who sees an old cached receipt should be told what it proves and when it was checked. A missing echo can mean a failed return, an absent phone, a closed app or a lost echo packet.

### Why two tickets are useful

Repeat the trace with B while A is waiting. An update to A must never change B. Try A over Wi-Fi and then check it over BLE after the operator switches modes. The ticket and stored incident remain the same. The test distinguishes shared storage from two independent demonstrations with similar looking screens.

## 06 · The bytes behind Send and Check

### Local exchange

| Field | Width | Purpose |
|---|---|---|
| Action | 1 ASCII character | S sends, Q queries, digits 1 through 4 confirm display of a particular ward state. |
| Ticket | 12 characters | Identifies the fictional registration. Keep it private and out of URLs and public logs. |
| Correlation | 6 hexadecimal characters | Binds the short reply to the current exchange. It does not authenticate a relay. |
| Reply | 11 characters total | Six correlation characters, four house-label characters and a state digit. The response omits the ticket. |

A 19-byte request fits the small BLE write used by the exercise. The Wi-Fi page sends the same logical body to the local case handler. The two transports differ in discovery and framing, while the rules for changing a case stay in one place. A query for an idle ticket cannot create a case.

### Radio and serial exchange

| Binary field | Bytes | Meaning |
|---|---|---|
| Version and kind | 1 + 1 | Version 1. Kind 0 polls, 1–4 carry ward status and 129–132 echo phone display. |
| Registered ID | 4 | Identifies the stored registration without broadcasting the printed ticket. |
| Sequence | 4 | Fixed to 1 in the one-incident drill. |
| Authentication tag | 16 | Truncated HMAC-SHA-256 over the ten header bytes using the registered key. |

The 26-byte binary frame becomes an exclamation mark, 52 hex digits and a line feed on the E220 serial path. Hex expands the payload to 54 bytes but simplifies recovery after fragmented reads. Radio settings and overhead determine airtime. UART speed alone cannot predict range, legal send frequency or latency.

The ward ESP32 uses RX and TX lines on USB. The bridge checks that a reply belongs to a pending exchange. The relay verifies the receipt against its stored incident before changing state. Authentication does not hide the ID or traffic pattern. Local HTTP and the unpaired BLE drill do not give a phone strong proof of the relay's identity.

**Implementation references** · [Frame format](https://github.com/gowtham472/vellam/blob/432069e/gateway/drill/wire.py) · [Adapters](https://github.com/gowtham472/vellam/blob/432069e/gateway/drill/e220/access.py) · [Shared state](https://github.com/gowtham472/vellam/blob/432069e/gateway/drill/e220/shared.py)

## 07 · Queue, timing and capacity

### Three state numbers that look alike

The relay's status digit ranges from 0 for idle and 1 for queued to 2 through 5 for the four ward states. The ward's own state number runs from 1 to 4. A displayed saved receipt therefore has client status 2 and echo action 1. These offsets prevent an idle or merely queued phone from claiming a ward acknowledgement.

The flash record combines the relay state and the echoed ward state in one integer. A higher verified status can advance it. A stale receipt cannot move it backward. On restart the relay reads the roster binding and stored values before serving users. The design assumes the roster, keys and desk database still describe the same exercise.

### What happens when everyone presses Send

The scheduler cycles through active polls and pending phone echoes. It keeps polling an active case until closure. The phone echo has no acknowledgement of its own, so its send budget is bounded to three attempts per update or reboot. Jitter varies the wait between relay transmissions. This reduces lockstep retries but cannot eliminate collisions among independently powered sites.

**Worked lower bound.** Suppose ten tickets each need a poll and the reviewed interval is five seconds. Even with no echo traffic, interference, jitter or lost frames, ten transmission opportunities occupy roughly 50 seconds of a repeating cycle. If every ticket also has one echo ready, twenty opportunities take roughly 100 seconds. These are scheduling illustrations, not predictions of an individual's wait. A site-specific interval may need to be much longer.

### What to measure

Record phone submission, flash commit, first ward receipt, database commit, first correct phone display, operator action and returned echo separately. Measure the fraction still pending at each deadline alongside median and slow-tail delay. Never drop undelivered attempts from the denominator. A fast median can coexist with severe exclusion of one building.

The roster code allows up to 50 registrations. This is a software bound. It establishes neither concurrent client capacity nor an acceptable waiting time. A multi-site pilot also needs channel coordination, fairness under retries, priority policy, deduplication across sites and a defined owner for unresolved cases.

## 08 · Failure isolation at the desk

| Symptom | First evidence to inspect | Response and acceptance check |
|---|---|---|
| Wi-Fi name absent | Relay power, selected mode, distance and antenna position | Check from a known indoor point. A blinking mode light can explain a missing hotspot. |
| Joined but page fails | Local network address and whether the phone abandoned Wi-Fi for mobile data | Stay connected to the offline network. Open the numeric address explicitly. |
| BLE name absent | Mode, app permissions, foreground state and another connected central | Use one compatible test phone at a time. Record discovery separately from status reads. |
| Reply for an old request | House label and correlation | Ignore it. Verify that the current screen does not advance. |
| Queued indefinitely | Radio lock, AUX readiness, supply, antenna, stored profile and desk process | Keep the same ticket. Never bypass the lock to clear the queue. |
| USB connected but no line | Data-capable cable, correct serial port and competing monitor | Confirm the ward role and release the serial port before opening the bridge. |
| Ward row exists, phone pending | Lost return, delayed polling, phone departure or changed interface | Query again with the original ticket. Count rows before and after. |
| Officer marked seen, desk lacks echo | Phone query, foreground display and next echo transmission | Record return delivery as unconfirmed. Never infer that the household ignored help. |
| Reboot loses state | Roster binding, flash continuity, power interruption and desk database | Stop the trial if the correct incident cannot be reconstructed. Preserve anonymous evidence. |
| No calls from a whole area | Power, access point health and coverage, as well as demand | Dispatch a welfare verification through the responsible local process. Silence is ambiguous. |

### What a fault test cannot prove

A disabled link in the browser model demonstrates expected state transitions. A serial test exercises framing. Only a real, controlled end-to-end trial can measure discovery, wall attenuation, power brownouts and interference together. Keep these evidence levels separate in every demonstration.

## 09 · What to order and what to borrow

### Buy together

The [complete Excel quote](https://github.com/gowtham472/vellam/blob/432069e/docs/field/Vellam-SOS.xlsx) covers two fictional tickets, one relay, a direct LoRa network and one USB ward receiver. **Purchase** lists orders. **Field kit** counts fitted controls, leads, software and borrowed supplies. Phones and laptops are excluded. The [supplier CSV](https://github.com/gowtham472/vellam/blob/432069e/docs/field/relay-uart-quote.csv) covers only the hardware below.

| Product | Specification | Qty | Unit ₹ | Line ₹ |
|---|---|---:|---:|---:|
| [ESP32-WROOM-32 DevKit V1](https://makerbazar.in/products/esp32-wroom-wifi-ble-bluetooth-iot-node-mcu-board) | 30 pin CP2102 Micro-USB with fitted 2.54 mm male pins and onboard antenna | 2 | 419 | 838 |
| [EBYTE E220-900T22D](https://www.alselectro.in/product-page/ebyte-e220-900t22d-lora-wireless-uart-module-868mhz) | UART LoRa DIP LLCC68 SMA-K 22 dBm maximum | 2 | 775 | 1550 |
| [865–868 MHz antenna](https://makerbazar.in/products/865-868-mhz-1dbi-gain-rubber-duck-antenna) | 1 dBi rubber duck 50 ohm right angle standard SMA male centre pin | 2 | 49 | 98 |
| [Portronics Konnect PVC POR-654/2061](https://makerbazar.in/products/portronics-micro-usb-data-cable) | USB-A to Micro-B data and power 1 m | 2 | 79 | 158 |
| [Female to female Dupont jumpers TIFCB1401](https://robocraze.com/products/f2f-jumper-wires-20cm-40pcs) | 20 cm 40 wires 2.54 mm socket both ends | 1 | 52 | 52 |
| [Portronics Luxcell B](https://www.portronics.com/products/luxcell-b?variant=44539737964768) | 10000 mAh USB-A output and Type-C input with included cable | 1 | 999 | 999 |
| [Portronics Adapto 12](https://www.portronics.com/products/adapto-12) | 12 W 2.4 A USB-A wall adapter | 1 | 199 | 199 |
| **Total excluding delivery** | | | | **3,894** |

Listed retail prices are indicative. Confirm GST, exact variant, inventory and pickup before payment. [MakerBazar warns of dispatch delays](https://makerbazar.in/policies/shipping-policy). For a 48–72 hour deadline, get physical stock in hand today. [Saravana Electronics](https://www.alselectro.in/terms-and-conditions) lists 9443303461 in Coimbatore. Ask for photos of both sides of both modules, frequency range, SMA sockets, male header pitch and an ETA for the exact shipment. Confirm applicable Indian WPC equipment approval and use conditions for the complete radio and antenna assembly. Stop if the required configuration cannot be verified.

The bank lists a charging lead. If it lacks a USB-A to USB-C lead for this charger, add [Konnect Y](https://www.portronics.com/products/konnect-y-usb-to-type-c) at ₹199, bringing the order to ₹4,093. No runtime guarantee. The bank should be charged before testing, with its USB-A output feeding the relay from the start.


**Printing and sundries.** Allow ₹10 for the local page QR poster, ₹10 per private card for two cards and ₹10 for the ward log with two cut-out labels. These are planning allowances. ₹3,894 hardware plus ₹40 printing leaves **₹66** of ₹4,000 for delivery and extras. Confirm the included USB-A to USB-C charging cable, fitted headers, lab tools, tape, scissors and pen. If a separate ₹199 charge cable is required the total reaches ₹4,133 before delivery. Reuse a compatible lab lead or revise the quote before ordering.



### Where did the older equipment go?

The [two-router exercise](https://github.com/gowtham472/vellam/blob/432069e/docs/field/home-routers.md) measured household Wi-Fi coverage. The [earlier radio desk](https://github.com/gowtham472/vellam/blob/432069e/gateway/drill/lora/README.md) used a Raspberry Pi. The current two-board drill tests one end-to-end radio path. It does not demonstrate coverage across a whole ward.

| Earlier item | Current drill |
|---|---|
| Two routers, two router UPS units and Ethernet cable | The first ESP32 creates a local Wi-Fi hotspot and runs from the power bank. |
| Volunteer phone forwarding | A nearby Android phone talks directly to the same ESP32 by BLE. Switching requires the relay operator to hold BOOT for two seconds and release. |
| Raspberry Pi, microSD, power supply, screen, keyboard, mouse and backup | The ward laptop provides those functions. Its battery also powers the second ESP32 over USB. Check battery life before the drill. |
| Experimental LoRa assemblies | Each end has an ESP32, E220, antenna and seven jumpers. The E220 pair forms one direct radio link. |
| Printed cards | One public local-page QR and two private cards with manually entered codes. The older router QR addresses do not apply. |
| Tools | Borrow the multimeter. Specify fitted headers to avoid soldering. |

The earlier ₹5,836 combined estimate included ₹500 for shipping and contingency. The new ₹3,934 estimate includes printing and excludes delivery. Retaining the full ₹500 allowance would bring this version to ₹4,434.

## 10 · Wiring both ends

### Proposed wiring for both ends

Check the actual pin markings against the [Ebyte manual](https://robu-prod-media.s3.ap-south-1.amazonaws.com/uploads/2024/07/E220-900T22D_UserManual_EN_v1.2.pdf#page=6) and the [30-pin ESP32 reference](https://www.schematik.io/blog/esp32-pinout). Wire unpowered. Use 3.3 V logic only.

| E220 pin | Classic ESP32-WROOM-32 |
|---|---|
| 1 M0 | GPIO25 |
| 2 M1 | GPIO26 |
| 3 RXD | GPIO17 UART2 TX |
| 4 TXD | GPIO16 UART2 RX |
| 5 AUX | GPIO27 input for busy or ready |
| 6 VCC | Board's confirmed USB-fed 5 V rail, often marked VIN. Verify that it supplies the radio under load. |
| 7 GND | GND |

If the board exposes an input-only VIN, get a different confirmed board or a regulated supply with common ground. Never drive a GPIO from 5 V. Do not feed a second supply into a USB-powered board. Fit each SMA antenna before applying power. Do not let PC logs go to UART2.

The [E220 manual](https://robu-prod-media.s3.ap-south-1.amazonaws.com/uploads/2024/07/E220-900T22D_UserManual_EN_v1.2.pdf#page=15) lists a factory channel at 873.125 MHz. **Do not transmit on the factory settings.** Check the [DoT short-range rules](https://www.dot.gov.in/static/uploads/2025/07/84f33f09e137fa81930f44bcd5f2d238.pdf#page=136) and vendor documentation. In configuration mode, M1 and M0 both high, use 9600 8N1. Read both modules and match approved channel, power, bandwidth, air rate, network, address and transparent mode. Verify stored settings after restart before enabling transmissions. Normal mode uses both mode pins low. Wait for AUX ready. A ready signal is local and does not establish delivery. [Arduino E220 library](https://github.com/xreef/EByte_LoRa_E220_Series_Library) is a possible starting point.

### Seven leads per pair

Use the same pin map at both sites. With USB down and the ESP32 component side visible, D25, D26 and D27 are on the left. TX2 and RX2 are on the right. Looking at the E220 label with the antenna socket to the right, M0 is at the top. Looking at the solder side reverses the view. These positions describe the reference variants only.

Start unpowered. Check each signal at both endpoints, ensure a common ground and verify the power supply before attaching the module. Cross TX to RX. The USB serial console and UART2 serve different links. The USB monitor can occupy the same port the bridge needs. AUX means the module is ready to accept local work. It cannot certify reception.

**Reading a wrong connection.** Both UART inputs tied together can leave the radio silent. A swapped mode pin can select the wrong radio behaviour. A missing ground can produce intermittent failures that resemble weak coverage. Do not use the simulator as a continuity tester.

## 11 · Provision the drill

### Prepare once before going offline

1. Follow the [board and wiring guide](https://github.com/gowtham472/vellam/blob/432069e/docs/field/relay-uart.md). Use two dedicated 30-pin ESP32-WROOM boards with matching E220-900T22D modules. Fit antennas before power. Use the standard [ESP32_GENERIC MicroPython firmware](https://micropython.org/download/ESP32_GENERIC/) on both. Check the board identity before flashing. The loader replaces main.py and its drill modules. Keep the ward board separate from the relay that holds the roster.
2. In PowerShell at the repository root run the following. Use a private machine and leave VELLAM_DRILL_DIR unset for the default ignored folder. Do not publish this folder. The init command refuses to replace an existing exercise.

~~~powershell
python -m pip install mpremote pyserial==3.5
python -m serial.tools.list_ports -v
python gateway/drill/e220/setup_drill.py init 2
~~~

3. Keep `gateway/drill/local/e220/cards.csv` private. Issue each volunteer just their own row. One ticket corresponds to one fictional incident with a unique registered ID and sequence 1. Start with two different tickets. A repeated send, including after closure, checks the same incident. Never reuse a registration for a different drill. Preserve the database and board flash together. A new roster requires a fresh dedicated relay or intentional reprovisioning after archiving the previous drill.
4. Replace COM8 and COM9 below with verified CP2102 ports. Provisioning uses mpremote and downloads the HMAC library. A first installation leaves the E220s locked. The relay can still queue requests and switch interfaces. Reinstall with the same roster after radio review.

~~~powershell
python gateway/drill/e220/setup_drill.py relay COM8
python gateway/drill/e220/setup_drill.py ward COM9
~~~

5. Install the Android debug APK from `android/app/build/outputs/apk/debug/app-debug.apk` on a test phone before disconnecting. Build it with `android/gradlew.bat -p android assembleDebug`. Wi-Fi also works through a browser without the APK. The BLE fallback requires the Android app and a nearby relay. There is no iOS client.

## 12 · Radio gate and ward startup

### Radio gate

Both boards start with M0 and M1 high. The firmware reads registers 00–05 at 9600 8N1. It never programs radio settings. Read the [manufacturer manual, sections 6–7](https://robu-prod-media.s3.ap-south-1.amazonaws.com/uploads/2024/07/E220-900T22D_UserManual_EN_v1.2.pdf#page=13) and the [project radio precautions](https://github.com/gowtham472/vellam/blob/432069e/docs/field/relay-uart.md). **Do not transmit on factory settings.** Have the lab confirm equipment approval, antenna, frequency, bandwidth, power, duty limits, minimum send interval and identical stored configuration at both ends. Verify the USB-fed supply and AUX. Never treat the software check as permission to transmit.

Only after that review, record the six approved register bytes as 12 lower-case hex characters in `radio.json` under `registers` (omit the C1 00 06 header). Set `interval_ms` to the reviewed minimum in milliseconds, at least 5000 and at most 3600000, and `reviewed` to true. Reload both roles. A mismatched readback, unready AUX, factory channel, unsupported UART mode, appended RSSI, fixed addressing or 32-byte subpackets blocks the link. The firmware restricts channels to 15 or 16 and requires a matching reviewed profile. Verify any additional module settings separately. If locked, the monitor shows the register response at startup. Close the monitor before running the bridge.

### Run the physical check

Unplug internet, disable mobile data and start two laptop terminals from the repository root. Use the actual ward USB port.

~~~powershell
python gateway/drill/e220/setup_drill.py desk
~~~

~~~powershell
python gateway/drill/lora/bridge.py COM9
~~~

Open **http://127.0.0.1:8790/** on the laptop. The bridge only forwards authenticated protocol frames to the desk on loopback UDP 8791. No remote desk exposure is needed.


**Operational boundary.** A matching register read verifies a configuration condition. It does not establish equipment approval or an entitlement to transmit. Use the lock and simulated tests until a qualified local review covers the complete assembly.

## 13 · Run the two-ticket test

1. **Wi-Fi.** The relay starts in Wi-Fi mode. Join VELLAM-DRILL with the card password, stay connected without internet and open **http://192.168.4.1/**. Enter ticket A, check it, then send once. Keep the page visible. Queued means the relay saved it. Saved at ward means the ward committed it. Mark it seen at the desk and wait for **Operator acknowledged** on the phone. Verify the desk's echoed state also advances. The phone sends the echo on the next poll. It does not prove a human read the message.
2. **Change mode.** With the board already running, hold BOOT for at least two seconds and release. The relay reboots into the other mode. Wait for startup. GPIO2 is steady in Wi-Fi and blinking in BLE on boards with a suitable LED. The mode persists. Do not hold BOOT during power-up. Switching is manual and disconnects the old interface.
3. **Bluetooth.** Turn off phone Wi-Fi, enable Bluetooth and open SOS → Offline relay drill. Allow Nearby devices, or location on older Android versions, and tap Check again. Check ticket A over BLE. It must return the same house and state. Disconnect and send ticket B via Bluetooth. Keep the screen open. Mark B seen on the laptop and verify the acknowledgement over BLE, then switch to Wi-Fi and check B. Test one nearby relay and one BLE client at a time.
4. **Failure checks.** With a fresh ticket, stop the bridge, send and reboot the relay. It must remain queued. Restart the bridge with `--drop-first`. The next retry must recover the saved reply without a second case. Test team confirmation and end of drill separately. Verify no cross-ticket changes. Stop if a wrong case or false receipt appears.


### Test without radios

Use Node 24 and Python 3.12 from the project root. Stop any other drill desk first.

~~~powershell
python gateway/drill/e220/check_relay.py
node gateway/drill/e220/check_page.mjs
~~~

The first exercise uses the firmware handlers, fragmented UART bytes, USB bridge logic, actual UDP, Node, SQLite and operator HTTP actions. Flash, GATT and the radio path are simulated. The second runs the page script with simulated controls and responses. Neither measures real reception, latency or power.

## 14 · Rehearse in the browser

### Virtual wiring and return path

Open [wiring.html](https://github.com/gowtham472/vellam/blob/432069e/docs/field/wiring.html) directly in a browser, downloading the file first if viewing source on GitHub. The file contains all artwork, logic and styles. No server, internet, firmware, real tickets or device access is needed.

Use **Full screen** on the diagram and press **Esc** or **Exit full screen** to return. Choose the scenario first so that the whole diagram can stay visible during playback. Keep the Excel file next to the HTML file for the offline **Parts list** link.

1. Select **Relay** or **Ward**. View the ESP32 component side with USB down. The E220 label faces up with SMA right and M0 at the top. Pin labels on the radio are overlays. Header positions mirror when viewed from the other side. Check your own board revision and supply before assembly.
2. Drag boards or pan the background. Select a coloured jumper or radio pin, then an ESP32 pin or a destination in **Wiring**. Only endpoints connect. Try a swapped UART connection, correct it with **Undo** or **Restore this pair**, then return to **Both units**. Save and open layouts as local JSON.
3. Select **Simulation**, choose Wi-Fi or BLE, and press **Run SOS** or **Step**. A moving dot repeats the current hop. In **Wait for operator**, wait for Saved and choose **Mark seen**. After the phone displays Seen, follow its display echo back to the ward. The desk sends no receipt for that echo. Use **Confirm team** and **Close drill** to inspect later updates.
4. Test a lost reply, a duplicate, a mismatched receipt, a reboot or a switch from Wi-Fi to BLE. In a LoRa outage, restore **LoRa link available** and resume. Compare H001 and H002 using the ticket selector. **Event log** exports a chronological JSON trace. Changing scenario, replaying or clearing resets both fictional cases.
5. Choose **Tests → Run all checks** to exercise isolated copies of the current pin map. From the repository root, `node docs/field/check-wiring.mjs` also tests every destination on both boards. The [firmware integration checks](https://github.com/gowtham472/vellam/blob/432069e/gateway/drill/e220/README.md#test-without-radios) are separate.

**Model limits.** The page models flash, radio frames, matching receipts, USB and SQLite in memory. It assumes reviewed radios for normal delivery. Physical radios start locked. Only the selected ticket advances. Playback pauses on failures, condenses repeated echoes and stops at an operator update. The 5.2 s transmit spacing is illustrative. The model cannot verify actual signatures, concurrency, radio coverage, timing, current, supply suitability or whether a person read the screen. The vector drawings follow the references below and enlarge details for interaction. Compare actual markings, header side and dimensions before wiring.

### Read the result

Watch the phone, flash and desk values independently. A moving dot repeats a highlighted step. Its speed is chosen for teaching. Compare the event before and after a fault and identify the first record that changed. Download a JSON trace and retain it with the layout used for the demonstration.

Use the [blank field sheets](https://github.com/gowtham472/vellam/blob/432069e/docs/field/Vellam-Print-Kit.pdf) for timing on paper. The first QR encodes the public local address. It does not join Wi-Fi or contain a household ticket. The second page provides private cards. Separate them before entering credentials. The third contains a log and labels.

## 15 · Experiments that answer different questions

| Exercise | What it tests | What it does not establish |
|---|---|---|
| Two household routers and one laptop | Can a second local Wi-Fi access point help someone reach the same desk? | No long-distance radio receipt. |
| Earlier button and radio desk | Can a dedicated transmitter carry a compact registered request? | No direct phone access to the current relay. |
| Shared ESP32 and E220 pair | Can two alternative local interfaces refer to one case and receive a ward reply? | No concurrent service, coverage guarantee or automatic dispatch. |
| Connected mesh gateway | Can an external radio network hand information to the connected API when reachable? | The API bridge cannot substitute for the local SQLite desk in a complete blackout. |

### How it works

~~~text
Phone A  ↔  VELLAM-A  ↔  router A  ↔  Ethernet  ↔  laptop at 192.168.10.2
                                                  one local SOS database
Phone B  ↔  VELLAM-B  ↔  router B  ↔  Wi-Fi     ↔  same laptop at 192.168.20.2
~~~

The laptop sits next to A and must receive a reliable signal from B. The two routers do not need to see each other. Each issues addresses to its own phones. The laptop serves the same case records on both networks. A resident with a ticket can check it through either working connection. No traffic needs to pass between the two networks. There is no automatic handover.


**Address caution.** The router experiment uses separate addresses. Only the E220 drill uses the local page and cards described in the preceding chapters.

## 16 · The separate connected mesh path

### LoRa mesh

This section describes the separate API-connected Meshtastic experiment. The [offline SOS design](https://github.com/gowtham472/vellam/blob/432069e/docs/architecture.md#offline-sos-design) uses a shared relay and an offline ward receiver.

For places where no phone network works at all. Full detail, hardware and install steps
are in [gateway/README.md](https://github.com/gowtham472/vellam/blob/432069e/gateway/README.md). The demo is in [demo-lora.md](https://github.com/gowtham472/vellam/blob/432069e/docs/demo-lora.md).

| Part | Where | What it does |
| --- | --- | --- |
| Sender | Meshtastic radio paired to a phone (the Vellam app's **Send over LoRa mesh** hands the code to the Meshtastic app), or a handheld with a keyboard | Sends the `VL1` code as a text message |
| Mesh | Plain Meshtastic nodes on rooftops | Relay node to node, kilometres per hop |
| Gateway | `gateway/`, Python, on a Raspberry Pi or PC attached to a node by USB or Wi-Fi | Writes every heard request to a SQLite outbox first, posts to `POST /mesh/relay` with backoff, sends the acknowledgement as a direct message, reconnects the radio, reports every minute |
| API | `engine/src/features/mesh.ts` | Parses and triages with the same rules as every channel (`channel: LORA`), keeps the radio path (node, RSSI, SNR, hops, gateway), returns status changes on each heartbeat |
| Ward console | `web/src/components/RescueQueue.tsx` | Queue shows LoRa requests with signal and hops. Gateway list shows online, radio connected, nodes heard, requests waiting |

The status path back is what makes this more than a beacon: a dispatcher's "team on the
way" note reaches a person who has no signal, over the same radios.

Why Meshtastic and not custom LoRa firmware: it is open source, runs on cheap off-the-shelf
boards, already handles mesh routing, retries, encryption and the Indian band plan, and has
phone apps residents and volunteers can use today. Building our own radio stack would cost
months and gain nothing for this use.

Security: codes on the public default channel can be read by anyone with a radio. Each
ward should use its own channel key. Gateways share one API key today. Per-gateway keys
come with per-person accounts.


### Expected failure handling

| Failure | What happens |
| --- | --- |
| Gateway loses internet | Requests stay in the SQLite outbox (WAL, `synchronous=FULL`) and are sent with exponential backoff, 5 s up to 5 min, when it returns |
| Gateway loses power or crashes | On restart the gateway reopens committed records on intact storage. It cannot receive while unpowered. |
| Wrong or missing gateway key | Requests are **kept** and retried, and the log says to fix the key |
| The same request heard twice, or by two gateways | Counted once: the API dedupes by the request id the phone made |
| Sender never got the acknowledgement and repeats | Heard again more than 30 s after delivery, it is sent again and acknowledged again |
| Radio unplugged or USB reset | Watchdog reconnects every 15 s |
| A status update fails to transmit | Offered again on the next heartbeat. Revision numbers stop repeats of the rest |
| Chat on the channel | Ignored. Only `VL1` codes are relayed. A broken code gets a reply saying so. |

## 17 · What must be ready before the outage

A residential demonstration needs a written answer to a simple question for every dependency. If the internet disappears before the first tap, where will the required bytes come from?

| Dependency | Provisioned in advance | Created during the incident | Failure behaviour |
|---|---|---|---|
| Wi-Fi drill | MicroPython, access code, local HTML, SSID, password, private cards | Local association and a short HTTP request | Joining a different network gives no path to the relay. |
| BLE drill | Compatible Android build and permissions rehearsal | Discovery, connection, service lookup, write and read | The installed app must remain usable without an app-store download. |
| Relay | Firmware role, private registration, matched keys, approved radio profile, charged supply | Flash commits, polls, verified status and display echoes | Can queue while radio transmission is locked. Cannot survive loss of uncommitted writes. |
| Ward | Drivers, USB lead, bridge dependencies, local Node desk and matching roster | One database record per exercise ticket, operator actions and return receipts | A powered receiver without a working desk cannot claim a save. |
| Connected app | Previously opened pages, selected translations and any retained answers | Cached display and pending work where supported | Network-only actions remain pending or fail. External map tiles are a separate dependency. |
| People | Named operators, access instructions, an escalation process and a handover plan | Verification, response decisions and reconciliation | A functioning radio cannot staff the response desk. |

### Blackout rehearsal order

Prepare dependencies while connected. Restart both roles and verify the stored configuration. Disable the internet and mobile data before opening a new resident session. Start with no cached drill screen. Keep a second observer at the desk. Give each participant their own card. Record the operator's action separately from the phone display and the returned echo.

Repeat after a relay power cycle, then with the bridge stopped. Intentionally lose a receipt and verify one row per ticket. Stop on a false success, wrong-house state, private data exposure or an unreviewed radio configuration. Record the failed attempt before repairing it. A software-only presentation should use the designer and clearly label the exercise.

## 18 · Field readiness and responsibilities

### Deciding where a relay belongs

Survey candidate buildings with residents and local operators. Mark the rooms from which people must be able to request help. Check the actual phone models at normal indoor positions, with doors closed and backup power in use. Record failures by building and floor. Site elevation can help a long-distance path while worsening local coverage in the rooms below.

For each candidate site measure four independent outcomes. Can the phone join? Can it submit a valid ticket? Can the ward commit and return a matching receipt? Can the same phone retrieve an operator update and echo it? A signal indicator answers none of the last three questions.

### Power is a chain

The relay, any access point, any repeater and the entire ward desk each need an endurance target. Measure input power at idle, during discovery and during repeated transmissions. Estimate runtime from **usable watt-hours divided by average watts**, then test the real cutoff. A power bank's nominal mAh alone omits conversion losses, reserve, cable resistance and idle shutoff. Recheck after ageing and under the intended load.

Use protected installations and qualified personnel for permanent mounting, electrical work, antenna siting and compliance. A bench cable list does not specify an outdoor enclosure, lightning protection or an approved permanent installation.

### Who owns an unresolved ticket?

| Owner proposed for a pilot | Before an event | During and after the event |
|---|---|---|
| Site custodian | Verify charge, labels, power recovery and equipment condition | Log loss of service and transfer responsibility at shift changes. |
| Ward operator | Start the desk and verify an anonymous loop test | Separate saved, seen and confirmed. Carry unresolved cases into the next shift. |
| Response lead | Define who authorizes assignments and closures | Record field confirmation. Never infer completion from a radio echo. |
| Data steward | Decide what must be collected and who can see it | Control rosters, correct duplicates and apply an agreed retention process. |
| Technical operator | Record firmware, settings, trial conditions and fallback channels | Investigate gaps by segment. Reconcile recovered devices before clearing queues. |

## 19 · Data contracts across the system

**The same screen can combine data of different ages.** A terrain sample may be reused for months, a forecast may have been retained from an earlier run and a new resident observation may be minutes old. The timestamp of the page is insufficient.

| Data family | Origin and acquisition | Why it is used | What can go wrong |
|---|---|---|---|
| Place centres | Shipped place lists and city definitions under engine/src/data | Repeatable lookup and batch sampling | A named centre can miss conditions on a side street. |
| Water geometry | Preprocessed city vectors where supported. Overpass search outside mapped coverage. | Estimate proximity to mapped water | A failed lookup differs from a successful empty result. Small drains may be absent. |
| Flood history | Shipped dated street observations under a coverage boundary | Evidence of past exposure | A missing report is not a dry label. Future observations would leak into a replay. |
| Terrain | Elevation samples requested for a coordinate and retained | Absolute height and position relative to neighbours | Coarse elevation can include structures. Missing required terrain prevents the normal calculation. |
| Catchment | Downloaded terrain tiles, reduced to a local drainage calculation | Approximate upstream contribution | A clipped grid omits distant upstream land and engineered drains. |
| Forecast | Open-Meteo hourly request for the chosen cell | Build recent wetness and rolling future windows | Smoothed extremes, provider outage and outdated runs. |
| Ensemble | Separate member series when available | Show how many plausible inputs cross thresholds | Shared bias survives agreement. Unavailable members reduce evidence. |
| Marine | Live low-ground cases only | Evidence of restricted drainage near high sea levels | A missing input cannot establish absence of tidal influence. |
| Reservoir | Chennai daily bulletin or dated record | Capture a release that local rainfall may miss | HTML layout changes and stale observations. Context cache uses a six-hour limit. |
| Reports | User-entered depth and optional photo | Recent direct observation near a point | Location, timestamp, duplicate or classification errors. |
| Local tickets | Pre-issued offline roster | Return a small status to the correct drill case | Possession of a ticket grants access. Do not reuse it as a production identity. |

## 20 · What a data failure means

### A live assessment

The service first resolves the requested point and its city coverage. Independent context lookups can run concurrently. A supplied or retained value can save an external call. Tide is conditional on low terrain and live mode. This sequencing avoids paying for a marine query for every inland site. A slow upstream dependency still affects the result unless a fallback path exists.

The rain pipeline attempts a new series. If the call fails, it can use a stored forecast within the age limit only if the current local hour can be located and a complete 72-hour lookback plus 48-hour horizon remains. The validator checks the hour sequence and rejects negative or non-finite amounts. A cached file that lacks the end of the forecast is insufficient even if recently saved.

A source-specific circuit breaker allows one running service instance to stop repeatedly waiting on an unhealthy dependency. This helps a batch complete during an outage. It also means that two service instances can temporarily have different knowledge of the provider. Distinguish a successful empty lookup, an optional input omitted for an error, a deliberately skipped input and a failed required input.

### A historical replay

Fix the event date and place set. Choose the historical series for that period. Exclude flood records that were not available before the event. Apply the dated daily adjustment only where the extract and hourly data qualify. Record the original rain, adjusted totals, model, coordinates and version. Do not copy a current report or today's tide into yesterday's evidence.

A static replay card in the web bundle, a newly computed point replay and a scheduled live grid have different creation paths. A later archive revision can change a rerun. Retain inputs, boundary and software revision together to explain a change.

### An incident update

A connected SOS is a transactional record with facts, ownership and lifecycle. A radio ticket is intentionally smaller. The local radio path does not carry the full online intake, route assignment, map, photo or weather record. Merging these systems would require an explicit mapping, conflict policy and audit trail. The desk cannot infer water depth from a saved drill ticket.

## 21 · Why the core works without AI

### Start with the decision and the available evidence

The question at the heart of Vellam is what warning a person should see at a specific point, what evidence supports it and which parts are uncertain. The offline network has a different question. Can a particular request reach a desk and can that desk return evidence of what happened? Neither question requires a language model.

Consider an operator looking at a delayed case. The answer to “Was this saved?” lives in a durable record and its matching receipt. No probability can replace that write. A model could produce a convincing sentence before the USB cable is attached. It could also describe a negative outcome when the desk actually committed and the return packet was lost. Explicit state transitions constrain the interface to the evidence in hand.

### The labels needed to train a street model are missing

A list of streets that appeared in flood reports is valuable positive evidence. It says little about streets that were never observed. People with working phones and accessible roads may report more frequently than isolated residents. Labelling every unreported street dry would teach a classifier the geography of reporting. Randomly splitting neighbouring streets between training and test data would exaggerate performance because they share rainfall cells, drainage and the same storm.

The Michaung example makes the problem visible. All 17 matched flooded locations reached HIGH or SEVERE in the adjusted replay. So did all 65 locations in the sample. A rule that always warned the whole city would also catch every documented positive in that event. Without independent dry observations we cannot calculate how many warnings were wrong. An impressive detection fraction offers no evidence that a learned model would rank the next street correctly.

### The engineering benefit of an inspectable rule

A developer can hold rainfall constant and vary one exposure factor. A reviewer can remove an inadmissible historical layer and rerun the same case. A resident can see that a warning changed because of a release or a recent report. A versioned function makes it possible to preserve the exact thresholds that produced an old answer and compare them with a proposed change.

Rules can still be wrong. A sharp cutoff can change a result over a short distance. Several terrain factors can describe the same underlying weakness. The answer is to record evidence, test boundary cases and publish failures. Explainability is a practical advantage because it gives the team something specific to challenge.

## 22 · Where models help and where they stop

### Vellam already depends on scientific models

The weather feed contains numerical predictions. The ensemble varies initial conditions and model inputs to explore uncertainty. Historical reanalysis reconstructs an earlier atmosphere. These are upstream modelling choices. Using them does not require training a separate flood classifier on the small collection of observed street outcomes.

A model cannot recover a missing hourly storm pattern from a single daily total without assumptions. The IMD adjustment changes the daily amount and preserves timing from the underlying model where available. That separation is valuable because a reviewer can identify which component of the evidence improved and which uncertainty remains.

### One deliberately limited AI use

The connected photo feature asks a hosted model to judge visible water and approximate depth. It can provide a second check on an observation. Its result feeds a bounded rule. The photo cannot establish where or when it was taken, whether an unrelated street is flooded, whether an operator has seen a request or whether a route is safe. The local SOS workflow must remain usable with no photo, account, cloud inference service or network subscription.

This choice has a privacy and availability cost. Even when Vellam does not retain the image, sending it to another service is a data transfer. A deployment must explain the purpose, minimize exposure, allow an image-free path and review the provider's handling before use. Missing classification should be represented as unknown.

### What would justify adding machine learning?

1. Define the target first. Street depth at a stated time, verified passability and warning lead time require different observations.
2. Collect independent wet and dry examples from a planned sample, including places where phone access is weak. Record observation time, uncertainty and collection method.
3. Separate training and evaluation by storm, time and geography. Exclude every input that would have arrived after the decision.
4. Compare against the current rules and a simple broad-warning baseline. Report missed severe cases, false alarms, lead time, calibration and differences across neighbourhoods.
5. Run a candidate in shadow mode and preserve the existing fallback. Decide in advance which failure rates would stop rollout. Assign responsibility for monitoring drift and restoring a known version.

The strongest reason to keep the current design is operational. An operator can trace an incident with an ordinary database and a short protocol. Adding inference to that path introduces another failure dependency without improving the proof of delivery.

## 23 · From the map to the engine

### Engine layers

`engine/src` is split by what each part may depend on. Arrows point only downwards.

| Layer | Contents | May use | Rule |
| --- | --- | --- | --- |
| `core/` | Rules: `assess`, rain classes and bursts, tide, reservoirs, reports floor, `triage`, `sos-code` | nothing | Pure functions, no I/O, no clock. Everything here is unit tested and deterministic. |
| `sources/` | One adapter per outside service; `resilience.ts` circuit breaker | `core` types | Each adapter retries brief failures itself. The breaker stops calling a source that is down. |
| `pipeline/` | Staged jobs: `context`, `rain`, `assess-place`, `snapshot`, `grid` | `core`, `ports` | Decides what is optional, what falls back, and what is cached. |
| `features/` | `place`, `reports`, `alerts`, `checkins`, `sos`, `ward`, `ward-key` | `core`, `pipeline`, `ports` | One file per user-facing capability. |
| `api/` | `http.ts` input readers, `router.ts`, `repository.ts`, `dependencies.ts` (production wiring), Lambda handlers | everything | The only layer that knows about HTTP and AWS. |
| `ports.ts` | `ServiceDependencies`: every outside call | — | Production, the local server and the tests each plug in their own adapters. |

`api/service.ts` re-exports the public surface so the web app and tests have one import
path. It contains no logic.

### Assessment pipeline

`pipeline/assess-place.ts`, for one place:

1. **Context** (`pipeline/context.ts`): terrain, water nearby, the 2015 flood record,
   reservoir upstream, catchment, sea level. Static parts are fetched once and kept forever.
2. **Rain** (`pipeline/rain.ts`): the forecast with 3 days already fallen, or the historical
   record for a replay.
3. **Rules** (`core/assess.ts`): eight 6-hour windows, each a level.
4. **Ensemble**: the same rules on each of 51 ECMWF members, giving the share of runs
   reaching each level.
5. **Quality**: what was stale or missing is attached to the answer.
6. **Cache**: kept for the hour, but only when nothing was degraded, so a degraded answer
   is retried by the next request.

Context, rain and ensemble run in parallel. Residents' reports are applied after the
cache, per request (`features/place.ts`), so a report shows the moment it is sent.


**Why separate layers?** Replay and live handlers can share the same scoring function while changing input providers. A failed provider test should not require a radio or a browser. A successful unit test of the level table says nothing about forecast quality.

## 24 · Rain, terrain and exposure

### Step 1. How much rain

The hourly forecast for the spot is summed over every 24 hours of the next two days and named
with the India Meteorological Department's classes.

| Class | Rain in 24 hours |
|---|---|
| Light or none | Under 15.6 mm |
| Moderate | From 15.6 mm |
| Heavy | From 64.5 mm |
| Very heavy | From 115.6 mm |
| Extremely heavy | From 204.5 mm |

### Step 2. What kind of place

| Factor | Counts when | Weight | Source |
|---|---|---|---|
| This street flooded in 2015 | A street residents marked as flooded is within 60 m | 2 | [osm-in/flood-map](https://github.com/osm-in/flood-map) |
| Streets nearby flooded in 2015 | One is within 200 m | 1 | Same |
| Reservoir upstream is releasing | The street is within 500 m of the Adyar or the Kosasthalaiyar and the release is 3,000 cusecs or more | 2 | [Chennai Metro Water](https://cmwssb.tn.gov.in/lake-level) |
| Reservoir upstream is nearly full | Same street, and the reservoir is at least 80% full | 1 | Same |
| Close to a water body | A lake, marsh, river or canal within 300 m. Within 100 m counts double | 1 or 2 | OpenStreetMap |
| Low ground | Five metres above sea level or less | 1 | Copernicus elevation model |
| Lower than its surroundings | At least five metres below the ground a kilometre around | 1 | Same |
| Ground already soaked | More than 115.6 mm of rain in the previous 72 hours | 1 | Rain record |
| Collects water from upstream | At least 1.5 km² of land within 3 km drains towards the spot | 1 | Terrain Tiles |
| Heavy rain at high tide | Ground 10 m or lower with a sea cell near it, in a six hour window where the rain class is heavy or worse and the forecast sea level is in the top third of its range. That window only | 1 | Open-Meteo marine forecast |
| On raised ground | At least ten metres above its surroundings | -1 | Copernicus elevation model |

A total of 0 or less is no exposure, 1 is some, 2 or more is high.

**Upstream land.** Heights are sampled from Terrain Tiles on a grid of 21 by 21 points 300 m
apart, 6 km across, centred on the spot. Each point drains to its steepest lower neighbour
(D8). A point with no lower neighbour sits in a hollow: one 3 m deep or less is noise from
rooftops in the height data, and water crosses it along the hollow filled to its spill
height (priority flood). A deeper one is a real depression and keeps its water. Every point
whose path reaches the nine points around the spot counts. The area is a lower bound, since
the grid cuts off land beyond 3 km.

## 25 · The level table and overrides

### Step 3. The level table

| Rain in 24 hours | No exposure | Some | High |
|---|---|---|---|
| Light or none | LOW | LOW | LOW |
| Moderate | LOW | LOW | WATCH |
| Heavy | WATCH | WATCH | HIGH |
| Very heavy | WATCH | HIGH | SEVERE |
| Extremely heavy | HIGH | SEVERE | SEVERE |

Rain alone can raise the level. The place alone cannot: a low street under a dry sky is not
at risk today.

### Step 4. Two floors under the table

Two things raise a level whatever the rain at that spot, because both are water that is
already there.

| Floor | Rule |
|---|---|
| Reservoir release | A street within 500 m of the river is at least HIGH for a release of 3,000 cusecs or more, and at least SEVERE for 10,000 or more |
| Neighbours' reports | Within 300 m and six hours. One report raises a street to WATCH and no further. Two that agree on knee deep or more raise it to HIGH. Two on waist deep raise it to SEVERE. A report of no water never lowers a level |

### How sure it is

A forecast is one run of a weather model. The ECMWF ensemble runs it 51 times from slightly
different starting weather. Vellam puts each run's rain through exactly the same rules,
place factors, tide and floors included, and counts how many runs reach each level, for
the 48 hours and for each six hour window. The level shown stays the one the main forecast
gives. The displayed share describes variation within the ensemble, not a calibrated probability of flooding.


**Worked example.** In the base table, heavy rain combined with high exposure reaches HIGH. Change only the exposure to the lowest category and the base becomes WATCH. Next inspect the report and release floors and the short burst evidence. A single base-table lookup is only an intermediate result.

## 26 · Optional photo evidence

### The one place a model is used

A resident can attach a photo to a report. The photo goes to
[clef-flash](https://developers.cloudflare.com/workers-ai/models/clef-flash/), a decision
model hosted on Cloudflare Workers AI, with two typed questions: does this show flood water,
and how deep. It returns a probability for each allowed answer, not prose, so its output is
held to thresholds like any other measurement.



- A photo never takes a street to SEVERE alone. It proves water somewhere, not that it was
  taken on that street today.
- The photo is read once and not stored. Only the verdict is kept with the report.
- When the model cannot be reached, the report is saved without a verdict.


### Thresholds that were wrong first

The thresholds are judgements. Six of them were wrong on the first attempt, and the data or
the live system said so.

| First attempt | What showed it was wrong | Now |
|---|---|---|
| Flooded street within 150 m, nearby within 400 m | 150 m reached 52% of random points in the core city and 400 m reached 79%, so the factor said yes to almost everyone | 60 m and 200 m, which reach 25% and 62% |
| Height differences of 2 m and 3 m | The elevation model is a 90 m grid that includes rooftops. It described Velachery, one of the most flooded parts of Chennai, as raised ground | 5 m and 10 m |
| Ground soaked after 64.5 mm in 72 hours | Replaying 15 October 2024, every locality counted as soaked after one wet day and 47 of 65 came out HIGH | 115.6 mm |
| A reservoir release counted only as a factor of the place | Replaying December 2015, Saidapet beside the Adyar came out as WATCH on the day 29,000 cusecs were released | A release sets its own floor |
| Reports searched by stepping the coordinate | On the live site one report was read back as two, which let a single report reach HIGH | Search cells are stepped by whole numbers |
| Upstream land traced with every hollow filled, counted from 2 km² | Filling every hollow also filled the depressions where floods collect. With that fixed, 2 km² was reached by 10 of 65 localities and left out Velachery | Hollows of 3 m or less are crossed, deeper ones keep their water; 1.5 km², reached by 21 of 65 including Velachery, Manali, Perumbakkam and Thoraipakkam |
| Ground heights for upstream land read from Open-Meteo | Open-Meteo counts each of the 441 points as a request, so one new place used most of a minute's allowance | Read from Terrain Tiles on S3 to reduce calls to the elevation endpoint |

## 27 · Weather source register

### Rain

| Use | Source | Model / dataset | Resolution | How it was checked | Known limits |
| --- | --- | --- | --- | --- | --- |
| Live forecast, 3 days back and 2 ahead | [Open-Meteo forecast API](https://open-meteo.com/en/docs) | **ECMWF IFS HRES** (`models=ecmwf_ifs`), named explicitly since rules 2026.12.2 | about 9 km | The default's grid cell (12.970, 80.182 for Velachery) matches only `ecmwf_ifs` among 12 models queried | One cell covers several localities. Convective bursts are smoothed |
| Chances of each level | [Open-Meteo ensemble API](https://open-meteo.com/en/docs/ensemble-api) | ECMWF ensemble, 50 members and control (`ecmwf_ifs025`) | 0.25°, about 28 km | In the code since the start. Member count checked by tests | Coarser than the deterministic forecast, so its chances are for the wider area |
| Replays from 2017 | [Open-Meteo historical weather API](https://open-meteo.com/en/docs/historical-weather-api) | **ECMWF IFS analysis** (`models=ecmwf_ifs`) | about 9 km | Same cell and values as the default for December 2023 | Low over several days, close on the peak (below) |
| Replays before 2017 | Same | **ERA5 reanalysis** (`models=era5`) | 0.25°, about 31 km | IFS returns no data for 2015 (72 of 72 hours empty); ERA5 does | **Far too low for city storms** (below). Each such replay says so in its evidence |
| Forecast track record | [Open-Meteo previous runs API](https://open-meteo.com/en/docs/previous-runs-api) | Day-ahead forecast against what the model later analysed | about 9 km | Existing tests | Compares the model with itself, not with gauges |

### Rain compared with gauges

Gauge figures are as reported by the sources linked, which cite IMD. IMD's daily window runs
from 08:30 to 08:30 IST. Model sums use the matching hours.

| Event | Gauge (reported) | Model | Model as share of gauge |
| --- | --- | --- | --- |
| Chennai, 24 h to 08:30 on 2 Dec 2015 | 345 mm ([NASA Earth Observatory](https://earthobservatory.nasa.gov/images/87131/historic-rainfall-floods-southeast-india), [The Weather Channel](https://weather.com/news/news/chennai-india-floods-december-2015)). Station average 286 mm ([World Weather Attribution](https://www.worldweatherattribution.org/chennai-floods-december-2015/)) | ERA5: 50.8 mm (Nungambakkam and Meenambakkam fall in one 31 km cell) | **15%** |
| Meenambakkam, 24 h to 05:30 on 4 Dec 2023 | 196 mm ([The News Minute](https://www.thenewsminute.com/tamil-nadu/chennai-records-highest-amount-of-rainfall-since-2015-floods), [The South First](https://thesouthfirst.com/news/chennai-region-sees-heavy-downpour-for-12-hours-as-cyclone-michaung-is-at-its-closest-to-city)) | IFS: 193.4 mm, wettest 24 h of 3 to 5 Dec | about 99% (windows differ by a few hours) |
| Nungambakkam, 3 to 5 Dec 2023 | about 470 mm ([The News Minute](https://www.thenewsminute.com/tamil-nadu/chennai-received-more-rainfall-in-2023-compared-to-2015-a-look-at-rainfall-statistics)) | IFS: 301.4 mm | about 64% |
| Meenambakkam, 3 to 5 Dec 2023 | about 420 mm (same) | IFS: 254.6 mm | about 61% |

These are news reports of IMD readings, not IMD's own published records. Replacing them with
IMD station data is task A-1 in the decision log.


**Version boundary.** These provider comparisons describe the raw products. The later IMD correction documented below applies only to eligible historical windows. A corrected replay total does not change the live forecast feed.

## 28 · Geography and observation register

### Terrain and water

| Use | Source | What it is | Resolution | Known limits |
| --- | --- | --- | --- | --- |
| Height, low ground, depressions | [Open-Meteo elevation API](https://open-meteo.com/en/docs/elevation-api) | Copernicus DEM GLO-90 | 90 m | A **surface** model: rooftops count as ground in built-up areas, so height differences under a few metres are noise. The thresholds are 5 and 10 m for that reason |
| Land draining to a place | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium) | A blend. Over India mostly SRTM | about 30 m source, read at zoom 12. Each 300 m cell is the 25th percentile of its ~64 pixels | Traces drainage over the surface, not through drains or canals. Results are sensitive to rooftop noise (decision D-007) |
| Where water can reach in 3D | Same tiles at zoom 14, and water features from the OpenFreeMap vector tiles | Priority-flood from mapped water (decision D-008) | about 9 m pixels over a 30 m source | Water features only where the map tiles have loaded. Drains, walls and pumps not modelled |
| Water bodies, Chennai | OpenStreetMap, bundled (`engine/src/data/chennai-water.json`, built by `scripts/fetch-water.py`) | Lakes, rivers, canals, drains as mapped | Vector | As complete as OSM volunteers made it. Dated by the build |
| Water bodies elsewhere | [Overpass API](https://overpass-api.de) | OpenStreetMap, live | Vector | Same. Rate-limited |
| Sea level for tide lock | [Open-Meteo marine API](https://open-meteo.com/en/docs/marine-weather-api) | Modelled sea level including tide | Ocean model cell | A model, not a tide gauge |

### History and reports

| Use | Source | What it is | Known limits |
| --- | --- | --- | --- |
| Streets flooded in 2015 | [osm-in/flood-map](https://github.com/osm-in/flood-map) | Streets residents marked as flooded during December 2015 | Crowd-sourced, uneven by neighbourhood, one event. A street missing is not a street that stayed dry |
| Reservoir releases | [CMWSSB lake levels](https://cmwssb.tn.gov.in/lake-level) | Chennai Metro Water's daily table, read from HTML | No API. The reader fails loudly if the layout changes |
| Residents' reports | Vellam users | Depth at a point, optional photo checked by a model | Anonymous. A single unverified report is limited to WATCH. Verified depth has a separate rule |
| Places listed | OpenStreetMap locality centres (`engine/src/data/chennai-places.json`) | 65 Chennai localities, major Indian cities | One point per locality |
| Rain classes | [IMD heavy rainfall classification](https://rsmcnewdelhi.imd.gov.in/uploads/archive/8/8_f9822f_heavy%20rainfall%201506.pdf) | 24-hour thresholds 15.6, 64.5, 115.6, 204.5 mm | Daily classes applied to rolling 24-hour sums |
| Backtest truth | Relief agency situation reports and press (`docs/backtest-*.md`) | Localities named as flooded | Positives only: no record says where it stayed dry |


**Coverage check.** A place list is a lookup aid. Coverage of detailed geometry, historical street reports and an independently verified outcome must each be checked separately.

## 29 · How a city earns detailed coverage

### Prepare the data

Use the [synthetic example](https://github.com/gowtham472/vellam/blob/432069e/tests/fixtures/city-packs.json) to check your export. The two locations near Pune and the example.org data sources exist only for software tests. Never publish them as a real map.

| Field | What to supply |
| --- | --- |
| `id`, `name`, `revision` | Unique lowercase city slug, display name and release identifier. Change the revision with every data update. |
| `places` | 1–150 distinct public locality names and reference points, each with numeric `lat` and `lon`. Use WGS84 decimal degrees, latitude first. Keep private addresses and household IDs out. |
| `water` | Source URL, survey bounds in south, west, north, east order, names, kinds and samples. Each sample is [latitude, longitude, zero-based name index, zero-based kind index]. Sample water edges along their length. A lake's centre alone misses shoreline risk. |
| `history` | Optional source URL, its own survey bounds, pairs of latitude and longitude for recorded flooding, and `through` as YYYY-MM-DD. Use the last included event date or a conservative later cutoff. Omit the layer when unknown. Unreported streets have unknown outcomes. |
| `grid` | Numeric south, west, north, east and step in degrees within the water map. At most 1,000 cells. Check storage and execution time on a trial run. |

Give public HTTPS source references without tokens or query strings. Record survey dates, permissions, resolution, coverage gaps and attribution with the import. Use non-overlapping city rectangles, including their edges. The bounds check is a geographic sanity check. It cannot verify municipal boundaries or whether a layer is complete. A partial dataset needs a smaller, truthful coverage area.

### Check a release candidate

1. Export a JSON array with **all additional cities**. Run `npm run city:check -- path/to/candidate.json`. To exercise just the format, run `npm run city:check -- tests/fixtures/city-packs.json`.
2. Review the points on a map with a local partner. Check coordinate order, duplicate samples, the edges of coverage, inland and coastal sites, and known places on both sides of water. Verify that no history observation comes from a later event than the stated cutoff.
3. Replace [city-packs.json](https://github.com/gowtham472/vellam/blob/432069e/engine/src/data/city-packs.json) with the reviewed array, keeping every approved city. Run `npm run city:check` and `npm run verify`. Deploy the engine first to a test environment. The registry ships with the Lambda bundle.
4. Run the snapshot function with `{"city":"your-id","date":"YYYY-MM-DD"}` for each historical event. The history layer is excluded on and before its cutoff. Weather and release observations make this a retrospective check. Compare with dated, independent street observations, including confirmed dry places and at least one dry day. Save forecasts before storms to measure misses, false alarms and warning lead time.
5. For a live trial, invoke the snapshot and grid functions separately with `{"city":"your-id"}`. Check that the snapshot has eight windows, no missing localities and the right revision. Repeat grid runs until pending and failed counts are zero. A revision change requires new snapshots and grids. Confirm result sizes fit DynamoDB and that upstream weather request rates and Lambda duration fit the deployment.
6. Use `GET /cities`, `/places?city=your-id`, `/city?city=your-id&date=YYYY-MM-DD`, `/grid?city=your-id` and `/assess?city=your-id&lat=...&lon=...`. Street assessments automatically select data by coordinates. Existing URLs without a city keep their default behaviour. Unknown city IDs on these routes fail explicitly.

### Before public use

Chennai has dedicated river and reservoir links. Add and verify equivalent feeds, emergency contacts and locally calibrated thresholds where needed. Test the language and map framing with residents. The public replay catalogue and default schedules remain Chennai-focused. Configure separate schedules and a city-specific dashboard and subscription policy before expanding service. Running a new city's snapshot never authorizes a Chennai broadcast.

The [integration tests](https://github.com/gowtham472/vellam/blob/432069e/tests/city-readiness.test.ts) exercise a synthetic city, version changes, data cutoffs, invalid requests and failed replays. They cannot establish real-world coverage or accuracy. Keep SOS available at every level.

## 30 · Correcting the historical rain

The rainfall gap in December 2015 was in the model input. [IMD Pune](https://imdpune.gov.in/cmpg/Griddata/Rainfall_25_NetCDF.html) publishes daily 0.25° rainfall grids. Credit Pai et al. (2014), MAUSAM 65(1), 1–18. [BREEZE, table 1](https://mausam.imd.gov.in/chennai/imsimd/archives/BREEZE%20Vol_20-2_May2021.pdf#page=25) also lists 294 mm at Nungambakkam and 494 mm at Tambaram. The [event study](https://ametsoc.net/eee/2015/17_india_precip.pdf#page=2) identifies the 08:30 IST observation boundary.

### Reproduce

Download the annual IMD NetCDF files for 2015, 2021, 2023 and 2024 as `dist/imdYYYY.nc`. With SciPy installed run `python scripts/extract-imd.py` then `npm run backtest -- 2015-12-01` or another date below. Archive revisions can change the hourly series. The table uses the same archived hourly inputs and terrain on both sides.

The [extractor](https://github.com/gowtham472/vellam/blob/432069e/scripts/extract-imd.py) checks the calendar axis and omits negative fill codes. The [adjuster](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/imd.ts) uses the nearest valid grid centre within 35 km, including inland cells for masked coastal points. This distance is a modelling choice. The extract covers four daily totals ending two days before through one day after each start date. Other hours retain model values. Each complete day uses its gridded total divided by the original model sum. Half of the 08:00 hour belongs to each adjacent day. Recombining into hourly bins preserves mass but loses sub-hour timing. Provenance records the original model, selected grid coordinates, dates and both totals. Days without a model rain pattern cannot be redistributed. Forecasts and series with reported gaps bypass adjustment.

### Limits

The day ending 2 December 2015 has 329.34 mm at 13.25° N, 80.25° E and 349.63 mm at 13° N, 80° E. These spatial averages cannot recover the 494 mm peak at Tambaram. Modelled hour intensities, runoff, short bursts and the placement of the peak remain uncertain. The six-hour assessment endpoints differ from IMD reporting times. The 2015 flood map stays excluded from its own replay.

The October jump is a warning about possible overprediction. Verify against withheld hourly gauges, inundation and dry streets before changing live thresholds. A single dry control and positive-only reports cannot establish precision, specificity or forecast accuracy.

## 31 · Accuracy claims and their limits

**Read each column as a different question.** Flagged means HIGH or SEVERE among the 65 reference points. Matched positives count only places with documented flooding that could be matched. A change in the number flagged is not necessarily an improvement.
### HIGH or SEVERE out of 65

| Event | Original | Adjusted | Matched flooded areas flagged |
|---|---:|---:|---|
| Michaung | 64 | 65 | 17/17 in both |
| Fengal | 62 | 61 | 7/7 in both |
| October 2024 | 37 | 61 | Unknown |
| November 2021 | 65 | 65 | Unknown |
| December 2015 | 4 | 65 | Unknown |
| May 2024 dry control | 0 | 0 | No alerts in either run |


### What can be reported

The adjusted Michaung replay identifies 17 of 17 matched positives but flags every sampled locality. The Fengal comparison covers seven matched areas. Two named locations are outside the locality set. Two matches use aliases or broader geography. Treating these as perfect city-wide accuracy would hide the denominator problem.

For the December 2015 event, daily rainfall data does exist. Using it changes the result dramatically. What remains unknown is a defensible hourly pattern at every street and a complete set of verified outcomes. Access to an additional gridded product alone would not supply those labels.

### A defensible evaluation proposal

Freeze one event roster before looking at outputs. Select wet, dry and uncertain observations with timestamps, source and location tolerance. Hold back complete storms. Compute misses among wet observations, false alarms among verified dry observations and the fraction with unknown outcomes. Stratify by data availability and forecast lead time. Keep the quiet-day control, then add ordinary rainy days because complete dryness is an easy negative case.

## 32 · City grid and emergency read traffic

### City grid and the flood-day read path

The problem: on a flood day the whole city opens the app at once. Every per-place request
costs a weather call, and the API was throttled at 2 requests per second for everyone.

The fix, `pipeline/grid.ts`, runs hourly:

1. Lay a grid over the city (`0.01°`, about 1.1 km. About 800 cells for Chennai).
2. Group cells by weather-model cell (`0.1°`) and fetch rain **once per group**: about a
   dozen weather calls instead of 800. The model cannot tell streets a kilometre apart;
   the terrain can, so terrain is still per cell.
3. Assess every cell with the same rules. Store one document (about 150 KB).
4. `GET /grid` serves it with `cache-control: public, max-age=300, stale-if-error=86400`.

The first runs fetch terrain for new cells, capped at 250 per run, so the grid fills over
the first few hours and is complete from then on.

**To do before a flood season:** put CloudFront in front of `GET /grid`, `/city` and
`/places` so almost every read is answered at the edge and survives an API outage
(`stale-if-error`). The route throttles in `template.yaml` are the stop-gap.


### Pipelines

| Pipeline | Today | Next |
| --- | --- | --- |
| CI | Typecheck, 148 engine tests, web build; Android unit tests, lint and debug build; LoRa gateway tests (GitHub Actions) | Instrumented tests on an emulator for the SOS flow |
| Rule changes | Backtest script, results committed as markdown | Run the backtest in CI on rule changes against recorded weather fixtures (no network), fail if catches drop |
| Deploy | `sam deploy` by hand | Staging stack, deploy on merge to main, production on tag. Smoke test `/places`, `/grid`, `/sos` after deploy |
| Data | Python scripts build bundled reference data | Versioned outputs with a changelog. Labels pipeline for the future model |
| Load | None | k6 test of a flood-day surge: 5,000 users reading `/grid`, 200 SOS per minute; CloudFront in place |
| Outages | Breakers and stale fallback unit tested | Game day: block each source in staging and check every answer degrades as documented |

## 33 · Who sees which screen

### Web app structure

Each role has its own area, with its own chrome, so a screen only offers the tasks that
belong to the person using it (`web/src/App.tsx`, `web/src/components/Shell.tsx`).

| Area | Routes | Chrome | Why separate |
| --- | --- | --- | --- |
| Public | `#/`, `#/how` | Blue hero navigation | Explains the product and sends each visitor to their role |
| Resident app | `#/map` (full-screen, default), `#/place/…`, `#/report/…`, `#/3d/…`, `#/prepare`, `#/replay` | Floating dock: Map, Prepare, **＋**, Storms, **SOS** | The everyday tasks; SOS one tap from every screen |
| Emergency | `#/sos` | Resident chrome, red header | Call 112 first, then facts, then the fallbacks |
| Volunteer | `#/volunteer` | Resident chrome | Check-ins, LoRa radio, SOS for someone else |
| Responder | `#/ward` | Separate navy console, tabs, no resident navigation | Nothing a resident can reach by mistake, nothing a rescuer must hunt for |
| Email link | `#/safe/…` | Bare | One task: confirm a person is safe |

Quick access: the **＋** button (send SOS, report water here, check my spot, watch over
someone, call 112) and single-key shortcuts (`S`, `M`, `R`, `P`, `V`, `/`, `?`), which never
fire while typing.

Design system (`web/src/theme.css`): blue primary with violet and cyan accents. Red reserved
for emergencies. Risk levels always carry an icon as well as a colour. Squircle corners
through `corner-shape` where supported. Icons from Hugeicons (`web/src/icons.tsx`). The cloud
mascot in ten poses. The map is MapLibre GL on OpenFreeMap vector tiles (no key, no
per-load billing), and loads only when opened so the landing and SOS pages stay small.

### Language and storage

English is bundled. Other web languages are loaded when selected. The options are English, Hindi, Bengali, Telugu, Marathi, Tamil, Urdu, Gujarati, Kannada, Malayalam, Punjabi, Odia and Assamese. Test missing translations and right-to-left layout using the actual device. The local drill page is a separate English-only page.

The browser keeps up to five saved answers, newest first, and retains higher-ground results for a matching spot. Browser storage can disappear or fill up. The service worker separates the dashboard shell from the standalone wiring page. It does not make a first visit to an outside map or forecast provider work offline.

## 34 · Android and the foreground BLE client

### Android app

`android/`: Kotlin, Jetpack Compose, minimum Android 8.0.

| Part | Built with | Why |
| --- | --- | --- |
| UI | Compose + Material 3 | Current Android standard. One declarative UI layer |
| Map | MapLibre Native 13 with OpenFreeMap tiles, tilted for 3D buildings | Open source, no per-user billing, offline regions available |
| Location | Play Services fused provider, falling back to the last known fix | Best accuracy per battery. A stale fix beats none in an SOS |
| Network | `HttpURLConnection`, short timeouts | Five endpoints do not justify a library. Fewer dependencies |
| Offline | JSON files, written atomically | Survives a dying battery mid-write; Room when queries get richer |
| SOS queue | WorkManager with a network constraint and exponential backoff | Survives app kills and reboots |
| SMS | `ACTION_SENDTO` intent | No SMS permission, which Google Play restricts |

Screens: **Risk** (level, windows, chances, what to do, why, helplines to dial, stale and
offline notices), **Map** (city grid over the map), **SOS** (facts form, live priority, send,
SMS fallback, follow and cancel own requests).

Build: `cd android && ./gradlew assembleDebug`. The API address and SMS number are Gradle
properties (`vellam.apiUrl`, `vellam.smsNumber`). Unit tests include the triage and SMS
code parity tests.

### A second path from the SOS screen

The Android relay activity opens a BLE session for a nearby VELLAM peripheral. It requires compatible permissions and a preinstalled build. Check that the service and both characteristics exist, correlate replies, display the matching label and preserve the difference between queued and saved. Test reconnect after leaving range. The exercise assumes one nearby relay and one active BLE client.

The normal Android pending queue depends on the eventual return of connectivity. The BLE activity uses the independent local ticket protocol. Submitting to one does not automatically create a case in the other. There is no iOS BLE client in the inspected project.

**Implementation** · [RelayActivity.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/RelayActivity.kt) · [OfflineStore.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/data/OfflineStore.kt)

## 35 · From facts to connected SOS priority

### Triage

People describe facts. The server computes the priority (`core/triage.ts`). The app
computes the same one so the sender sees it before sending. A parity test on each side
keeps them identical.

| Fact | Points |
| --- | --- |
| Depth: none / ankle / knee / waist / chest / roof | 0 / 1 / 2 / 4 / 6 / 9 |
| Water still rising | +2 |
| Cannot move up (knee-deep or more) | +2 |
| Any elderly / any disabled / any children | +3 / +3 / +2 |
| Urgent medical need / someone injured | +4 / +4 |
| 6 or more people | +1 |
| Battery 15% or less | +1 |

P1 at 9 points or more, P2 at 6, P3 at 3, otherwise P4. These are P1 whatever the score:
on a roof or above head height. Chest-deep with a child, elderly or disabled person;
waist-deep with an injury or medical need.

So knee-deep water with an elder is P3, not P1. It becomes P2 when the water is rising,
and P1 when they also cannot move up. That is deliberate: a vulnerable person in shallow,
stable water with an upper floor is not the first boat's destination. Every point added
is listed in `reasons`, so a ward officer can see why and argue with a weight.

### Request lifecycle

`OPEN → ACKNOWLEDGED → EN_ROUTE → RESCUED`, and any open request can be `CLOSED`
(cancelled by the sender, or closed by a rescuer). Statuses only move forward. A rescuer's
note ("boat team, 20 minutes") is shown to the sender.

### One request, many channels

The phone makes the request id. The same request may arrive by API, by SMS and through a
relay. The server stores it once. A copy without proof of being the sender (the token for
the app, the phone number for SMS) changes nothing and gets the current receipt.


**Offline boundary.** This priority calculation belongs to the fact-rich connected workflow. The drill frame carries a registration, state and sequence. A receiver cannot derive rising water, headcount or medical needs from those bytes.

## 36 · SMS, ownership and duplicate handling

### SMS code `VL1`

```
VL1 #k3f9a2c1 13.04180,80.23410 D3 P5 C1 E2 X0 FMR B23
```

| Token | Meaning |
| --- | --- |
| `VL1` | Format and version |
| `#id` | Request id from the phone, 8–36 letters, digits or dashes |
| `lat,lon` | Five decimals |
| `D0`–`D5` | Depth: none, ankle, knee, waist, chest, roof |
| `P` `C` `E` `X` | People, children, elderly, disabled |
| `F` | Flags: `M` medical, `I` injured, `R` rising, `U` can move up; `F-` for none |
| `B` | Battery percent, optional |

Under 70 characters: one SMS in any encoding. Implemented in `engine/src/core/sos-code.ts`
and `android/.../core/SosCode.kt`, tested against the same strings.

### Storage and the PostGIS decision

SOS records live in DynamoDB (one partition, 7-day expiry after the last change). A city
in a flood produces hundreds to a few thousand requests: well within one partition and a
full scan. **Move to PostgreSQL + PostGIS when** dispatch grows to assignment (which team
takes which request), routing or multi-city scale: those need spatial indexes and
transactions. The repository interface is the seam. Features do not change.

### Abuse

Anonymous SOS creation can be spammed. In place: per-route throttling, idempotent ids,
facts validated for consistency. **Not built**: Play Integrity attestation on app
requests, per-device rate limits, and a ward officer action to mark a request as false.

## 37 · Maps and terrain interpretation

### Maps and 3D

### Why Mapbox's 3D looks better than ours

It is real, and it is mostly data and lighting rather than the engine:

| Mapbox Standard has | Vellam today | Can MapLibre close it? |
| --- | --- | --- |
| Lighting: sun position, shadows, ambient occlusion, dawn/day/dusk/night presets | Flat lighting | Partly. MapLibre has a global light for extrusions and sky/fog. Shadows need a deck.gl or three.js layer. |
| Building heights from fused proprietary data, hand-modelled landmarks, roof shapes | OSM footprints. Most Chennai buildings have no height tag, so they extrude to one default height and look like uniform boxes | **Yes, the biggest win**: Google Open Buildings 2.5D has estimated heights for Indian cities (CC BY 4.0). Join heights onto footprints, ship as our own vector tiles. |
| High-resolution fused terrain, satellite imagery | 30–90 m elevation; Chennai is flat so it adds little | Hillshade helps a little. Imagery is paid anywhere |
| Atmosphere, fog, sky, globe | None in the web 3D view | Yes: MapLibre GL JS 5 supports sky, fog and globe |
| Water drawn as vector polygons | Raster at zoom 14, stretched, so it looks pixelated | Yes: draw connected flood extents as polygons |

**Recommendation.** Keep MapLibre for every map people rely on during a flood: it is open,
works offline, and has no per-load bill that spikes exactly when a flood drives traffic.
Close most of the gap with building heights, sky, fog, lighting and vector water. If
photorealism still matters for the "explore before the storm" view, evaluate Mapbox
Standard (or Google Photorealistic 3D Tiles through Cesium) for that one view only,
behind a feature flag with a hard budget, falling back to MapLibre.

**More important than looks:** the 3D water view paints every pixel below a level blue,
whether or not water can reach it, over an elevation model that includes rooftops. People
may decide where to park their car from it. Before any visual work: fill only from a
water source outward (connected areas), use ground-only elevation where it exists, and
exclude bridges and flyovers from "higher ground for vehicles".

## 38 · Access, privacy and operational ownership

### Identity and privacy

**This is a launch blocker.** The ward console and the SOS queue are protected by one
shared key for all wards. The SOS queue shows phone numbers and the homes of vulnerable
people. Before production:

- Per-person accounts: Amazon Cognito with phone OTP. Roles `resident`, `volunteer`,
  `rescuer`, `ward_officer`, `admin`. Each officer and rescuer scoped to their wards.
- An audit log of who viewed and changed each SOS.
- DPDP Act 2023: location plus health status is personal data. A stated purpose, consent
  in the app, retention limits (7 days for SOS, 48 h for reports), and a deletion path.

Already in place: reports carry no identity, photos are discarded after the model reads
them, check-ins store no details of the person, tokens are compared in constant time.

### Local drill safeguards

Use invented case labels. Keep provisioned radio keys, completed cards, roster files and live operator records outside shared project files. An unpaired local client and a short printed ticket are suitable for a restricted exercise only. A retained browser answer may also expose a place on a borrowed phone.

For a field service, define who issues, replaces and revokes credentials. Decide how lost devices are handled and how a ward shift can hand over unresolved cases. Test role removal and recovery, record access to sensitive records and agree an expiry process before collecting household details. Verify applicable requirements with the responsible organisation.

## 39 · Connected API reference

### API

Existing: `GET /places`, `/assess`, `/track-record`, `/reports`, `/reservoirs`, `/city`,
`/ward`; `POST /reports`, `/alerts`, `/checkins`, `/checkins/{id}/{safe|remove}`.

Added:

| Route | Who | Body / headers | Returns |
| --- | --- | --- | --- |
| `GET /grid` | Anyone (cacheable) | — | The hourly city grid |
| `POST /sos` | Sender's app, or a relaying phone (`relayed: true`) | `id`, `lat`, `lon`, facts, optional `contact`, `token` to update | Receipt with priority; `token` only on creation, only to the app |
| `POST /sos/sms` | SMS gateway | `x-gateway-key`; `{ from, text }` | `{ accepted, reply }` to text back, always 200 for a readable gateway call |
| `GET /sos/{id}` | Sender | `x-sos-token` | Receipt: status, priority, rescuer note |
| `POST /sos/{id}/cancel` | Sender | `{ token }` | Receipt |
| `GET /sos` | Ward officer / rescuer | `x-ward-key`. Optional `lat`, `lon`, `radius`, `all` | Queue by priority, then longest waiting. Totals of people and vulnerable |
| `POST /sos/{id}/status` | Ward officer / rescuer | `x-ward-key`; `{ status, note }` | The updated request |
| `POST /mesh/relay` | LoRa gateway | `x-gateway-key`; `{ gatewayId, from, text, rssi?, snr?, hops? }` | `{ accepted, reply, id?, priority? }`; `reply` is sent back over the radio |
| `POST /mesh/heartbeat` | LoRa gateway, every minute | `x-gateway-key`; `{ gatewayId, name, lat?, lon?, queued, nodesHeard, radioConnected, version, since? }` | `{ serverTime, updates: [{ id, node, revision, text }] }` to pass to the senders |
| `GET /mesh/gateways` | Ward officer | `x-ward-key` | Gateways with `online` (reported in the last 3 minutes) |

Assessments now carry `quality` when degraded: `{ forecast: 'LIVE' | 'STALE',
forecastFetchedAt?, missing: [...] }`, and windows carry `burst3hMm` and `burst`.


**Routing authority** · [router.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/router.ts). The server route definitions control the active method and authorization requirements. A drill request to /case terminates on the relay and never passes through this public router.

## 40 · Local development and reproducibility

### Quick start

Requires **Node.js 22.18+** and npm. Local development needs internet access for live data,
but no AWS account or API key.

```bash
git clone https://github.com/gowtham472/vellam.git
cd vellam
npm ci
```

Run the API and frontend in separate terminals:

```bash
npm run dev:api
```

```bash
npm run dev:web
```

Open **http://localhost:5183**. The API runs at **http://localhost:8787** with in-memory
storage. Local alerts are printed to the terminal instead of emailed. Photo analysis is
disabled locally. Reports are still accepted without a photo verdict.

| Setting | Purpose |
| --- | --- |
| `VITE_API_URL` | Frontend API base URL. Defaults to `http://localhost:8787` |
| `VELLAM_WARD_KEY` | Local API access key for `#/ward` |
| `VELLAM_STACK` | Stack used by the web deployment script. Defaults to `vellam` |
| `AWS_REGION` | Region used by the web deployment script. Defaults to `ap-south-1` |

For example, start the local API with a ward key in PowerShell:

```powershell
$env:VELLAM_WARD_KEY = "choose-a-local-development-key"
npm run dev:api
```

### Development commands

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check both TypeScript workspaces |
| `npm test` | Run the test suite without AWS or network access |
| `npm run build` | Build Lambda bundles and the frontend |
| `npm run verify` | Run type checks, tests and builds |
| `npm run offline` | Start the local drill desk with no cloud dependencies |
| `node engine/scripts/offline/start.ts --phones` | Preview the phone drill on this computer. See the [setup guide](https://github.com/gowtham472/vellam/blob/432069e/docs/phone-drill.md) for real phones. |
| `npm run backtest` | Replay Cyclone Michaung across Chennai localities |
| `npm run backtest -- 2024-10-15` | Replay another date |

## 41 · Infrastructure and publication

### Deployment

Install and authenticate the AWS CLI and SAM CLI, then review
[`infrastructure/samconfig.toml`](https://github.com/gowtham472/vellam/blob/432069e/infrastructure/samconfig.toml) for your own stack,
region and Amplify app settings. The checked-in configuration targets the existing Vellam
deployment. Change those settings before deploying to another account.

```bash
npm ci
npm run deploy:platform
npm run deploy:web
```

The web deployment reads the API URL from CloudFormation outputs, builds the frontend,
uploads it to Amplify and waits for the deployment result.

Optional production configuration in AWS Systems Manager Parameter Store:

| Parameter | Type | Enables |
| --- | --- | --- |
| `/vellam/ward-key` | SecureString | Protected ward console |
| `/vellam/cloudflare-account-id` | String | Photo analysis account |
| `/vellam/cloudflare-token` | SecureString | Photo analysis authorization |

Without a ward key, the console remains unavailable. Without photo credentials, reports
are saved without an AI verdict. Never commit access keys or tokens. See the
[deployment guide](https://github.com/gowtham472/vellam/blob/432069e/docs/technical-guide.md#9-deploy-it) for configuration and replay commands.

## 42 · Production readiness review

### Production readiness

Done:

- [x] Engine split into core, sources, pipeline, features, api with one ports interface
- [x] Circuit breakers per source. Stale forecast fallback with the answer marked
- [x] Data quality reported on every degraded answer. Degraded answers not cached
- [x] Rain-burst rule
- [x] Hourly city grid with cache headers. Per-route throttles for grid and SOS
- [x] SOS: triage, idempotent multi-channel intake, SMS code, rescuer queue, status lifecycle
- [x] Android app: risk, map grid, SOS with offline queue, SMS and LoRa fallbacks. Parity tests; CI job
- [x] LoRa mesh: gateway with disk outbox, acknowledgements and status back to the radio; API intake and heartbeats. Tested end to end with a simulated radio; CI job
- [x] Ward console rescue queue with dispatch, notes, and gateway health

Blocking a public launch:

- [ ] Per-person accounts, roles and audit log (replace the shared ward key)
- [ ] Commercial or self-hosted weather source, plus a second provider
- [ ] CloudFront in front of cacheable routes
- [ ] SMS gateway provider and number; DLT registration for outbound replies
- [ ] DPDP consent, retention and deletion
- [ ] Native-speaker review of safety text in every language
- [ ] Load test and outage game day in a staging stack

Next:

- [ ] IMD district warning as a minimum level
- [ ] Rescuer mode and FCM push in the Android app. Offline map regions
- [ ] Building heights from Open Buildings 2.5D. Connected flood fill in the 3D view
- [ ] Labels pipeline, then a calibrated model alongside the rules
- [ ] LoRa field pilot in one ward: physical radios, rooftop relays, a ward channel key, range survey


**Release boundary.** A website deployment can update screens and the simulator. It cannot reflash an ESP32, commission a radio, provision a ward roster, establish coverage or place an operator on duty.

## 43 · Resident journey from search to evidence

### The address is a starting point

A person can search for a watched locality or a settlement name, use the device location or select the actual spot on a map. A locality centre is convenient for a city comparison. For a household decision the selected point matters. A name lookup can place the marker on the wrong side of a water body. Show the marker and confirm it before interpreting the result.

At entry, the site loads the shell and the English interface. Other languages and larger map assets are loaded as needed. The lightweight page reduces unnecessary downloads. The tradeoff is that a new language or map may be unavailable during a first visit without connectivity. Test the exact workflow in aeroplane mode after preparation.

### How to read a result

1. Confirm the selected place, date and whether this is a live assessment or a replay.
2. Read the overall level and then inspect its six-hour windows. A short peak may dominate the summary. A low point today can still have a later high window.
3. Inspect the evidence for the strongest period. Separate static terrain from new rainfall, release or observation data. Open quality details before comparing neighbourhoods.
4. Look for missing sources and the actual time of any reused forecast. A recently opened saved answer may describe an earlier storm.
5. Inspect higher-ground suggestions as relative elevations. A high destination cannot establish that the path is accessible. A map marker is insufficient evidence of a verified shelter.

### Three different kinds of persistence

The browser's saved answer is a local reading aid. The server's retained forecast is a candidate input subject to age and completeness checks. The relay's non-volatile ticket state is a record of an incident. Clearing the browser's stored answers does not retract an SOS. Conversely a saved warning in a browser never proves that a request reached an operator.

## 44 · Water reports, alerts and welfare checks

### Evidence can raise a warning

The report rules consider recent observations within 300 metres and a six-hour freshness window. The decision operates on relevant wet reports. A dry observation cannot cancel a wet street nearby. With the current thresholds, two waist-deep reports can raise the assessment to SEVERE. Two knee-deep or deeper observations can raise it to HIGH. A single wet report generally supports WATCH. Matching photo evidence of sufficient depth can support HIGH from one report.

A floor means a minimum. If independent rainfall evidence already gives SEVERE, a WATCH report leaves it at SEVERE. This asymmetry guards against false reassurance. It also increases sensitivity to duplicated or misplaced reports. Record uncertainty and verify suspicious clusters before allocating resources.

### Two separate reasons to collect an email

A place alert is a request to be told about risk. A welfare check is a request for another person to verify someone's safety. They create different obligations. An email subscription does not assign a responder. A delivered message does not establish that anyone read it. Neither path can be relied on during a total communications outage.

The welfare workflow stores a location and contacts for follow-up. Avoid introducing a vulnerable person's identity into free-form fields. The scheduled process can prompt the contact and escalate an unanswered check after two hours. Scheduled processing and delivery delays affect the actual time. The safe page waits for deliberate confirmation, because automated mail scanners may open links.

### Edge cases for a demonstration

Check an incomplete safe link, a valid confirmation, a second visit and missing connectivity. Check a new report with a provider outage and compare it with a report whose photo was classified as showing no water. Inspect elapsed time and source status separately. Do not let an absence of reports become evidence that an isolated street is safe.

**Source** · [Report rules](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/reports.ts) · [Check-in logic](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/checkins.ts)

## 45 · Eight jobs in the connected ward console

The connected ward console and the offline operator desk are separate interfaces. A successful E220 practice run requires the local desk only. The eight tabs here belong to the connected application.

| Tab | Decision and supporting information | Misinterpretation to avoid |
|---|---|---|
| Dispatch | Review proposed groups, stops, urgency and people before assigning a team. | A computed grouping has no knowledge of the actual vessel, road closure or available crew. |
| Requests | Inspect individual incidents, update status, record a note and monitor the oldest urgent cases. | A note or a change of status is a recorded operator action. It cannot prove field arrival. |
| Teams | Check assigned work and progress through stops. Reconcile delayed changes with the people responsible. | Missing updates may reflect connectivity loss. |
| Mesh | Inspect the separate connected gateway's last heartbeat, radio state and backlog. | A current heartbeat says little about an individual household or the E220 desk. |
| At risk | Compare forecast exposure at watched points over the next 12 hours. | A city sampling point is coarser than a household observation. |
| Reports | Inspect location, recency and depth of nearby water observations. A 150 m clustering distance helps group nearby reports. | A dense cluster can contain dependent reports. |
| Check-ins | Follow open welfare prompts and escalations. | A missing confirmation requires follow-up and has more than one possible cause. |
| Desilting | Use repeat reports, observed depth, historical flooding and persistent exposure to shortlist inspections. | A priority score cannot diagnose blocked infrastructure without inspection. |

### Which area is being shown?

The ward feature defaults to a 4 km radius and sets an upper bound of 6 km for the local query. These are search settings. They do not describe an administrative boundary, rescue reach or the range of a radio. Check the selected centre before interpreting an empty list.

**Source** · [Ward screens](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/WardView.tsx) · [Ward calculations](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/ward.ts)

## 46 · From a request to a field team

### Grouping is a recommendation

The dispatch rules start with the most urgent unassigned request and use waiting time to resolve priority ties. Other requests can join a group if they fit its proximity and headcount constraints. The default radius is 600 m from the seed request and the nominal capacity is 12 people. Both values are adjustable modelling assumptions. The incident lead must use actual equipment limits and current access conditions.

Suppose the first household has eight people and the next nearby household has five. Their combined count exceeds twelve. Treating them as a single nominal trip would hide a capacity issue. Conversely ten households on a street could still be separated by a barrier. Distance alone cannot certify access. The group identifier follows the seed case, so regrouping after an assignment can change the displayed groups.

### What the team phone can display

The ward supplies an ordered list of stops. The team view can use its location, display distances and bearings and show a map. The road geometry is requested from a FOSSGIS OSRM service based on OpenStreetMap data. A retained route may remain visible after losing connectivity. If there is no usable road route, the fallback shows straight legs. A straight leg is directional information, never a surveyed passage.

This is another privacy boundary. A routing request sends coordinates to an external service. The team link and local stop data can also reveal locations. Before operational use, review where this information is allowed to travel, who may open a link, how it expires and what happens if a phone is lost.

### Closing the loop

A locally pending team update and a server-confirmed change must be distinguished. During handover, reconcile stale route information, unresolved incidents and the last confirmed action. Repeat a deliberate offline update then reconnect under supervision. Check whether the intended case changes only once. The ward's display should be compared with the team device before the exercise is closed.

**Source** · [Dispatch rules](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/dispatch.ts) · [Route retrieval](https://github.com/gowtham472/vellam/blob/432069e/web/src/team-route.ts) · [Team screen](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/TeamView.tsx)

## 47 · Navigation and first visit

Choose a role before opening the map. Check a direct link, browser Back, keyboard help, language changes and the colour theme. Opening the site and granting device location are separate actions.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### App

[App.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/App.tsx)

Loading architecture… · Loading the map…

### Shell

[Shell.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/Shell.tsx)

Finds the phone, then acts on the place. Errors go to `onError` as words a person can act on. Raised on the window for the map to open its search, from the `/` shortcut.

Close · Keyboard shortcuts · Quick actions · App · Vellam, home

Back to the map · Keyboard shortcuts (?) · Site · Menu · Vellam responder console

Leave the console · Single keys, so they work with one hand. They are off while you type. · Vellam · How it works · For responders

Flood preparedness and rescue for India. Tamil for flood. · Residents · Live map · Prepare · Storm replays

Emergency SOS · Community · Volunteer · Responder console · Emergency

Open-Meteo · OpenStreetMap · CARTO · osm-in/flood-map · Hugeicons

GitHub · VELLAM · Responder

### Landing View

[LandingView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/LandingView.tsx)

Each role's mascot takes the colour of the role's heading. The features, told as a storm unfolds: what Vellam does before the rain, during the flood and after.

Vellam in numbers · Tutorials · Velachery · next 48 h · Rescue queue · Waist deep · 4 people · water rising

Team on the way · boat 2, 15 min · Replay · Cyclone Michaung · New · Street-level flood outlooks for the next 48 hours, and a rescue line that keeps working when the network does not. · ahead, in six-hour windows

forecast runs behind every chance · ways an SOS gets out · Indian languages · Before the rain, during the flood, and after · One app for the whole storm: what is coming to your street, what to do about it, and how to get help.

Start where you are · Each role has its own space, with only the tasks that are theirs. · Learn it before you need it · Three steps for each task. Try them on a dry day. · An SOS that finds its own way out

Every urgent action, one key or one tap away · The red SOS button sits in the dock on every screen. The + button holds report water, check my spot and call 112. · What Vellam is, honestly · How it works · Check your street before the next rain

It takes a minute, and it works offline once opened.

### How View

[HowView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/HowView.tsx)

How Vellam reaches an answer, and where that answer should not be trusted.

How it works · This page is shown in English. · Explore the system architecture → · Factor · Counts when

Weight · A total of 0 or less is no exposure, 1 is some, 2 or more is high. · Water from beyond the street. · Two depths of answer. · Rain in 24 hours

No exposure · Some · High · Water somebody is standing in. · A photo with a report.

A reservoir letting go. · Vulnerable-person check-ins. · Flood memory. · Ward officer console. · Offline.

First value · What the data showed · Now · Where not to trust it · Vellam is not an official warning. Follow the India Meteorological Department and your local authority.

Open-Meteo · osm-in/flood-map · OpenStreetMap · Open-Meteo geocoding · clef-flash

Chennai Metro Water · Registry of Open Data on AWS · OpenFreeMap

### Architecture View

[ArchitectureView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/ArchitectureView.tsx)

Diagram size · Zoom out · Reset size · Zoom in · Trace a route or open the wiring designer

Offline SOS wiring designer (opens in a new tab) · System diagram. Select a component for details. · SOS and ward receipts via LoRa · Data · Assess

Records

### Language Menu

[LanguageMenu.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/LanguageMenu.tsx)

The language picker: a button and a list drawn by the page, so each language is shown in its own script at a readable size, which a browser's own list does not allow.

Language

### Mascot

[Mascot.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/Mascot.tsx)

The cloud mascot, drawn as vector art: the same body, glass highlight and faces as the DoodleByte mascot (rec-hack/apps/web/components/Mascot.tsx), so it stays sharp at any size and every face is a real expression, not a blurred picture. It is decoration beside text that says the same thing, so it is hidden from screen readers. The moods the pages ask for, each mapped to a face.


### Notch Card

[NotchCard.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/NotchCard.tsx)

A card whose top edge dips into a notch that cradles the mascot, with its content on a grid and one action centred at the bottom. Every card of this kind puts its link in the same place, styled the same way, so a page of them reads as one set.

## 48 · Finding a place and reading a map

Check two places with similar names. Deny location permission and use search instead. Test an unmapped point separately from an unavailable tile provider. A marker selects a coordinate. It cannot establish a safe path.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### Finder

[Finder.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/Finder.tsx)

The list of watched places never changes while the page is open, so it is fetched once and shared. Looks a name up among India's cities, towns and villages. The gazetteer behind it does not hold street names, which is why the page also offers the map and the phone's location.

Location is not available. Search for your place or tap the map. · Search any city, town or locality in India · Find your place · Finding you · Use my location

No place in India was found with that name.

### Map View

[MapView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/MapView.tsx)

Level chip with its icon, so a level never depends on colour alone. The live flood map, full screen: the city as coloured pins, a card for the place picked, and the places at risk in a row along the bottom, most urgent first. With a date it replays a past storm instead.

Search for a place · Search (/) · Where am I · Time and layers · Places at each level

Places, most at risk first · Search · Close · Region · Filter the places on the map

Water level · Water level, metres above sea level · Reading the forecast… · Every locality, the next 48 hours. · Find a place

Any street or town in India · Next 48 hours · Each place shows its worst level. Pick a six-hour window, or play them through. · See the next 48 hours here, and why. · Reading the ground…

Water

### City Map

[CityMap.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/CityMap.tsx)

A single place to centre on and mark, for the place page. Which six hour window to colour the localities by. Without it, their worst level.

Map · OpenStreetMap

### Flood Map

[FloodMap.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/FloodMap.tsx)

OpenFreeMap vector styles: open data, no key and no per-load billing, so a flood-day surge costs nothing. "bright" has the teal water and green parks that make a city readable at a glance; "dark" follows the dark theme. What the screen around the map may ask of it.

Flood risk map

## 49 · A street assessment and water reports

Read level, time window, causes and data quality together. Submit a fictional observation only in an isolated test. Compare missing optional photo evidence with a rejected or an accepted report. A release can change a downstream warning despite local conditions.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### Place View

[PlaceView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/PlaceView.tsx)

Shrinks a photo so its longer side is 1024 pixels and returns it as a JPEG data URL. The model reads at most about a megapixel, so sending more would only cost the resident data. A city on the national list names any spot this close to its centre.

How sure is this? · forecast runs · Vellam runs its rules on every run of the ECMWF ensemble forecast, each started from slightly different weather. The share of runs that reach a level is its chance. The level above comes from the main forecast. · Higher ground nearby · away

Back to the map · Checking · Now · Ground and water · Why

Report and alerts · You are offline. Showing the answer saved · Replay · Live forecast · Saved on this phone

Raised by neighbours' reports · Worst around · HIGH or worse · What to do · Send to my street group

Next 48 hours · 48 h from · Chance of HIGH · About this spot · Ground height

Nearest water · none within 1 km · no record here · Nearest street flooded in 2015 · Land draining here

Tide · Heavy rain at high tide · Counted (coastal) · Open the 3D street full width · The reasons below are shown in English.

How good has the forecast been here? · Each day, the rain forecast a day ahead for this spot against the rain that fell. · days · matched · more rain than forecast

less rain than forecast · No heavy rain fell here in this period, so the forecast has not been tested on the days that matter most. · Days of heavy rain or more · Date · Forecast

Fell · Is there water on your street now? · Thank you. Your neighbours can see it now. · The photo could not be checked just now. Your report was saved without it · The photo check sees water in your photo, so your report counts for more

The photo check does not see flood water in this photo, so this report will not raise the level · The photo check could not tell what the photo shows. Your report counts as an ordinary report · Add a photo (optional) · Photo ready. Now choose the depth. · That file could not be read as a photo.

Your report shows on the map for 48 hours. It stores the spot and the depth, nothing about you. · A photo is read once by a model, clef-flash on Cloudflare, to check that it shows water. The photo is not stored. · Reported by neighbours within 1.5 km · No reports near here in the last 48 hours. · mm / 6 h

### Reservoir Card

[ReservoirCard.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/ReservoirCard.tsx)

How full each reservoir is and how much it is letting go. A reservoir past the same thresholds the engine uses is marked, so the card and the assessment never disagree.

Reservoirs upstream · A release raises the river whether or not it is raining. Chennai Metro Water, as on · full · releasing · cusecs

cmwssb.tn.gov.in

## 50 · Planning, alerts and check-ins

Email delivery requires the external service. A check-in link must wait for user action because a mail scanner can fetch it. Try a missing token and a repeated action. Protect the contact information of the person receiving reminders.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### Prepare View

[PrepareView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/PrepareView.tsx)

What each level asks of a household, the numbers to call, and a way to be told.

Be ready before the water · What each level means and what to do when your street reaches it. · Saved on this phone · The last place you checked, its helplines and the nearest higher ground stay on this phone, so they still work when the network fails. · Open the saved answer

Helplines · Tap to call. Save them now, while the network works. · National Disaster Management Authority · Tamil Nadu State Disaster Management Authority

### Alerts Form

[AlertsForm.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/AlertsForm.tsx)

Subscribes to alerts for the city, or for one street when `street` is given.

Email address · Alert me

### Check In Form

[CheckInForm.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/CheckInForm.tsx)

Starts check-ins for a vulnerable person on this street. The link that marks them safe is shown once here and sent in every prompt. Nothing about the person is asked for.

Check on someone vulnerable · Do you look after an elderly, sick or disabled person on this street? When the street reaches HIGH, Vellam emails you to check they are safe. If nobody confirms within a few hours, your backup contact is told. Nothing about the person is stored. · Your email · Backup contact's email (optional) · Start check-ins

Keep this link. It marks the person safe or removes the check-in:

### Safe View

[SafeView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/SafeView.tsx)

Where a check-in prompt's link leads. Marking the person safe takes a press of the button, not just opening the page, because mail scanners open links in emails on their own.

This link is not complete. Open the link from the email again. · Is the person safe? · Confirm only after you have checked on them. Nobody else will be alerted for this storm. · They are safe · Remove this check-in

### Volunteer View

[VolunteerView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/VolunteerView.tsx)

The volunteer's area: watch over a vulnerable person, carry a radio for neighbours with no signal, and help someone send an SOS. Kept apart from the resident's map and from the responder console, so each person sees only the tasks that are theirs.

Watch over someone who cannot watch the forecast · Pick their street · Stand at their home and use your location, or open their street on the map and scroll to “Check-in”. · Give your email, and a backup · Nothing about the person is stored: only the street and your contacts.

Answer when asked · When the street reaches HIGH you get an email with a “safe” link. No answer in two hours, and your backup is told. · Pair the radio with the Meshtastic app and join your ward's channel. · In Vellam's SOS screen, “Send with radio app” passes the SOS code to Meshtastic. · The gateway answers on the radio, and later with the rescue team's note.

responder console

## 51 · Storm playback and 3D inspection

Inspect the selected date before comparing screens. The replay page bundles summary data for Michaung, Fengal and October 2024. A prepared summary and an on-demand calculation can refer to different inputs. A terrain overlay is an illustration of model behaviour.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### Replay View

[ReplayView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/ReplayView.tsx)

The storms that can be replayed, and a plain account of what the main replay shows.

Replay a past storm · What Vellam would have said, given the rain that fell that day. This tests how it judges a place, not the forecast. · Open the map · What the Michaung replay proves, and what it does not · This page is shown in English.

What this measures.

### Terrain View

[TerrainView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/TerrainView.tsx)

A street in three dimensions: real ground heights and buildings, the streets that flooded in 2015, neighbours' reports, and a slider that floods everything below a chosen height. The slider is geometry only. It answers "is my street lower than the ones around it?" and nothing about how deep water will actually get, and the page says so. Height tiles are read at this zoom, where one pixel is about nine metres of ground.

This spot · Below the chosen water height · Raise the water · off · of this view would be under.

This shows where water standing at one level could reach, spreading only from mapped rivers, lakes, canals and the sea. It is not a forecast: drains, walls and pumps are not modelled, and heights come from a satellite survey about 30 m across that includes rooftops. · Ground height · Heights are stretched · Where to move a vehicle · Roads within 1.2 km that are at least 2 m higher than this spot and clear of streets that flooded in 2015.

Checking · No clearly higher road was found within 1.2 km. · away · higher · Directions

These come from satellite height data, which can mistake a flyover or a rooftop for ground. Look at the place before you rely on it. · Back to the answer · This street in 3D · Real ground heights and buildings. Blue dots are streets residents marked as flooded in December 2015. · Three dimensional map

## 52 · Resident emergency controls

The connected form derives priority from reported facts. Check validation, a changed water level, an unavailable location fix, a failed send and the stored request. The web view polls at a nominal 20-second interval. The offline practice ticket uses a different interface.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### Sos View

[SosView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/SosView.tsx)

The SOS screen. It asks for facts, never for a priority: the priority it shows is computed from them by the same function the server uses. The request is saved on this device before anything else, sent when any network works, and can go by SMS or over a LoRa radio when none does. All three carry the same id, so rescuers see it once. Ways to send a request when there is no data connection.

SOS code · Water depth · Need rescue now? · How deep is the water where you are? · Who is with you?

Right now · Rescuers see your location, depth and who is with you. No name is sent. · There is no connection to Vellam. Your request will go by itself when the network returns. Send it another way now: · Your requests

## 53 · Ward operations and rescue queue

Inspect the age and geographic scope of the queue before interpreting empty results. Confirm who is authorized to change a case. Keep unacknowledged requests visible during a handover. A local drill status does not automatically update this connected view.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### Ward View

[WardView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/WardView.tsx)

One job per tab. Dispatch first: assigning teams is where lives are. Central Chennai, where the console opens until the officer picks their own zone.

Location is not available. Search for your place or tap the map. · Most likely to flood in the next 12 hours · No place in the city has a chance of HIGH in the next 12 hours. · Chance of HIGH · Next 48 hours

Water reported now, by street · No water reported in this zone in the last 48 hours. · Vulnerable people to check · check-ins in this zone are waiting for a storm · Nobody in this zone is waiting on a check-in.

Desilting priority · Streets ranked by repeated flooding reported by residents, flooding in 2015, and the lasting features of the place: low ground, nearby water and land draining towards it. · Now · Console · Vellam · Responder

Ward and rescue console · The key stays in this browser tab only and is sent in a header, never in the address. · Zone centre · Radius · Waiting for a team

P1 waiting · life-threatening · Teams in the field · Mesh gateways online · LoRa radio coverage

Place · mm / 24 h · Deepest · Reports · Latest

Where · State · Since · Street · Why

Score

### Rescue Queue

[RescueQueue.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/RescueQueue.tsx)

How often the queue refreshes while the console is open. A rescue queue must not go stale on screen. Rescue is coordinated across the city, not the ward zone: a boat team two wards away may be the nearest. Requests are listed city-wide by priority, each with its distance from the zone centre.

Acknowledge · Team on the way · Rescued · Close · Rescue requests

people · vulnerable · SOS requests from residents, by priority and then by how long they have waited. They arrive from the app, by SMS, or over the LoRa mesh from places with no phone signal. · No open rescue requests in this area. · waiting

Note for the sender · LoRa mesh gateways · Radio gateways that carry SOS requests from places with no phone network. A gateway reports every minute. · No gateway has reported yet. · Online

Offline · Signal at the gateway that heard it

## 54 · Dispatch and field team handover

Check the shared team link on a second device. Distinguish suggested stops, a location fix, a saved update waiting to sync and a server-accepted update. A route cannot establish that floodwater is passable.

**Screen reference.** Selected prompts, controls and results below include conditional states. Braces identify values supplied at runtime.

### Dispatch

[Dispatch.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/Dispatch.tsx)

The share panel for a job just assigned: the plain-text message and the ways to send it. Dispatch: open requests grouped into one job per team, most urgent first. The officer names a team and assigns a group. The senders hear the team is coming and the team gets a link with the whole job.

Team name, such as NDRF boat 2 · Team name · Dispatch · No open request is waiting for a team. · Teams in the field

Every team sent, with the requests it still has open. Requests it marks rescued leave the queue. · No team has been sent yet. · Team · Assigned · Open requests

People

### Team View

[TeamView.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/views/TeamView.tsx)

What a rescue team sees when it opens the link the ward shared. Everything here comes from the link, and the phone's GPS works without a network, so once Vellam has been opened on the phone the page needs no connection: distances, directions and the list all work. Status updates go to the server when there is a network and wait on the phone when not. Compass bearing in degrees from one point to another.

Stops around you · Show the stops as · VELLAM · RESCUE TEAM · This link is incomplete. Ask the ward officer to send it again. · Team

Stops · People · Updates waiting · The radar needs your position. · The street map needs a network. The radar and the list work without one.

### Team Map

[TeamMap.tsx](https://github.com/gowtham472/vellam/blob/432069e/web/src/components/TeamMap.tsx)

The team's own GPS position, when the phone has one. Every stop in the job, in the order the ward gave it.

Map of the route

## 55 · Decision functions and incident scoring

**Implementation reference.** Linked modules, entry points and selected developer notes from the inspected revision. Earlier examples explain the original design decisions.

### assess.ts

[assess.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/assess.ts) · `levelFor` · `assess` · `assessmentReasons` · `addHours` · `formatHour`

The thresholds below are judgements, not published standards. They are named constants so the backtest in `engine/scripts/backtest.ts` measures exactly these values, and so anyone who disagrees can change one number and rerun it. The two flood-history distances were set by measurement: 60 m reaches 25% of random points in the core city and 200 m reaches 62%, whereas the first values tried, 150 m and 400 m, reached 52% and 79% and so marked most of Chennai. The two height differences are large on purpose. The elevation model is a 90 m grid of the surface, rooftops included, so differences of a few metres in a built-up area are noise. A first version using 2 m and 3 m described Velachery as raised ground.

IMD's lower bound for very heavy rain, reused as the point where ground counts as soaked. The heavy rain bound, 64.5 mm, was tried first: replaying 15 October 2024 it marked every locality as soaked after one wet day and rated 47 of 65 HIGH.

Rain in three hours at which street drains are taken to overflow whatever the day's total. A judgement, like the other thresholds: 50 mm in three hours is well past what city storm drains are generally built to carry. A window with such a burst counts as heavy rain at least. Change it here and rerun the backtest.

The version of these rules. It changes with any threshold, weight or table, and every assessment records it, so a result can be traced to the rules that made it. Each change is an entry in docs/accuracy/decision-log.md.

How rain and place combine. Rows are IMD's 24 hour rain classes. Columns are how exposed the place is. Rain alone can raise the level, the place alone cannot: a low street under a dry sky is not at risk today.

### catchment.ts

[catchment.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/catchment.ts) · `catchmentGrid` · `fillHollows` · `drainage` · `traceCatchment` · `millionLitres`

The land that drains towards a place, traced from ground heights. Heights are sampled on a square grid centred on the place, and each sample drains to its steepest lower neighbour (the D8 method). Every sample whose path runs into the block of nine samples around the place counts towards its catchment. Hollows are filled to their spill height first (priority-flood with a millimetre gradient, Barnes, Lehman and Mulla 2014), and water is routed over the filled surface. A shallow hollow is noise in the elevation model, which includes rooftops, so water crosses it. A deep hollow is a real depression: water stops there, since that is where floods collect. The block, not the single centre sample, is the target because the samples are 300 m apart on an elevation model of the surface, rooftops included: one sample can be a roof that water runs off, while the streets around it collect.

Upstream land that counts as a factor. The block itself is 0.81 km², so this asks for about as much land again draining into it. Traced over Chennai's 65 localities, 1.5 km² is reached by 21, among them Velachery, Manali, and Perumbakkam and Thoraipakkam on the edge of the Pallikaranai marsh; 2 km² was reached by only 10 and left out Velachery, one of the most flooded parts of the city. Like every threshold in the rules it is a judgement, named so it can be changed and the backtest rerun.

A hollow no deeper than this is treated as noise and crossed. A deeper one holds water.

The sample points, row by row from the north-west corner.

A binary min-heap of cell indices ordered by height.

### dispatch.ts

[dispatch.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/dispatch.ts) · `groupRequests`

Groups open rescue requests so one team can take several at once. When requests arrive faster than teams can be sent, a ward officer should not assign them one by one. Requests close together become one job, as long as the people in it fit one team's trip. Groups are formed most urgent first: each group starts from the most urgent, longest-waiting request not yet grouped, so grouping never makes a P1 wait behind a P3. Both limits are judgements, named so they can be changed per ward and per kind of team.

Requests this close to the group's first request join it: a few minutes by boat or on foot in water.

People one team can take out in one trip, roughly an inflatable rescue boat with its crew.

Stable while its first request is unassigned: `G-` and that request's id.

The most urgent priority in the group.

### geo.ts

[geo.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/geo.ts) · `distanceMetres` · `ringAround` · `median`

Distance in metres between two points. Uses a flat approximation, which is accurate to well under a metre at the few-kilometre scale this project measures.

`count` points evenly spaced on a circle of `radiusMetres` around `centre`.

### guidance.ts

[guidance.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/guidance.ts) · `guidanceFor`

Where the number answers. A city's own line is offered only inside that city.

112 is the national emergency number and 1078 the National Disaster Management Authority's control room. 1070 reaches the state control room in most states. 1913 is the Greater Chennai Corporation, from the Tamil Nadu disaster telephone directory.

What to do at each level. The steps follow the National Disaster Management Authority's flood guidance, ordered so the ones that take longest come first: a vehicle has to be moved before the street floods, a phone can be charged later. The interface translates these by position, so a step added here needs a line in each language file.

### inundation.ts

[inundation.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/inundation.ts) · `reachLevels` · `shareFlooded`

Where standing water can reach, on a grid of ground heights. Painting every cell below a water level blue (a "bathtub") floods sealed hollows that no water can get into, and so shows streets under water that stay dry. Water spreads from water: a cell floods at a level only if a path of cells all at or below that level joins it to a source (a river, lake, canal or the sea). `reachLevels` finds, for every cell, the lowest level at which that happens: the height of the highest point on the best path from any source, a minimax path. It is the priority-flood algorithm (Barnes, Lehman and Mulla, 2014, "Priority-flood: an optimal depression-filling and watershed-labeling algorithm", Computers & Geosciences 62), run outward from the water instead of inward from the edge: each cell is settled once, in order of level, with a binary heap, so the whole grid costs O(n log n). A level slider is then only a comparison per cell.

A binary min-heap of cells ordered by level.

Removes the lowest cell. Its level is read first with `peekLevel`.

The lowest water level, in the units of `heights`, at which each cell is joined to a source by water. Cells that no source can reach are `Infinity`. `sources` marks source cells with 1. Water moves between the four cells sharing an edge: diagonal leaks through the corner where two buildings meet would flood streets that are shut off.

The share of cells under water at `level`, given their reach levels.

### outlook.ts

[outlook.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/outlook.ts) · `memberSeries` · `outlookFrom` · `chanceWithin` · `withOutlook`

One rain series per ensemble member: the rain already fallen, which every member shares, followed by that member's forecast. A member that does not cover the 48 hours ahead is left out rather than padded with dry hours.

The share of members reaching each level, window by window and over the whole period.

The chance of HIGH or worse in the first `hours` of the outlook.

Attaches the outlook and says what it means beside the forecast's own reasons. The level stays the one the main forecast gives: the ensemble says how sure that is, it does not overrule it.

### rain.ts

[rain.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/rain.ts) · `classifyDailyRain` · `describeRainClass` · `rankOfRainClass` · `rainBefore` · `burstWithin` · `roundMm`

IMD's classes for rain over 24 hours. Its bulletins leave 0.1 mm gaps between classes because gauges report to one decimal. A computed sum can land in a gap, so each class here starts at its published lower bound and runs up to the next.

Rain in the `hours` hours that end just before `endIndex`. Hours before the series count as dry.

The most rain in any `hours` consecutive hours that end inside `[startIndex, endIndex)`. Hours before the series count as dry. Urban drains fail on bursts, not daily totals, so this is read next to the 24 hour class.

### reports.ts

[reports.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/reports.ts) · `photoVerdict` · `reportFloor` · `applyReports`

A neighbour's report, placed relative to the spot being assessed.

Only reports this close and this recent speak for the street. Further away, or older, they still show on the map but no longer change the answer.

How sure the model must be before its reading of a photo changes anything. Between the two, the photo is ignored and the report counts as any other.

A report of water whose own photo shows none is set aside.

Knee deep or more, said by the resident and seen in their photo by the model.

### reservoirs.ts

[reservoirs.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/reservoirs.ts) · `reservoirFactor` · `reservoirFloor`

One reservoir on one morning, as Chennai Metro Water publishes it.

Cubic feet per second. Null where the bulletin leaves the cell blank.

The date the readings are for, `YYYY-MM-DD`.

The reservoirs whose surplus runs through the city, and the river each empties into. Puzhal and Cholavaram also spill, but their channels are not named in the water map, so they are shown to the visitor and left out of the assessment.

These four numbers are judgements. The record gives them their scale: on 2 December 2015 Chembarambakkam was 93% full and releasing 29,000 cusecs into the Adyar, and on 4 December 2023 it was 81% full and releasing 3,279.

### sos-code.ts

[sos-code.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/sos-code.ts) · `formatSosCode` · `parseSosCode`

A whole SOS in one SMS, for when mobile data is gone but texts still go through, and for packets relayed phone to phone. The same text travels every channel, so a request that arrives twice, once by SMS and once relayed, is recognised by its id and counted once. VL1 #k3f9a2c1 13.04180,80.23410 D3 P5 C1 E2 X0 FMR B23 - `VL1` format and version - `#k3f9a2c1` the id the phone made for this request, 8 to 36 letters, digits or dashes - `lat,lon` to five decimals, about a metre - `D0`..`D5` depth: none, ankle, knee, waist, chest, roof - `P` `C` `E` `X` people, children, elderly, disabled - `F` flags: M medical, I injured, R rising, U can move up; `F-` for none - `B` battery percent, optional Under 70 characters, so it fits one SMS even in a 7-bit alphabet with room to spare. The Android app implements the same format; `docs/production-architecture.md` is the reference.

Reads an SOS code out of a message. Text around it is ignored, because SMS apps and relays sometimes add a prefix. Returns a reason instead of throwing, as a gateway must answer every message.

### tide.ts

[tide.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/tide.ts) · `highTideMark` · `highestSea`

Tide lock. Rivers and storm drains in a coastal city empty into the sea, and at high tide the sea stands higher than their outfalls, so the same rain floods more. When heavy rain meets high tide, the window counts one more exposure factor.

Ground at or below this height, near the sea, counts as tidal. Heights include rooftops.

High tide is the top third of the forecast range. Tides on India's east coast range less than a metre, so a fixed height would mean nothing from one coast to the other.

The sea level above which the tide counts as high, or undefined with no usable range.

The highest sea level forecast in the hours from `start` up to `end`.

### triage.ts

[triage.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/triage.ts) · `triage` · `readSosFacts` · `canMove`

Rescue triage for an SOS. People in danger describe facts, never a priority: asked to pick one, everyone picks the worst, and the rescue queue stops meaning anything. The priority is computed here from those facts, on the server, the same way for every request. The scale is deliberately not LOW / WATCH / HIGH / SEVERE. Those describe a forecast for a place. This describes people who need help now, and a rescuer must never confuse the two. The weights are judgements made to be read and argued with. Every point added is named in `reasons`, so a ward officer can see why a request sits where it does.

How deep the water is where the people are. Deeper than the report scale, to tell when people are cut off.

Everyone at the place, the sender included.

Someone needs medicine, oxygen, dialysis or other care that cannot wait, or is pregnant.

They can reach an upper floor or a roof.

### types.ts

[types.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/types.ts)

One hour of rain. `time` is local Chennai time, `YYYY-MM-DDTHH:00`, at the start of the hour.

The India Meteorological Department's names for rain measured over 24 hours.

Where a fact came from, so a reader can tell a measurement from a forecast from a judgement.

Ground heights around a place, in metres above sea level.

Heights sampled on a circle of about one kilometre around the place.

### verify.ts

[verify.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/verify.ts) · `checkForecast` · `dailyChecks` · `summarize`

One hour with the rain that fell and the rain forecast for that hour one day earlier.

Compares the day-ahead forecast with what fell, one calendar day at a time. A forecast counts as matched when both land in the same IMD rain class, because the class is what decides the risk level. Being 3 mm out inside a class changes nothing a resident does.

Groups hours into days and checks each day that has all 24 hours of both series.

Days on which heavy rain or more actually fell, and how many of those were forecast as such.

### water.ts

[water.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/core/water.ts) · `isInsideMap` · `nearestWater` · `atHistoryBoundary` · `historyBoundaryHits` · `nearestFloodedStreet` · `nearestNamedWater`

Lakes, wetlands, rivers and canals as points sampled along each feature, produced by `scripts/fetch-water.py` from OpenStreetMap. Each point is `[lat, lon, index into names, index into kinds]`.

The closest mapped water to a place, or undefined when the map has no water at all.

Streets residents marked as flooded in December 2015, as `[lat, lon]` points along each street.

How many surrounding points meet the same history rule? Never count missing map data as support.

Metres to the nearest street marked as flooded, or undefined when none lies within a kilometre.

## 56 · External readers and service resilience

**Implementation reference.** Linked modules, entry points and selected developer notes from the inspected revision. Earlier examples explain the original design decisions.

### clef.ts

[clef.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/sources/clef.ts) · `parsePhotoJudgement` · `fetchPhotoJudgement`

Asks Cloudflare's clef-flash what a resident's photo shows. clef is a decision model: it is given typed questions and returns a probability for each allowed answer, not prose, so its output can be held to a threshold like any other measurement. This is the one call in Vellam that leaves AWS, and the one place a model is used. It judges a photo. It does not set a flood level. The rules in `core` do that with the verdict as one more piece of evidence.

Probability that the photo shows flood water, from 0 to 1.

The depth the model thinks most likely.

Reads the two answers. Cloudflare's REST API wraps a model's output in `result`, while the model's own schema describes the output unwrapped, so both shapes are accepted.

### open-meteo.ts

[open-meteo.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/sources/open-meteo.ts) · `fillGaps` · `fetchForecast` · `fetchReplay` · `fetchTerrain` · `fetchEnsemble` · `fetchSeaLevel` · `fetchForecastHistory` · `chennaiHour` · `shiftDate`

Rain and terrain from Open-Meteo (https://open-meteo.com), which serves weather model output and the Copernicus 90 m elevation model without an API key.

Open-Meteo's free tier refuses too many requests at once and more than a set number a minute. Every call goes through one queue: at most MAX_IN_FLIGHT at a time, started at least SPACING_MS apart, about 400 a minute. A city snapshot then takes a little longer instead of failing half its places.

Open-Meteo now and then answers that it is overloaded or busy, or times out. Those clear within seconds, so the request is tried up to three times. Its per-minute limit is not retried: waiting it out would take longer than a caller should, and the pipeline falls back to the last forecast instead.

Index of the hour the assessment starts from.

The rain model, named rather than left to the provider's default, so every answer can say which model it rests on and a replay can be reproduced (docs/accuracy/decision-log.md, D-001). ECMWF IFS HRES at about 9 km is what Open-Meteo's default already resolves to over India (checked by matching grid cells on 2026-12-06). Asking for it by name makes that a decision instead of an accident.

### overpass.ts

[overpass.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/sources/overpass.ts) · `parseNearbyWater` · `fetchNearbyWater`

Water near a place, read from OpenStreetMap through the Overpass API. Chennai has a water map bundled with the engine. This is how every other place in India gets one, a kilometre at a time, when somebody asks about it. The public Overpass servers queue requests: the same query has answered in under two seconds and, minutes later, not at all. The request is given five seconds and then abandoned, so a slow map never costs a visitor the forecast.

Turns an Overpass answer into the same shape as the bundled Chennai water map.

### reservoirs.ts

[reservoirs.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/sources/reservoirs.ts) · `parseReservoirPage` · `fetchReservoirs`

Reservoir levels from Chennai Metropolitan Water Supply and Sewerage Board, which publishes one table a day and keeps the earlier ones. The page is HTML with no API, so the table is read by position: name, full level, capacity, level, storage, percent, inflow, outflow.

Reads the bulletin's date and its rows. Throws when the page no longer looks like the bulletin.

Today's bulletin, or the one for `date` (`YYYY-MM-DD`).

### resilience.ts

[resilience.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/sources/resilience.ts) · `SourceUnavailableError` · `CircuitBreaker` · `guarded`

Guards for calls to services Vellam does not run. Each source already retries brief failures itself. A breaker adds the other half: once a source has failed several times in a row it is taken to be down, and calls fail at once for a cooling-off period instead of each one waiting through its own timeouts and retries. During an outage that is the difference between a city snapshot that finishes in seconds with every place marked stale, and one that times out with nothing. State lives in the function instance, which is what matters: a Lambda instance serving many requests, or a batch job asking about hundreds of places, learns of an outage once.

Consecutive failures that open the breaker.

How long it stays open before one trial call is let through.

Wraps a source function so every call goes through the breaker.

### terrain-tiles.ts

[terrain-tiles.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/sources/terrain-tiles.ts) · `decodePng` · `heightsAt` · `percentile` · `cellHeights` · `fetchCatchment`

Ground heights from Terrain Tiles on the Registry of Open Data on AWS (https://registry.opendata.aws/terrain-tiles/), the same tiles the 3D street view draws. Each tile is a PNG whose colours encode height ("terrarium" encoding). They are served from S3 with no key and no rate limit, which a grid of hundreds of samples per place needs.

Zoom 12: about 38 m per pixel in south India, finer than the 300 m sample spacing.

Red, green and blue for each pixel, row by row.

A minimal PNG reader for the tiles: 8-bit truecolour, truecolour with alpha, or palette, not interlaced. That covers what the tile set serves. Anything else is refused.

Position of a point in the world's pixel grid at the tile zoom (Web Mercator).

## 57 · Assessment, batching and scheduling

**Implementation reference.** Linked modules, entry points and selected developer notes from the inspected revision. Earlier examples explain the original design decisions.

### assess-place.ts

[assess-place.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/assess-place.ts) · `assessPlace`

The assessment pipeline for one place: 1. context terrain, water, history, reservoir, catchment, tide (pipeline/context.ts) 2. rain forecast with stale fallback, or the record (pipeline/rain.ts) 3. rules the deterministic rules in core/assess.ts 4. ensemble the same rules on every ensemble member, for chances (optional) 5. quality what was stale or missing, attached to the answer 6. record the provenance (rain model and cell, elevation model, rules version) on the answer, and one line in the decision log 7. cache kept for the hour, but only when nothing was degraded Stages 1, 2 and the ensemble fetch run in parallel. Resident reports are applied after the cache, per view, in features/place.ts, so a report shows the moment it is sent.

The elevation behind every terrain factor. A surface model: in built-up areas it measures rooftops as well as ground, which is why the height thresholds are large (core/assess.ts).

Assesses a place from the live forecast, or from the historical record when `date` is given. Live assessments are reused within the hour, because the forecast they rest on does not change more often than that.

### context.ts

[context.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/context.ts) · `reservoirsFor` · `terrainFor` · `catchmentFor` · `gatherContext`

Stage 1 of an assessment: everything about a place except the rain. Most of it never changes (terrain, catchment, water nearby) and is fetched once per place and kept for good. The reservoir bulletin changes daily and the sea level hourly. Each part has its own failure rule: | Part | Source | Kept | On failure | |--------------|-------------------------------|---------------------|---------------------------------| | terrain | Open-Meteo elevation | forever | the assessment fails | | catchment | AWS terrain tiles | forever | left out, named in quality | | water | bundled map / Overpass | forever when found | left out, named in quality | | reservoir | WRD bulletin | 6 h live, past kept | left out, named in quality | | sea level | Open-Meteo marine | not kept | left out, named in quality |

A past date for a replay. Absent for the live forecast.

False when many places are assessed in a row: only water earlier lookups found is used.

Sea level already fetched for the area, null for none. The grid fetches it once per weather cell instead of once per place. Absent, it is fetched here when the place is low.

The reservoir bulletin for the live forecast, or for a replay that starts on `date`. A replay covers 48 hours and already uses the rain recorded through them, so it reads the bulletin from the morning inside that period, the day after it starts. In December 2015 the record rain fell on the 1st and the 29,000 cusec release is in the bulletin of the 2nd. Reading the bulletin of the 1st would show a reservoir that had not opened yet.

### grid.ts

[grid.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/grid.ts) · `gridPoints` · `buildGrid`

The hourly grid job, the read path built for a flood-day surge. Assessing a place on request costs a weather call, so a city opening the app at once would exhaust both the API's rate limit and the weather source's. The grid turns that around: one job assesses a regular grid over the city every hour and stores the result as one document, which the API serves with cache headers so a CDN answers almost every read. A request for a single street still gets the full assessment with evidence. Pipeline per run: 1. lay out cells `stepDegrees` apart over the bounds 2. group cells by weather-model cell (`WEATHER_CELL_DEGREES`) and fetch rain once per group (with the stale fallback of pipeline/rain.ts), plus the sea level once per group 3. per cell, gather context (cached forever after the first run) and run the rules 4. store the grid. Cells whose terrain is not fetched yet are counted as pending The first runs fetch terrain for every cell. `newPlacesPerRun` caps that work so a run fits the function's time limit. The grid fills over the first few hours and is complete from then on.

Greater Chennai Corporation and its edges.

About the resolution of the weather models behind the forecast.

### imd.ts

[imd.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/imd.ts) · `adjustReplay`



### optional.ts

[optional.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/optional.ts) · `MissingInputs` · `optional`

Collects the names of optional inputs whose sources failed while one answer was put together, so the answer can say what it rests on.

Runs a source the answer can do without. A failure is logged, noted in `missing`, and leaves that part out, so a slow ensemble or marine forecast never costs a resident the whole answer.

### rain.ts

[rain.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/rain.ts) · `liveRain` · `replayRain`

Stage 2 of an assessment: the rain. Live, it is the forecast with three days already fallen in front of it. For a replay, the historical record laid out the same way. The forecast is the one input an assessment cannot do without, so it alone has a fallback. Every successful fetch is kept per place. When the source is down, the last one is used for up to `STALE_FORECAST_HOURS`, and the answer is marked stale with the time it was fetched. Past that, a forecast is too old to act on and the request fails.

Set when the forecast is a kept one because the source failed.

### snapshot.ts

[snapshot.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/pipeline/snapshot.ts) · `buildSnapshot` · `citySnapshot`

The scheduled city job: assess every listed locality, store the snapshot the map opens with, alert subscribers when risk first appears, and check watched streets.

Assesses every listed locality and stores the result, so the map opens without the browser asking for sixty places one by one. Run on a schedule for the live forecast and once per past storm for a replay. An alert goes out only when a live snapshot has places at HIGH or above and the one before it had none, so subscribers hear when a threat appears, not every three hours while it lasts.

Assesses each watched street and tells the people watching it when it first reaches HIGH or SEVERE. A street that fails to assess is skipped until the next run.

## 58 · Use cases and storage boundaries

**Implementation reference.** Linked modules, entry points and selected developer notes from the inspected revision. Earlier examples explain the original design decisions.

### alerts.ts

[alerts.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/alerts.ts) · `subscribe`

Email alerts for the city, or for one street.

### checkins.ts

[checkins.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/checkins.ts) · `volunteerTopic` · `backupTopic` · `createCheckIn` · `markSafe` · `removeCheckIn` · `nextState` · `checkOnPeople`

Vulnerable-person check-ins. A family member or volunteer names the street where an elderly, sick or disabled person lives, an email address for themselves and, optionally, one for a backup contact. Nothing about the person is stored. Every three hours the street is assessed. When it first reaches HIGH the volunteer is asked to confirm the person is safe. If nobody confirms by the next run, the backup contact is told. When the risk passes the check-in resets and waits for the next storm.

A prompt left unanswered this long is escalated. The job runs every three hours, so in practice at the next run.

Whoever holds this can mark the person safe or remove the check-in. It is shown once and sent in every prompt.

What one run does with one check-in, given the street's level now.

Runs after every live snapshot. A street that fails to assess is left as it was until the next run.

### mesh.ts

[mesh.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/mesh.ts) · `meshText` · `statusText` · `relayFromMesh` · `gatewayHeartbeat` · `listGateways`

The LoRa mesh: SOS requests from places with no cellular network at all. A resident with a Meshtastic radio (paired to their phone, or a handheld with a keyboard) sends the same `VL1` code the SMS path uses. The mesh carries it node to node, kilometres per hop, until a gateway hears it: a Meshtastic node attached to a small computer with internet (gateway/). The gateway posts it here, then sends the sender an acknowledgement over the radio. The path also runs back. Each heartbeat from a gateway returns the status changes of the requests it relayed (acknowledged, team en route, rescued, and the rescuer's note), and the gateway sends each to the node that asked for help. Someone with no phone signal learns that a boat is coming. Gateways share one key today, named by `gatewayId`. Per-gateway keys belong with the per-person accounts in docs/production-architecture.md, "Identity and privacy".

A gateway that has not reported for this long is shown as offline. Gateways report every minute.

A LoRa text message carries at most about 230 bytes. Replies are kept under this so they are never split or cut by the radio.

Text for the gateway to send back to the node over the radio.

Keeps text to what one radio message carries, in plain ASCII so every device shows it.

### place.ts

[place.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/place.ts) · `viewPlace` · `trackRecord`

What a resident sees for one place: the assessment with neighbours' reports applied, guidance and helplines.

Everything the dashboard shows for one place.

How the day-ahead rain forecast for this place compared with what fell, day by day.

### reports.ts

[reports.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/reports.ts) · `reportsAround` · `createReport`

Residents' reports of water in their street, with an optional photo a model checks.

About 1.5 MB of image once decoded. The page shrinks a photo well below this before sending.

Reads an optional photo sent as a data URL, the form a browser produces.

A report is worth keeping even when its photo cannot be checked, so a failure here leaves the report without a verdict and does not fail the request.

Stores what a resident sees outside. A report carries a place, a depth and a time, and nothing that identifies the person, so there is no free text to moderate or to leak. The photo, when one is sent, is passed to the model and then dropped. Only the verdict is stored with the report.

### sos.ts

[sos.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/sos.ts) · `upsert` · `createSos` · `receiveSms` · `sosReceipt` · `cancelSos` · `sosQueue` · `updateSosStatus` · `sosGroups` · `assignTeam`

SOS requests from people already in water, and the queue rescuers work from. A request carries facts, not a priority (see core/triage.ts). It arrives by whichever channel still works: the app online, an SMS through the gateway, or relayed by another phone. All three carry the id the sender's phone made, so the second copy of a request is recognised and does nothing. What is kept: the place, the counts and flags, and a phone number only when the sender texted or gave one. No names. Requests expire from storage 7 days after the last change. The rescuer queue shows phone numbers and the homes of vulnerable people, so it sits behind the ward key today and must move to per-person accounts before production (docs/production-architecture.md, "Identity").

What the sender's app sees about its own request.

Returned only when the request is created, to the phone that created it.

What proves a copy comes from the original sender: the app's token, the SMS number, or the mesh node.

Creates the request, or updates it when the caller proves it is the sender. A copy without proof, such as a retry or a relayed packet, changes nothing and gets the current receipt back.

### ward-key.ts

[ward-key.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/ward-key.ts) · `requireWardKey`

Check-ins carry the street of a vulnerable person, so the ward console asks for an access key. It is compared in constant time, so it cannot be guessed a character at a time.

### ward.ts

[ward.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/features/ward.ts) · `clusterReports` · `memoryPriority` · `wardView`

The ward officer console: what ward and municipal staff need to send pumps, teams and volunteers to the right streets. It lists residents' reports grouped by street, the places most likely to flood in the next 12 hours, check-ins waiting on someone, and a desilting list that ranks streets by how often and how badly they have flooded. Check-ins carry the street of a vulnerable person, so the console asks for an access key (see `ward-key.ts`).

Reports this close together are taken to be about the same street.

Places on the city map and streets in the flood record are ranked across a whole city.

Reports whose photo a model judged to show water.

Groups reports into streets: each joins the first group whose centre is within 150 m.

## 59 · API construction and persistence

**Implementation reference.** Linked modules, entry points and selected developer notes from the inspected revision. Earlier examples explain the original design decisions.

### dependencies.ts

[dependencies.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/dependencies.ts) · `awsDependencies`

Reads the Cloudflare account and token from Parameter Store on first use and keeps them for the life of the function instance. A failed read is not kept, so a parameter added later is picked up without a redeploy.

Reads the ward console's access key from Parameter Store, kept for the life of the instance. A missing parameter means the console is not set up, which it then says.

The dependencies every Lambda function runs with: DynamoDB, SNS and the live sources.

### handlers / api.ts

[api.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/handlers/api.ts) · `handler`



### handlers / grid.ts

[grid.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/handlers/grid.ts) · `handler`

Invoked hourly by EventBridge Scheduler. Each weather area is one Open-Meteo call, and a cell seen for the first time costs one terrain call, so the short pause keeps a run under the per-minute limit; `NEW_PLACES_PER_RUN` keeps the first runs inside the time limit.

### handlers / snapshot.ts

[snapshot.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/handlers/snapshot.ts) · `handler`

Open-Meteo counts requests per minute. A snapshot asks about every locality in a row, so it waits between them. The first run also fetches each place's terrain, which later runs read from DynamoDB.

Invoked by EventBridge Scheduler with no input to refresh the live snapshot, or by hand with `{ "date": "2023-12-04" }` to store the replay of a past storm.

### http.ts

[http.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/http.ts) · `HttpError` · `readPoint` · `readDate` · `fieldsOf`

A failure the caller caused or should know about, with the status and message to send back.

Reads `lat` and `lon` and rejects anything that is not a place in India.

### repository.ts

[repository.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/repository.ts) · `placeKey` · `reportCellsAround` · `rememberFlooding` · `MemoryRepository` · `DynamoRepository`

How long a resident's report stays on the map. Floodwater in a street is news for hours, not days.

A kept forecast is useful as a fallback for half a day. The item lives a little longer.

An SOS is kept a week after its last change, for follow-up and review, then removed.

Ground heights never change, so they are kept for good and fetched once per place.

The nearest water found for a place outside Chennai: null when none is within reach, undefined when never looked up.

### router.ts

[router.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/router.ts) · `routeRequest`

Extra response headers, such as caching for the grid.

Responses a CDN may keep. The grid changes hourly and the snapshot every three hours. Five minutes keeps a city-wide surge off the API while a new grid still shows promptly.

Maps a request to a feature and turns failures into responses a browser can show.

### secrets.ts

[secrets.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/secrets.ts) · `sameSecret`

Compares secrets in constant time, so they cannot be guessed a character at a time. Kept apart from api/http.ts, which the web app reaches through shared types and which must therefore not depend on Node.

### service.ts

[service.ts](https://github.com/gowtham472/vellam/blob/432069e/engine/src/api/service.ts)

The engine's public surface, in one place for the web app, the scripts and the tests. Nothing is implemented here. Each export lives in its layer: core/ pure rules: no I/O, no clock, deterministic, unit tested sources/ adapters for services Vellam does not run, plus the circuit breaker pipeline/ staged jobs that combine sources and rules: one place, the city snapshot, the grid features/ what users do: view a place, report water, subscribe, check-ins, SOS, ward console api/ HTTP: input readers, routing, the repository, production wiring ports.ts the interface between them, so every adapter can be swapped

## 60 · Native Android components

**Implementation reference.** Linked modules, entry points and selected developer notes from the inspected revision. Earlier examples explain the original design decisions.

### core / SosCode.kt

[SosCode.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/core/SosCode.kt) · `formatSosCode` · `parseSosCode` · `number`

A port of engine/src/core/sos-code.ts: a whole SOS in one SMS. VL1 #k3f9a2c1 13.04180,80.23410 D3 P5 C1 E2 X0 FMR B23 The same text travels by SMS and by phone-to-phone relay, and carries the id this phone made, so the server counts a request that arrives twice once.

### core / Triage.kt

[Triage.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/core/Triage.kt) · `problem` · `triage` · `add`

A port of engine/src/core/triage.ts. The server computes the priority that rescuers see. The app computes the same one so the sender sees it before sending, and so a request queued offline can be shown with its priority. Both are tested against the same cases.

Null when the facts are consistent, otherwise what is wrong, fit to show.

### data / ApiClient.kt

[ApiClient.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/data/ApiClient.kt) · `assess` · `grid` · `sendSos` · `sosStatus` · `cancelSos` · `queryString` · `request`

The server answered, with a status the caller should act on.

A small client over HttpURLConnection: five endpoints do not justify an HTTP library, and every dependency is a download on a weak connection and a supply-chain risk. Timeouts are short on purpose. In a flood a hanging request is worse than a failed one: the app falls back to its offline copy or the SMS path instead of spinning.

### data / Models.kt

[Models.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/data/Models.kt) · `of`

The parts of the engine's responses the app reads. Field names match the engine's types (engine/src/core/types.ts). Unknown fields are ignored, so the engine can add fields without breaking installed apps.

Body of POST /sos: the facts flattened next to the id and place, as the engine reads them.

### data / OfflineStore.kt

[OfflineStore.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/data/OfflineStore.kt) · `sosRequests` · `saveSos` · `places` · `savePlace` · `grid` · `saveGrid` · `same`

An SOS this phone made: kept until the server has it, then kept with its token to follow it.

What the app keeps on the phone, as small JSON files written atomically (write a temporary file, then rename), so a battery dying mid-write never leaves a half file. Kept: the last few assessments (so the answer opens without a network), the last grid, and this phone's SOS requests. A request is the one thing that must never be lost, so it is written here before any attempt to send it.

### data / SosRepository.kt

[SosRepository.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/data/SosRepository.kt) · `requests` · `send` · `deliver` · `refresh` · `cancel` · `smsCode` · `smsIntent` · `meshIntent` · `queue`

No network: kept on the phone and sent automatically when a network returns. The SMS path is offered.

The server refused it, for a reason the sender should read.

The SOS send path, in the order the channels degrade: 1. write to the phone never lost, whatever happens next 2. POST /sos if any network works 3. queue with WorkManager retried with backoff whenever a network appears, surviving app restarts and reboots 4. SMS with the compact code offered at once when 2 fails, because SMS often works when data does not. The phone's own SMS app sends it, so the app needs no SMS permission (which Play restricts). The id is made here, so the server recognises the same request arriving by API, by SMS and from the queue as one.

The Meshtastic Android app's package.

Opens the phone's SMS app with the code filled in, or null when no gateway number is configured.

### location / DeviceState.kt

[DeviceState.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/location/DeviceState.kt) · `location` · `batteryPercent`

Where the phone is and how much battery it has left. A fix comes from the fused provider at high accuracy. When none arrives, the last known one is used, because a location a few minutes old is far better than none in an SOS.

Call only after the location permission is granted.

### ui / AppViewModel.kt

[AppViewModel.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/AppViewModel.kt) · `onLocationPermission` · `refresh` · `loadPlace` · `loadGrid` · `updateForm` · `sendSos` · `refreshRequest` · `cancelRequest` · `retryQueued` · `smsIntent` · `smsCode` · `meshIntent`

`offlineSince` is set when the answer is the copy kept on the phone, not a fresh one.

### ui / MainActivity.kt

[MainActivity.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/MainActivity.kt) · `onCreate`



### ui / MapScreen.kt

[MapScreen.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/MapScreen.kt) · `MapScreen` · `hex` · `gridGeoJson`

OpenFreeMap: open vector tiles with no per-load billing, the same base the web app uses.

The city grid over a tilted vector map. Each cell is a square coloured by its level for the next 48 hours. The grid comes from one cached request (GET /grid) and is kept on the phone, so the map still shows the last grid without a network. Base tiles the phone has not seen are blank offline until offline regions are added (docs, "Offline maps").

Squares centred on each cell, built as a string: a few hundred features need no geometry library.

### ui / RelayActivity.kt

[RelayActivity.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/RelayActivity.kt) · `onCreate` · `label` · `button` · `stop` · `begin` · `onScanFailed` · `onScanResult` · `exchange` · `read` · `onConnectionStateChange` · `onServicesDiscovered` · `onCharacteristicWrite` · `onCharacteristicRead` · `handleReply` · `onStop`

Foreground drill only. No location, cloud submission or automatic resend.

### ui / RelayReply.kt

[RelayReply.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/RelayReply.kt) · `relayReply`



### ui / RiskScreen.kt

[RiskScreen.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/RiskScreen.kt) · `RiskScreen` · `Place` · `Notice`



### ui / SosScreen.kt

[SosScreen.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/SosScreen.kt) · `SosScreen` · `withPeople` · `Outcome` · `SmsActions` · `RequestRow` · `Counter` · `Toggle`

The SOS form asks for facts, never for a priority. The priority it shows is computed from them, the same way the server computes it for rescuers.

### ui / Theme.kt

[Theme.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/ui/Theme.kt) · `levelColour` · `priorityColour` · `VellamTheme`



### VellamApp.kt

[VellamApp.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/VellamApp.kt) · `onCreate`

Holds the app's single instances. Small enough that a DI framework would cost more than it saves.

### work / SosSyncWorker.kt

[SosSyncWorker.kt](https://github.com/gowtham472/vellam/blob/432069e/android/app/src/main/java/org/vellam/android/work/SosSyncWorker.kt) · `doWork`

Sends every SOS still waiting on this phone once a network is back. Runs under a network constraint with exponential backoff, and WorkManager keeps it across app kills and reboots. A request already delivered by SMS is recognised by the server by its id.

## 61 · Why the rules changed

These entries are a timeline. Earlier versions describe previous behaviour. The latest assessment version in this handbook is 2027.01.3.

### D-011 - 2027-01-01 - Adjust historical rain with IMD daily grids - rules 2027.01.3

The [method and paired results](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md) update D-010 replay counts and the earlier ERA5 limitation. The 2015 record is recoverable at daily grid scale. Keep the history exclusion. No live thresholds changed. The new GCC Fengal comparison covers seven of nine named areas. Both versions catch all matched cyclone positives. October alerts rose from 37 to 61, so A-1 still needs independent gauge comparison and A-2 still needs verified negatives.

### D-010 · 2027-01-01 · Separate city data and exclude later flood records · rules 2027.01.2

**Decision.** Use the flood layer only inside its own coverage and strictly after its last included event. Chennai's year-only history has a conservative cutoff of 31 December 2015. Apply each city's own water, history and data revision. Keep Chennai reservoir links local. See the [import guide](https://github.com/gowtham472/vellam/blob/432069e/docs/city-data.md).

**Paired software check.** Reused the archived weather, terrain, catchment and release inputs from D-009 for 65 places on each date. The [1 December 2015 replay](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2015-12-01.md) goes from 2 SEVERE, 3 HIGH, 42 WATCH and 18 LOW to 2 SEVERE, 2 HIGH, 15 WATCH and 46 LOW. This replaces the earlier 2015 result below. The quality of the coarse rainfall estimate remains a serious limitation. Excluding observations from the storm itself prevents them from influencing its rating.

The HIGH and SEVERE totals for the other runs stayed at 64 on [4 December 2023](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2023-12-04.md), 37 on [15 October 2024](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2024-10-15.md), 62 on [30 November 2024](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2024-11-30.md), 65 on [11 November 2021](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2021-11-11.md) and zero on [1 May 2024](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2024-05-01.md). Archived rain and release observations, present-day terrain and water maps still make these retrospective scenarios unsuitable for measuring advance forecast skill.

### D-009 · 2027-01-01 · Check nearby history under very heavy rain · rules 2027.01.1

**Why.** In the Michaung development replay, Perungudi's reference point lay 201 m from a mapped street that flooded in 2015. The 200 m cutoff excluded it. The other place factors did not fire. With 191.8 mm over 24 hours, the old table therefore returned WATCH. [Sphere India, page 1](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) reported inundation in both Perungudi and Velachery.

**Rule.** Keep the direct 60 m and 200 m thresholds. Immediately outside the 200 m boundary, sample the existing history layer at eight compass points 45 m from the query, half the nominal width of a GLO-90 terrain cell. Require complete map coverage and at least four points within 200 m of mapped flooding. In a very heavy rain window where no other place factor applies, raise WATCH to HIGH. The check cannot add to existing weights, counteract raised ground or produce SEVERE. The distance and vote are experimental choices. The [IMD classification](https://mausam.imd.gov.in/imd_latest/contents/pdf/forecasting_sop.pdf#page=110) defines the rainfall band only. The probes check sensitivity to location and can all see the same street.

**Paired software replay.** We used the same archived weather, terrain, catchment, reservoir and map inputs for 65 localities on each date. The baseline is 2026.12.3, including D-007. Earlier tables predating that terrain change have different HIGH and SEVERE counts. No required input failed in these runs. The totals below count localities at HIGH or SEVERE over 48 hours. A changed six-hour window need not change the overall level.

| Start date | Previous | Revised | Changed six-hour windows | Newly flagged localities |
| --- | ---: | ---: | ---: | --- |
| [4 Dec 2023](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2023-12-04.md) | 63 | 64 | 7 | Perungudi |
| [15 Oct 2024](https://github.com/gowtham472/vellam/blob/432069e/docs/backtest-2024-10-15.md) | 37 | 37 | 0 | None |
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

**Why.** A sealed low spot is not under water just because it is low. Showing it so would tell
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
priority-flood a second time with each deep hollow's bottom as an outlet. Every cell is then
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
gap hours. Elevation model. Rules version) and `decisions` (each rule applied, in order, with
its inputs: rain class, bursts, every factor and weight, susceptibility, tide lock, each window,
reservoir floor, reports floor, final level). The pipeline writes one line per assessment to the
decision log.

**Why.** An answer that cannot be traced cannot be checked, and accuracy work needs past answers
to compare with what happened.

**Effect.** No change to any level (all 148 earlier tests unchanged; 9 new tests).

### D-004 · 2026-12-06 · Missing rain is never read as dry · rules 2026.12.2

**Decided.** An hour the source leaves empty used to become 0 mm (`rain[i] ?? 0`). Now gaps of
up to 3 hours are filled with the mean of the hours either side and reported
(`quality.rainGapHours`). A longer gap fails the request, so a live answer falls back to the last
complete forecast and a replay reports the place as missing.

**Why.** A gap during a storm read as a dry spell and lowered the level silently. Found while
checking sources: `models=ecmwf_ifs` returns 72 empty hours for December 2015, which the old code
would have read as no rain during Chennai's worst flood.

**Effect.** No change on the three storms replayed (their records have no gaps). Prevents a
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
([data-sources.md](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/data-sources.md)).

### D-001 · 2026-12-06 · The live forecast model is named: ECMWF IFS

**Decided.** `models=ecmwf_ifs` on every forecast request.

**Why.** The provider's default chooses a model per location and may change without notice. The
answer then rests on an unnamed model. The default's grid cell over Chennai matches only IFS of
12 models queried, so naming it keeps today's behaviour and makes it explicit and recorded.

**Effect.** None today by construction. Future provider changes can no longer alter answers
silently.

### D-000 · Before 2026-12 · Thresholds in force

Recorded from the code, where each has its reasoning (`engine/src/core/assess.ts`,
`reports.ts`, `triage.ts`):

| Threshold | Value | Basis |
| --- | --- | --- |
| Rain classes | 15.6, 64.5, 115.6, 204.5 mm in 24 h | IMD classification |
| Burst | 50 mm in 3 h counts as heavy | Judgement. Drains overflow on intensity |
| Soaked ground | 115.6 mm in the previous 72 h | IMD very heavy; 64.5 mm marked 47 of 65 places HIGH on 15 Oct 2024 |
| Flooded in 2015 | street within 60 m (+2), area within 200 m (+1) | 60 m reaches 25% of random city points, 200 m 62% |
| Low ground | 5 m or lower | Surface model noise; 2 to 3 m called Velachery raised ground |
| Depression / raised ground | 5 m below / 10 m above the 1 km ring median | Same |
| Near water | 100 m (+2), 300 m (+1) | Judgement |
| Susceptibility | weight 1 SOME, 2 or more HIGH | Judgement |
| Reports | one report WATCH at most. Two agreeing reach HIGH | Anonymous reports can be false |

## 62 · Event record · 2015-12-01

### Result

- Rules version **2027.01.3**. The [decision log](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/decision-log.md) explains the history boundary check.
- IMD daily grid adjustments applied at 65 of 65 places. Hourly timing remains modelled. See [method and limitations](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md).
- This replay excludes the 2015 flood map because it contains observations from this event or later. Coarse historical rainfall can miss local peaks.
- Localities assessed: **65** (SEVERE 32, HIGH 33, WATCH 0, LOW 0).
- No list of flooded localities was collected for this date, so this replay shows how the levels spread, not how accurate they were.

### What this does and does not show

- The replay uses rain from the historical record, so it tests how Vellam judges a place,
  not how good the forecast was.
- Each locality has one reference point. Near the flood-history cutoff, the model also checks
  eight neighbouring points for past flooding. This cannot resolve every street.
- A locality with no report is not a locality that stayed dry. Reports name the worst hit
  places, so the table cannot measure false alarms.
- Weather model estimates can differ from gauge readings.

### Locality evidence

| Locality | Vellam | Rain in worst 24 h | Factors | Documented as flooded |
|---|---|---|---|---|
| Avadi | SEVERE | 330.9 mm | Collects water from upstream |  |
| Choolaimedu | SEVERE | 312.6 mm | Close to a water body; Collects water from upstream |  |
| Ennore | SEVERE | 322.5 mm | Low ground; Close to a water body |  |
| K. K. Nagar | SEVERE | 330.9 mm | Close to a water body; Collects water from upstream |  |
| Kelambakkam | SEVERE | 344.4 mm | Collects water from upstream |  |
| Kolathur | SEVERE | 312.6 mm | Close to a water body; Collects water from upstream |  |
| Kovilambakkam | SEVERE | 330.9 mm | Close to a water body; Collects water from upstream |  |
| Mambalam | SEVERE | 312.6 mm | Collects water from upstream |  |
| Manali | SEVERE | 322.5 mm | Low ground; Collects water from upstream |  |
| Medavakkam | SEVERE | 312.6 mm | Collects water from upstream |  |
| Mudichur | SEVERE | 337.1 mm | Chembarambakkam is releasing water |  |
| Mugalivakkam | SEVERE | 330.9 mm | Collects water from upstream |  |
| Mylapore | SEVERE | 312.6 mm | Close to a water body |  |
| Nungambakkam | SEVERE | 312.6 mm | Close to a water body; Collects water from upstream |  |
| Pallikaranai | SEVERE | 330.9 mm | Close to a water body |  |
| Perumbakkam | SEVERE | 330.9 mm | Low ground; Close to a water body; Collects water from upstream |  |
| Poonamallee | SEVERE | 337.1 mm | Collects water from upstream |  |
| Pulianthope | SEVERE | 312.6 mm | Collects water from upstream |  |
| Royapuram | SEVERE | 312.6 mm | Collects water from upstream |  |
| Saidapet | SEVERE | 330.9 mm | Chembarambakkam is releasing water; Collects water from upstream |  |
| Sembakkam | SEVERE | 330.9 mm | Close to a water body |  |
| Semmancheri | SEVERE | 330.9 mm | Low ground; Collects water from upstream |  |
| Sholinganallur | SEVERE | 330.9 mm | Close to a water body |  |
| St. Thomas Mount | SEVERE | 330.9 mm | Close to a water body; Collects water from upstream |  |
| T. Nagar | SEVERE | 312.6 mm | Collects water from upstream |  |
| Thiruvanmiyur | SEVERE | 330.9 mm | Close to a water body; Collects water from upstream |  |
| Triplicane | SEVERE | 312.6 mm | Close to a water body |  |
| Urapakkam | SEVERE | 349.3 mm | Close to a water body; Collects water from upstream |  |
| Varadharajapuram | SEVERE | 312.6 mm | Close to a water body |  |
| Virugambakkam | SEVERE | 330.9 mm | Collects water from upstream |  |
| Vyasarpadi | SEVERE | 312.6 mm | Collects water from upstream |  |
| West Tambaram | SEVERE | 337.1 mm | Close to a water body; Collects water from upstream |  |
| Adyar | HIGH | 312.6 mm | none |  |
| Alandur | HIGH | 330.9 mm | none |  |
| Ambattur | HIGH | 312.6 mm | none |  |
| Anakaputhur | HIGH | 330.9 mm | none |  |
| Anna Nagar | HIGH | 312.6 mm | none |  |
| Arumbakkam | HIGH | 312.6 mm | none |  |
| Ashok Nagar | HIGH | 330.9 mm | none |  |
| Besant Nagar | HIGH | 312.6 mm | none |  |
| Chetpet | HIGH | 312.6 mm | none |  |
| Chromepet | HIGH | 330.9 mm | none |  |
| East Tambaram | HIGH | 330.9 mm | none |  |
| Egmore | HIGH | 312.6 mm | none |  |
| Guindy | HIGH | 330.9 mm | none |  |
| Kodambakkam | HIGH | 312.6 mm | none |  |
| Korattur | HIGH | 312.6 mm | none |  |
| Kotturpuram | HIGH | 312.6 mm | none |  |
| Kundrathur | HIGH | 337.1 mm | none |  |
| Madhavaram | HIGH | 322.5 mm | none |  |
| Madipakkam | HIGH | 330.9 mm | none |  |
| Manapakkam | HIGH | 330.9 mm | none |  |
| Nanganallur | HIGH | 330.9 mm | none |  |
| Pallavaram | HIGH | 330.9 mm | none |  |
| Pammal | HIGH | 330.9 mm | none |  |
| Perambur | HIGH | 312.6 mm | none |  |
| Perungudi | HIGH | 330.9 mm | none |  |
| Porur | HIGH | 330.9 mm | none |  |
| Ramapuram | HIGH | 330.9 mm | none |  |
| Selaiyur | HIGH | 330.9 mm | none |  |
| Thoraipakkam | HIGH | 330.9 mm | none |  |
| Tirusulam | HIGH | 330.9 mm | none |  |
| Tiruvottiyur | HIGH | 322.5 mm | none |  |
| Vadapalani | HIGH | 312.6 mm | none |  |
| Velachery | HIGH | 330.9 mm | none |  |

## 63 · Event record · 2021-11-11

### Result

- Rules version **2027.01.3**. The [decision log](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/decision-log.md) explains the history boundary check.
- IMD daily grid adjustments applied at 65 of 65 places. Hourly timing remains modelled. See [method and limitations](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md).
- The history check changed the overall warning for 0 of 65 localities.
- Localities assessed: **65** (SEVERE 63, HIGH 2, WATCH 0, LOW 0).
- No list of flooded localities was collected for this date, so this replay shows how the levels spread, not how accurate they were.

### What this does and does not show

- The replay uses rain from the historical record, so it tests how Vellam judges a place,
  not how good the forecast was.
- Each locality has one reference point. Near the flood-history cutoff, the model also checks
  eight neighbouring points for past flooding. This cannot resolve every street.
- A locality with no report is not a locality that stayed dry. Reports name the worst hit
  places, so the table cannot measure false alarms.
- Weather model estimates can differ from gauge readings.

### Locality evidence

| Locality | Vellam | Rain in worst 24 h | Factors | Documented as flooded |
|---|---|---|---|---|
| Adyar | SEVERE | 211.4 mm | This street flooded in 2015; Ground already soaked |  |
| Alandur | SEVERE | 174.9 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Ambattur | SEVERE | 209.8 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Anakaputhur | SEVERE | 175.8 mm | This street flooded in 2015; Ground already soaked |  |
| Anna Nagar | SEVERE | 212.3 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Arumbakkam | SEVERE | 212.3 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Ashok Nagar | SEVERE | 173.7 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Avadi | SEVERE | 174 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Besant Nagar | SEVERE | 211.4 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Chetpet | SEVERE | 211.4 mm | This street flooded in 2015; Ground already soaked |  |
| Choolaimedu | SEVERE | 211.4 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Chromepet | SEVERE | 174.9 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| East Tambaram | SEVERE | 173.1 mm | This street flooded in 2015; Ground already soaked |  |
| Egmore | SEVERE | 211.4 mm | Ground already soaked |  |
| Ennore | SEVERE | 216.3 mm | Low ground; Close to a water body; Ground already soaked |  |
| Guindy | SEVERE | 174.9 mm | This street flooded in 2015; Ground already soaked |  |
| K. K. Nagar | SEVERE | 174 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Kelambakkam | SEVERE | 155 mm | Ground already soaked; Collects water from upstream |  |
| Kodambakkam | SEVERE | 211.4 mm | This street flooded in 2015; Ground already soaked |  |
| Kolathur | SEVERE | 212.3 mm | Close to a water body; Ground already soaked; Collects water from upstream |  |
| Korattur | SEVERE | 209.8 mm | This street flooded in 2015; Ground already soaked |  |
| Kotturpuram | SEVERE | 211.4 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Kovilambakkam | SEVERE | 174.9 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Kundrathur | SEVERE | 175.8 mm | This street flooded in 2015; Ground already soaked |  |
| Madhavaram | SEVERE | 212.3 mm | Ground already soaked |  |
| Madipakkam | SEVERE | 174.9 mm | This street flooded in 2015; Ground already soaked |  |
| Mambalam | SEVERE | 211.4 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Manali | SEVERE | 205.7 mm | Low ground; Ground already soaked; Collects water from upstream |  |
| Manapakkam | SEVERE | 174 mm | This street flooded in 2015; Ground already soaked |  |
| Medavakkam | SEVERE | 212.3 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Mudichur | SEVERE | 173.1 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Mugalivakkam | SEVERE | 174 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Mylapore | SEVERE | 211.4 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked |  |
| Nanganallur | SEVERE | 174.9 mm | This street flooded in 2015; Ground already soaked |  |
| Nungambakkam | SEVERE | 211.4 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Pallavaram | SEVERE | 174.9 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Pallikaranai | SEVERE | 172.3 mm | This street flooded in 2015; Close to a water body; Ground already soaked |  |
| Pammal | SEVERE | 174 mm | This street flooded in 2015; Ground already soaked |  |
| Perambur | SEVERE | 212.3 mm | Ground already soaked |  |
| Perumbakkam | SEVERE | 172.3 mm | Low ground; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Poonamallee | SEVERE | 173.5 mm | Ground already soaked; Collects water from upstream |  |
| Porur | SEVERE | 174 mm | This street flooded in 2015; Ground already soaked |  |
| Pulianthope | SEVERE | 212.3 mm | Streets nearby flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Ramapuram | SEVERE | 174 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Royapuram | SEVERE | 212.3 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Saidapet | SEVERE | 173.7 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Selaiyur | SEVERE | 173.1 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Sembakkam | SEVERE | 172.3 mm | Close to a water body; Ground already soaked |  |
| Semmancheri | SEVERE | 172.3 mm | Low ground; Ground already soaked; Collects water from upstream |  |
| Sholinganallur | SEVERE | 172.3 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked |  |
| St. Thomas Mount | SEVERE | 174.9 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| T. Nagar | SEVERE | 211.4 mm | Streets nearby flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Thiruvanmiyur | SEVERE | 173.7 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Thoraipakkam | SEVERE | 174.9 mm | This street flooded in 2015; Ground already soaked |  |
| Tiruvottiyur | SEVERE | 205.7 mm | This street flooded in 2015; Ground already soaked |  |
| Triplicane | SEVERE | 211.4 mm | This street flooded in 2015; Close to a water body; Ground already soaked |  |
| Urapakkam | SEVERE | 162.1 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Vadapalani | SEVERE | 212.3 mm | This street flooded in 2015; Ground already soaked |  |
| Varadharajapuram | SEVERE | 209.8 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked |  |
| Velachery | SEVERE | 174.9 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Virugambakkam | SEVERE | 174 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Vyasarpadi | SEVERE | 212.3 mm | Streets nearby flooded in 2015; Ground already soaked; Collects water from upstream |  |
| West Tambaram | SEVERE | 173.1 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Perungudi | HIGH | 174.9 mm | Ground already soaked |  |
| Tirusulam | HIGH | 174.9 mm | Ground already soaked |  |

## 64 · Event record · Cyclone Michaung, 2023-12-04

### Result

- Rules version **2027.01.3**. The [decision log](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/decision-log.md) explains the history boundary check.
- IMD daily grid adjustments applied at 65 of 65 places. Hourly timing remains modelled. See [method and limitations](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md).
- The history check changed the overall warning for 0 of 65 localities.
- Localities assessed: **65** (SEVERE 62, HIGH 3, WATCH 0, LOW 0).
- Documented as flooded, and in the list: **17**. Vellam rated **17** of them HIGH or SEVERE.
- Vellam rated 65 of the 65 localities HIGH or SEVERE. The other 48 localities without verified labels cannot be assumed dry.
- We used this storm to develop the history check. These results describe a replay on development data. Forecast accuracy, precision and the false alarm rate remain unknown.

### What this does and does not show

- The replay uses rain from the historical record, so it tests how Vellam judges a place,
  not how good the forecast was.
- Each locality has one reference point. Near the flood-history cutoff, the model also checks
  eight neighbouring points for past flooding. This cannot resolve every street.
- A locality with no report is not a locality that stayed dry. Reports name the worst hit
  places, so the table cannot measure false alarms.
- Weather model estimates can differ from gauge readings.

### Locality evidence

| Locality | Vellam | Rain in worst 24 h | Factors | Documented as flooded |
|---|---|---|---|---|
| Adyar | SEVERE | 213.2 mm | This street flooded in 2015 | [yes](https://www.deccanherald.com/india/tamil-nadu/floating-cars-submerged-localities-chennai-battles-floods-in-the-wake-of-cyclone-michuang-2796547) |
| Alandur | SEVERE | 295.5 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Ambattur | SEVERE | 196.8 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Anakaputhur | SEVERE | 292.2 mm | This street flooded in 2015; Ground already soaked |  |
| Anna Nagar | SEVERE | 209.9 mm | Streets nearby flooded in 2015 | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Arumbakkam | SEVERE | 202.6 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Ashok Nagar | SEVERE | 306.5 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Avadi | SEVERE | 290.5 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Besant Nagar | SEVERE | 213.2 mm | Streets nearby flooded in 2015 |  |
| Chetpet | SEVERE | 213.2 mm | This street flooded in 2015 |  |
| Choolaimedu | SEVERE | 213.2 mm | This street flooded in 2015; Close to a water body; Collects water from upstream | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Chromepet | SEVERE | 295.5 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| East Tambaram | SEVERE | 281.1 mm | This street flooded in 2015; Ground already soaked |  |
| Ennore | SEVERE | 217.7 mm | Low ground; Close to a water body |  |
| Guindy | SEVERE | 295.5 mm | This street flooded in 2015; Ground already soaked |  |
| K. K. Nagar | SEVERE | 290.5 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Kelambakkam | SEVERE | 224.8 mm | Collects water from upstream |  |
| Kodambakkam | SEVERE | 213.2 mm | This street flooded in 2015 | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Kolathur | SEVERE | 209.9 mm | Close to a water body; Collects water from upstream |  |
| Korattur | SEVERE | 196.8 mm | This street flooded in 2015; Ground already soaked |  |
| Kotturpuram | SEVERE | 213.2 mm | Streets nearby flooded in 2015 |  |
| Kovilambakkam | SEVERE | 295.5 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Kundrathur | SEVERE | 292.2 mm | This street flooded in 2015; Ground already soaked |  |
| Madipakkam | SEVERE | 295.5 mm | This street flooded in 2015; Ground already soaked | [yes](https://citizenmatters.in/devastation-storm-chennai-cyclone-michaung-monsoon-flooding-36477) |
| Mambalam | SEVERE | 213.2 mm | This street flooded in 2015; Collects water from upstream | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Manali | SEVERE | 214.6 mm | Low ground; Collects water from upstream | [yes](https://www.theweek.in/wire-updates/national/2023/12/07/mds3-tn-rains-situation.html) |
| Manapakkam | SEVERE | 290.5 mm | This street flooded in 2015; Ground already soaked |  |
| Medavakkam | SEVERE | 209.9 mm | This street flooded in 2015; Collects water from upstream | [yes](https://www.deccanherald.com/india/tamil-nadu/floating-cars-submerged-localities-chennai-battles-floods-in-the-wake-of-cyclone-michuang-2796547) |
| Mudichur | SEVERE | 281.1 mm | Streets nearby flooded in 2015; Chembarambakkam is releasing water; Ground already soaked |  |
| Mugalivakkam | SEVERE | 290.5 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Mylapore | SEVERE | 213.2 mm | Streets nearby flooded in 2015; Close to a water body | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Nanganallur | SEVERE | 295.5 mm | This street flooded in 2015; Ground already soaked |  |
| Nungambakkam | SEVERE | 213.2 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Pallavaram | SEVERE | 295.5 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Pallikaranai | SEVERE | 284.5 mm | This street flooded in 2015; Close to a water body; Ground already soaked | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Pammal | SEVERE | 290.5 mm | This street flooded in 2015; Ground already soaked |  |
| Perumbakkam | SEVERE | 284.5 mm | Low ground; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Perungudi | SEVERE | 295.5 mm | Ground already soaked | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Poonamallee | SEVERE | 286.3 mm | Ground already soaked; Collects water from upstream |  |
| Porur | SEVERE | 290.5 mm | This street flooded in 2015; Ground already soaked |  |
| Pulianthope | SEVERE | 209.9 mm | Streets nearby flooded in 2015; Collects water from upstream | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Ramapuram | SEVERE | 290.5 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Royapuram | SEVERE | 209.9 mm | This street flooded in 2015; Collects water from upstream |  |
| Saidapet | SEVERE | 306.5 mm | This street flooded in 2015; Chembarambakkam is releasing water; Ground already soaked; Collects water from upstream |  |
| Selaiyur | SEVERE | 281.1 mm | Streets nearby flooded in 2015; Ground already soaked |  |
| Sembakkam | SEVERE | 284.5 mm | Close to a water body; Ground already soaked |  |
| Semmancheri | SEVERE | 284.5 mm | Low ground; Ground already soaked; Collects water from upstream | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Sholinganallur | SEVERE | 284.5 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked |  |
| St. Thomas Mount | SEVERE | 295.5 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| T. Nagar | SEVERE | 213.2 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| Thiruvanmiyur | SEVERE | 306.5 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Thoraipakkam | SEVERE | 295.5 mm | This street flooded in 2015; Ground already soaked |  |
| Tirusulam | SEVERE | 295.5 mm | Ground already soaked |  |
| Tiruvottiyur | SEVERE | 214.6 mm | This street flooded in 2015 |  |
| Triplicane | SEVERE | 213.2 mm | This street flooded in 2015; Close to a water body |  |
| Urapakkam | SEVERE | 200 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream |  |
| Vadapalani | SEVERE | 202.6 mm | This street flooded in 2015; Ground already soaked |  |
| Varadharajapuram | SEVERE | 196.8 mm | Streets nearby flooded in 2015; Close to a water body; Ground already soaked |  |
| Velachery | SEVERE | 295.5 mm | Streets nearby flooded in 2015; Ground already soaked | [yes](https://www.sphereindia.org.in/sites/default/files/2023-12/SitRep3_CycloneMichaung_09-12-23.pdf) |
| Virugambakkam | SEVERE | 290.5 mm | This street flooded in 2015; Ground already soaked; Collects water from upstream |  |
| Vyasarpadi | SEVERE | 209.9 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| West Tambaram | SEVERE | 281.1 mm | This street flooded in 2015; Close to a water body; Ground already soaked; Collects water from upstream | [yes](https://www.theweek.in/wire-updates/national/2023/12/07/mds3-tn-rains-situation.html) |
| Egmore | HIGH | 213.2 mm | Very heavy rain near streets marked flooded in 2015 |  |
| Madhavaram | HIGH | 209.9 mm | none |  |
| Perambur | HIGH | 209.9 mm | none | [yes](https://www.deccanherald.com/india/tamil-nadu/floating-cars-submerged-localities-chennai-battles-floods-in-the-wake-of-cyclone-michuang-2796547) |

## 65 · Event record · 2024-05-01

### Result

- Rules version **2027.01.3**. The [decision log](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/decision-log.md) explains the history boundary check.
- IMD daily grid adjustments applied at 0 of 65 places. Hourly timing remains modelled. See [method and limitations](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md).
- The history check changed the overall warning for 0 of 65 localities.
- Localities assessed: **65** (SEVERE 0, HIGH 0, WATCH 0, LOW 65).
- No list of flooded localities was collected for this date, so this replay shows how the levels spread, not how accurate they were.

### What this does and does not show

- The replay uses rain from the historical record, so it tests how Vellam judges a place,
  not how good the forecast was.
- Each locality has one reference point. Near the flood-history cutoff, the model also checks
  eight neighbouring points for past flooding. This cannot resolve every street.
- A locality with no report is not a locality that stayed dry. Reports name the worst hit
  places, so the table cannot measure false alarms.
- Weather model estimates can differ from gauge readings.

### Locality evidence

| Locality | Vellam | Rain in worst 24 h | Factors | Documented as flooded |
|---|---|---|---|---|
| Adyar | LOW | 0 mm | This street flooded in 2015 |  |
| Alandur | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Ambattur | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Anakaputhur | LOW | 0 mm | This street flooded in 2015 |  |
| Anna Nagar | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Arumbakkam | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Ashok Nagar | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Avadi | LOW | 0 mm | This street flooded in 2015; Collects water from upstream |  |
| Besant Nagar | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Chetpet | LOW | 0 mm | This street flooded in 2015 |  |
| Choolaimedu | LOW | 0 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Chromepet | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| East Tambaram | LOW | 0 mm | This street flooded in 2015 |  |
| Egmore | LOW | 0 mm | none |  |
| Ennore | LOW | 0 mm | Low ground; Close to a water body |  |
| Guindy | LOW | 0 mm | This street flooded in 2015 |  |
| K. K. Nagar | LOW | 0 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Kelambakkam | LOW | 0 mm | Collects water from upstream |  |
| Kodambakkam | LOW | 0 mm | This street flooded in 2015 |  |
| Kolathur | LOW | 0 mm | Close to a water body; Collects water from upstream |  |
| Korattur | LOW | 0 mm | This street flooded in 2015 |  |
| Kotturpuram | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Kovilambakkam | LOW | 0 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Kundrathur | LOW | 0 mm | This street flooded in 2015 |  |
| Madhavaram | LOW | 0 mm | none |  |
| Madipakkam | LOW | 0 mm | This street flooded in 2015 |  |
| Mambalam | LOW | 0 mm | This street flooded in 2015; Collects water from upstream |  |
| Manali | LOW | 0 mm | Low ground; Collects water from upstream |  |
| Manapakkam | LOW | 0 mm | This street flooded in 2015 |  |
| Medavakkam | LOW | 0 mm | This street flooded in 2015; Collects water from upstream |  |
| Mudichur | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Mugalivakkam | LOW | 0 mm | This street flooded in 2015; Collects water from upstream |  |
| Mylapore | LOW | 0 mm | Streets nearby flooded in 2015; Close to a water body |  |
| Nanganallur | LOW | 0 mm | This street flooded in 2015 |  |
| Nungambakkam | LOW | 0 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Pallavaram | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Pallikaranai | LOW | 0 mm | This street flooded in 2015; Close to a water body |  |
| Pammal | LOW | 0 mm | This street flooded in 2015 |  |
| Perambur | LOW | 0 mm | none |  |
| Perumbakkam | LOW | 0 mm | Low ground; Close to a water body; Collects water from upstream |  |
| Perungudi | LOW | 0 mm | none |  |
| Poonamallee | LOW | 0 mm | Collects water from upstream |  |
| Porur | LOW | 0 mm | This street flooded in 2015 |  |
| Pulianthope | LOW | 0 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| Ramapuram | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Royapuram | LOW | 0 mm | This street flooded in 2015; Collects water from upstream |  |
| Saidapet | LOW | 0 mm | This street flooded in 2015; Collects water from upstream |  |
| Selaiyur | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Sembakkam | LOW | 0 mm | Close to a water body |  |
| Semmancheri | LOW | 0 mm | Low ground; Collects water from upstream |  |
| Sholinganallur | LOW | 0 mm | Streets nearby flooded in 2015; Close to a water body |  |
| St. Thomas Mount | LOW | 0 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| T. Nagar | LOW | 0 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| Thiruvanmiyur | LOW | 0 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Thoraipakkam | LOW | 0 mm | This street flooded in 2015 |  |
| Tirusulam | LOW | 0 mm | none |  |
| Tiruvottiyur | LOW | 0 mm | This street flooded in 2015 |  |
| Triplicane | LOW | 0 mm | This street flooded in 2015; Close to a water body |  |
| Urapakkam | LOW | 0 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Vadapalani | LOW | 0 mm | This street flooded in 2015 |  |
| Varadharajapuram | LOW | 0 mm | Streets nearby flooded in 2015; Close to a water body |  |
| Velachery | LOW | 0 mm | Streets nearby flooded in 2015 |  |
| Virugambakkam | LOW | 0 mm | This street flooded in 2015; Collects water from upstream |  |
| Vyasarpadi | LOW | 0 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| West Tambaram | LOW | 0 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |

## 66 · Event record · 2024-10-15

### Result

- Rules version **2027.01.3**. The [decision log](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/decision-log.md) explains the history boundary check.
- IMD daily grid adjustments applied at 65 of 65 places. Hourly timing remains modelled. See [method and limitations](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md).
- The history check changed the overall warning for 2 of 65 localities (Egmore, Perungudi).
- Localities assessed: **65** (SEVERE 43, HIGH 18, WATCH 4, LOW 0).
- No list of flooded localities was collected for this date, so this replay shows how the levels spread, not how accurate they were.

### What this does and does not show

- The replay uses rain from the historical record, so it tests how Vellam judges a place,
  not how good the forecast was.
- Each locality has one reference point. Near the flood-history cutoff, the model also checks
  eight neighbouring points for past flooding. This cannot resolve every street.
- A locality with no report is not a locality that stayed dry. Reports name the worst hit
  places, so the table cannot measure false alarms.
- Weather model estimates can differ from gauge readings.

### Locality evidence

| Locality | Vellam | Rain in worst 24 h | Factors | Documented as flooded |
|---|---|---|---|---|
| Adyar | SEVERE | 153.6 mm | This street flooded in 2015 |  |
| Anakaputhur | SEVERE | 125.9 mm | This street flooded in 2015 |  |
| Avadi | SEVERE | 126 mm | This street flooded in 2015; Collects water from upstream |  |
| Chetpet | SEVERE | 153.6 mm | This street flooded in 2015 |  |
| Choolaimedu | SEVERE | 153.6 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| East Tambaram | SEVERE | 125.5 mm | This street flooded in 2015 |  |
| Ennore | SEVERE | 154.6 mm | Low ground; Close to a water body |  |
| Guindy | SEVERE | 125.8 mm | This street flooded in 2015 |  |
| K. K. Nagar | SEVERE | 126 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Kodambakkam | SEVERE | 153.6 mm | This street flooded in 2015 |  |
| Kolathur | SEVERE | 153.7 mm | Close to a water body; Collects water from upstream |  |
| Korattur | SEVERE | 154.1 mm | This street flooded in 2015 |  |
| Kovilambakkam | SEVERE | 125.8 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Kundrathur | SEVERE | 125.9 mm | This street flooded in 2015 |  |
| Madipakkam | SEVERE | 125.8 mm | This street flooded in 2015 |  |
| Mambalam | SEVERE | 153.6 mm | This street flooded in 2015; Collects water from upstream |  |
| Manali | SEVERE | 153.1 mm | Low ground; Collects water from upstream |  |
| Manapakkam | SEVERE | 126 mm | This street flooded in 2015 |  |
| Medavakkam | SEVERE | 153.7 mm | This street flooded in 2015; Collects water from upstream |  |
| Mugalivakkam | SEVERE | 126 mm | This street flooded in 2015; Collects water from upstream |  |
| Mylapore | SEVERE | 153.6 mm | Streets nearby flooded in 2015; Close to a water body |  |
| Nanganallur | SEVERE | 125.8 mm | This street flooded in 2015 |  |
| Nungambakkam | SEVERE | 153.6 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Pallikaranai | SEVERE | 125.2 mm | This street flooded in 2015; Close to a water body |  |
| Pammal | SEVERE | 126 mm | This street flooded in 2015 |  |
| Perumbakkam | SEVERE | 125.2 mm | Low ground; Close to a water body; Collects water from upstream |  |
| Porur | SEVERE | 126 mm | This street flooded in 2015 |  |
| Pulianthope | SEVERE | 153.7 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| Royapuram | SEVERE | 153.7 mm | This street flooded in 2015; Collects water from upstream |  |
| Saidapet | SEVERE | 125.9 mm | This street flooded in 2015; Collects water from upstream |  |
| Semmancheri | SEVERE | 125.2 mm | Low ground; Collects water from upstream |  |
| Sholinganallur | SEVERE | 125.2 mm | Streets nearby flooded in 2015; Close to a water body |  |
| St. Thomas Mount | SEVERE | 125.8 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| T. Nagar | SEVERE | 153.6 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| Thiruvanmiyur | SEVERE | 125.9 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Thoraipakkam | SEVERE | 125.8 mm | This street flooded in 2015 |  |
| Tiruvottiyur | SEVERE | 153.1 mm | This street flooded in 2015 |  |
| Triplicane | SEVERE | 153.6 mm | This street flooded in 2015; Close to a water body |  |
| Vadapalani | SEVERE | 153.9 mm | This street flooded in 2015 |  |
| Varadharajapuram | SEVERE | 154.1 mm | Streets nearby flooded in 2015; Close to a water body |  |
| Virugambakkam | SEVERE | 126 mm | This street flooded in 2015; Collects water from upstream |  |
| Vyasarpadi | SEVERE | 153.7 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| West Tambaram | SEVERE | 125.5 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Alandur | HIGH | 125.8 mm | Streets nearby flooded in 2015 |  |
| Ambattur | HIGH | 154.1 mm | Streets nearby flooded in 2015 |  |
| Anna Nagar | HIGH | 153.7 mm | Streets nearby flooded in 2015 |  |
| Arumbakkam | HIGH | 153.9 mm | Streets nearby flooded in 2015 |  |
| Ashok Nagar | HIGH | 125.9 mm | Streets nearby flooded in 2015 |  |
| Besant Nagar | HIGH | 153.6 mm | Streets nearby flooded in 2015 |  |
| Chromepet | HIGH | 125.8 mm | Streets nearby flooded in 2015 |  |
| Egmore | HIGH | 153.6 mm | Very heavy rain near streets marked flooded in 2015 |  |
| Kotturpuram | HIGH | 153.6 mm | Streets nearby flooded in 2015 |  |
| Mudichur | HIGH | 125.5 mm | Streets nearby flooded in 2015 |  |
| Pallavaram | HIGH | 125.8 mm | Streets nearby flooded in 2015 |  |
| Perungudi | HIGH | 125.8 mm | Very heavy rain near streets marked flooded in 2015 |  |
| Poonamallee | HIGH | 126.2 mm | Collects water from upstream |  |
| Ramapuram | HIGH | 126 mm | Streets nearby flooded in 2015 |  |
| Selaiyur | HIGH | 125.5 mm | Streets nearby flooded in 2015 |  |
| Sembakkam | HIGH | 125.2 mm | Close to a water body |  |
| Urapakkam | HIGH | 66.4 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Velachery | HIGH | 125.8 mm | Streets nearby flooded in 2015 |  |
| Kelambakkam | WATCH | 67.8 mm | Collects water from upstream |  |
| Madhavaram | WATCH | 153.7 mm | none |  |
| Perambur | WATCH | 153.7 mm | none |  |
| Tirusulam | WATCH | 125.8 mm | none |  |

## 67 · Event record · 2024-11-30

### Result

- Rules version **2027.01.3**. The [decision log](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/decision-log.md) explains the history boundary check.
- IMD daily grid adjustments applied at 65 of 65 places. Hourly timing remains modelled. See [method and limitations](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md).
- The history check changed the overall warning for 2 of 65 localities (Egmore, Perungudi).
- Localities assessed: **65** (SEVERE 43, HIGH 18, WATCH 4, LOW 0).
- Documented as flooded, and in the list: **7**. Vellam rated **7** of them HIGH or SEVERE.
- Vellam rated 61 of the 65 localities HIGH or SEVERE. The other 58 localities without verified labels cannot be assumed dry.
- GCC section 4.4 lists the worst affected areas. Semmancherry is matched to Semmancheri and Kargil Nagar to its broader Tiruvottiyur locality. These are area matches, not verified street outcomes.
- Documented but not in the locality list, so not assessed: Purasawalkkam, Korukkupettai.

### What this does and does not show

- The replay uses rain from the historical record, so it tests how Vellam judges a place,
  not how good the forecast was.
- Each locality has one reference point. Near the flood-history cutoff, the model also checks
  eight neighbouring points for past flooding. This cannot resolve every street.
- A locality with no report is not a locality that stayed dry. Reports name the worst hit
  places, so the table cannot measure false alarms.
- Weather model estimates can differ from gauge readings.

### Locality evidence

| Locality | Vellam | Rain in worst 24 h | Factors | Documented as flooded |
|---|---|---|---|---|
| Adyar | SEVERE | 169.5 mm | This street flooded in 2015 |  |
| Anakaputhur | SEVERE | 157.8 mm | This street flooded in 2015 |  |
| Avadi | SEVERE | 158.3 mm | This street flooded in 2015; Collects water from upstream |  |
| Chetpet | SEVERE | 169.5 mm | This street flooded in 2015 |  |
| Choolaimedu | SEVERE | 169.5 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| East Tambaram | SEVERE | 163 mm | This street flooded in 2015 |  |
| Ennore | SEVERE | 164.4 mm | Low ground; Close to a water body |  |
| Guindy | SEVERE | 157.9 mm | This street flooded in 2015 |  |
| K. K. Nagar | SEVERE | 158.3 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Kodambakkam | SEVERE | 169.5 mm | This street flooded in 2015 |  |
| Kolathur | SEVERE | 170.6 mm | Close to a water body; Collects water from upstream | [yes](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) |
| Korattur | SEVERE | 168.3 mm | This street flooded in 2015 |  |
| Kovilambakkam | SEVERE | 157.9 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Kundrathur | SEVERE | 157.8 mm | This street flooded in 2015 |  |
| Madipakkam | SEVERE | 157.9 mm | This street flooded in 2015 | [yes](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) |
| Mambalam | SEVERE | 169.5 mm | This street flooded in 2015; Collects water from upstream | [yes](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) |
| Manali | SEVERE | 168 mm | Low ground; Collects water from upstream |  |
| Manapakkam | SEVERE | 158.3 mm | This street flooded in 2015 |  |
| Medavakkam | SEVERE | 170.6 mm | This street flooded in 2015; Collects water from upstream |  |
| Mugalivakkam | SEVERE | 158.3 mm | This street flooded in 2015; Collects water from upstream |  |
| Mylapore | SEVERE | 169.5 mm | Streets nearby flooded in 2015; Close to a water body |  |
| Nanganallur | SEVERE | 157.9 mm | This street flooded in 2015 |  |
| Nungambakkam | SEVERE | 169.5 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Pallikaranai | SEVERE | 161.2 mm | This street flooded in 2015; Close to a water body |  |
| Pammal | SEVERE | 158.3 mm | This street flooded in 2015 |  |
| Perumbakkam | SEVERE | 161.2 mm | Low ground; Close to a water body; Collects water from upstream |  |
| Porur | SEVERE | 158.3 mm | This street flooded in 2015 |  |
| Pulianthope | SEVERE | 170.6 mm | Streets nearby flooded in 2015; Collects water from upstream | [yes](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) |
| Royapuram | SEVERE | 170.6 mm | This street flooded in 2015; Collects water from upstream | [yes](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) |
| Saidapet | SEVERE | 156.7 mm | This street flooded in 2015; Collects water from upstream |  |
| Semmancheri | SEVERE | 161.2 mm | Low ground; Collects water from upstream | [yes](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) |
| Sholinganallur | SEVERE | 161.2 mm | Streets nearby flooded in 2015; Close to a water body |  |
| St. Thomas Mount | SEVERE | 157.9 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| T. Nagar | SEVERE | 169.5 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| Thiruvanmiyur | SEVERE | 156.7 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Thoraipakkam | SEVERE | 157.9 mm | This street flooded in 2015 |  |
| Tiruvottiyur | SEVERE | 168 mm | This street flooded in 2015 | [yes](https://www.chennaicorporation.gov.in/gcc/pdf/cdmp.pdf#page=134) |
| Triplicane | SEVERE | 169.5 mm | This street flooded in 2015; Close to a water body |  |
| Vadapalani | SEVERE | 170.9 mm | This street flooded in 2015 |  |
| Varadharajapuram | SEVERE | 168.3 mm | Streets nearby flooded in 2015; Close to a water body |  |
| Virugambakkam | SEVERE | 158.3 mm | This street flooded in 2015; Collects water from upstream |  |
| Vyasarpadi | SEVERE | 170.6 mm | Streets nearby flooded in 2015; Collects water from upstream |  |
| West Tambaram | SEVERE | 163 mm | This street flooded in 2015; Close to a water body; Collects water from upstream |  |
| Alandur | HIGH | 157.9 mm | Streets nearby flooded in 2015 |  |
| Ambattur | HIGH | 168.3 mm | Streets nearby flooded in 2015 |  |
| Anna Nagar | HIGH | 170.6 mm | Streets nearby flooded in 2015 |  |
| Arumbakkam | HIGH | 170.9 mm | Streets nearby flooded in 2015 |  |
| Ashok Nagar | HIGH | 156.7 mm | Streets nearby flooded in 2015 |  |
| Besant Nagar | HIGH | 169.5 mm | Streets nearby flooded in 2015 |  |
| Chromepet | HIGH | 157.9 mm | Streets nearby flooded in 2015 |  |
| Egmore | HIGH | 169.5 mm | Very heavy rain near streets marked flooded in 2015 |  |
| Kotturpuram | HIGH | 169.5 mm | Streets nearby flooded in 2015 |  |
| Mudichur | HIGH | 163 mm | Streets nearby flooded in 2015 |  |
| Pallavaram | HIGH | 157.9 mm | Streets nearby flooded in 2015 |  |
| Perungudi | HIGH | 157.9 mm | Very heavy rain near streets marked flooded in 2015 |  |
| Poonamallee | HIGH | 154.5 mm | Collects water from upstream |  |
| Ramapuram | HIGH | 158.3 mm | Streets nearby flooded in 2015 |  |
| Selaiyur | HIGH | 163 mm | Streets nearby flooded in 2015 |  |
| Sembakkam | HIGH | 161.2 mm | Close to a water body |  |
| Urapakkam | HIGH | 97.7 mm | Streets nearby flooded in 2015; Close to a water body; Collects water from upstream |  |
| Velachery | HIGH | 157.9 mm | Streets nearby flooded in 2015 |  |
| Kelambakkam | WATCH | 97.1 mm | Collects water from upstream |  |
| Madhavaram | WATCH | 170.6 mm | none |  |
| Perambur | WATCH | 170.6 mm | none |  |
| Tirusulam | WATCH | 157.9 mm | none |  |

## 68 · Regression checks by capability

These software expectations come from the test definitions. Actual inundation, radio range and emergency performance require independent observations.

### Accuracy

[accuracy.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/accuracy.test.ts)

- Fills a short gap from its neighbours and counts it, never reading it as dry
- Measures the longest run of missing hours
- Only counts gaps inside the hours the rules read
- Asks for ERA5 before 2017, when IFS analyses do not exist, and says so
- Asks for the IFS analysis from 2017
- Refuses a record with a long gap instead of treating it as dry
- Records each rule in order, with the values it used
- Adds the reports floor when neighbours raise the level
- Names the rain model and cell, the elevation model and the rules version, and logs the assessment

### Advanced

[advanced.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/advanced.test.ts)

- Counts the whole grid when every slope leads to the centre
- Counts only the block around the centre on a hilltop
- Crosses a shallow hollow but stops at a deep one
- Lays the grid out centred on the place, 300 m apart
- Turns rain on land into a volume
- Reads truecolour rows written with the Sub and Up filters
- Takes the top third of the forecast range as high tide
- Raises a window where very heavy rain meets high tide, and only that window
- Does nothing under a dry sky
- Counts a large catchment and states the volume of rain on it
- Leaves a small catchment out
- Turns the share of members reaching each level into a chance
- Leaves out a member that does not cover the next 48 hours
- Keeps the past rain every member shares
- Places the ensemble right after the forecast in the reasons
- Adds the ensemble outlook, the catchment and the tide for low ground
- Answers without an outlook when the ensemble fails, and does not keep that answer
- Does not ask for the tide on high ground
- Counts distinct days and keeps the deepest water
- Records reports of water and not reports of a dry street
- Subscribes the volunteer and the backup to their own topics and stores no address
- Rejects a backup that is the volunteer
- Prompts when the street reaches HIGH, escalates when nobody answers, and resets when risk passes
- Marks the person safe only with the right token, and then stays quiet
- Returns to waiting once the risk passes
- Is closed where no key is set, and refuses a wrong key
- Groups reports by street and lists check-ins waiting on someone
- Clusters reports newest first into groups 150 m across

### Api

[api.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/api.test.ts)

- Returns the assessment with guidance and the helplines
- Uses the flood record and water map for a Chennai place
- Fetches terrain once per place and the forecast once per hour
- Replays a past date from the record without caching it as the live answer
- Rejects a missing place, a place outside India and a malformed date
- Answers 502 with a plain message when a source fails
- Warns a street beside the Adyar when Chembarambakkam is releasing heavily
- Asks for the bulletin from inside the replayed 48 hours, and only for streets beside a river
- Still answers when the bulletin cannot be read
- Serves the bulletin and fetches it once
- Counts one report once at a spot where neighbouring cells used to coincide
- Raises a dry forecast to high once two neighbours report knee deep water nearby
- Stores a report and returns it to people nearby, newest first
- Keeps nothing that identifies the person
- Hides reports from far away and reports older than 48 hours
- Rejects an unknown depth and a body that is not JSON
- Compares the day-ahead forecast with what fell, day by day
- Lists the Chennai localities and answers 404 elsewhere
- Keys a place to about 110 metres
- Searches the cell a point is in and the eight around it
- Never searches the same cell twice, even where the coordinates divide badly

### City Readiness

[city-readiness.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/city-readiness.test.ts)

- Rejects duplicate, overlapping or inconsistent maps before registration
- Uses local history only after its last event and within its own coverage
- Separates grids, snapshots, city versions and alerts
- Retains the last complete replay if a locality fails twice
- Separates terrain and rain at nearby points in one report cell
- Rejects invalid coordinates and rolled-over dates
- Requires 24 distinct hours to credit a daily forecast

### Core

[core.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/core.test.ts)

- Uses the India Meteorological Department bounds
- Puts a sum that falls in a published 0.1 mm gap in the lower class
- Sums only the hours inside the window and treats missing history as dry
- Never raises the level for a risky place under a dry sky
- Rates the same rain higher where the place is exposed
- Reports low risk with no peak when the forecast is dry
- Finds no place factors on high, level ground away from water
- Names low ground and a depression, and rates very heavy rain there severe
- Points the peak at the first window that reaches the overall level
- Counts nearby water, and weighs water within 100 m more
- Treats ground as soaked only after very heavy rain in the previous 72 hours
- Says so when the place is outside Chennai and its water could not be read
- Treats a street that flooded in 2015 as the strongest evidence
- Lets raised ground offset one risk factor
- Labels the rating as a judgement and cites the rain classification
- Adds hours across a day and a month boundary
- Formats an hour for a reader
- Measures a kilometre ring at a kilometre
- Takes the median of an even and an odd list
- Finds the closest water and its name
- Knows which places it covers
- Measures the distance to the nearest street that flooded, within a kilometre
- Matches when forecast and rainfall fall in the same class
- Names an under-forecast and an over-forecast
- Checks only days with all 24 hours of both series
- Counts how many heavy rain days were forecast as heavy

### Dispatch

[dispatch.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/dispatch.test.ts)

- Puts nearby requests in one job, most urgent first, within one trip
- Never groups a request that already has a team
- Assigns, tells the sender, and lets only that team mark the people rescued
- Needs a team name and the ward key

### History Boundary

[history-boundary.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/history-boundary.test.ts)

- Checks the real map around the reference point and explains every raised window
- Uses the same rule at an unrelated location and keeps weaker signals at WATCH
- Never doubles direct evidence, overrides raised ground or escalates HIGH to SEVERE
- Skips incomplete map edges and sites outside the probe band

### Imd

[imd.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/imd.test.ts)

- Conserves the IMD daily total across two half hours without altering the original
- Leaves forecasts, distant points, missing hours and zero model totals alone
- Allows a lower gauge estimate and ignores incomplete days

### Inundation

[inundation.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/inundation.test.ts)

- Starts at the water itself
- Reaches ground joined to the water by lower ground at that ground height
- Does not flood a sealed hollow until water tops its rim
- Measures the share flooded at a level
- Leaves cells no source can reach dry at every level
- Handles a city-sized grid quickly
- Ends every path at the edge or a deep hollow on rough random terrain

### Mesh

[mesh.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/mesh.test.ts)

- Takes an SOS heard on the mesh, keeps the radio path, and answers with an acknowledgement for the radio
- Counts a request heard by two gateways once
- Ignores chat on the channel, explains a broken code, and refuses a wrong key
- Records the gateway and sends status changes back to the node that asked
- Shows the ward console which gateways are up
- Fits one radio message in plain ASCII

### Offline

[offline.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/offline.test.ts)

- Rejects duplicate device IDs, keys or operator labels at startup
- Requires a registered device, a valid MAC and an SOS frame
- Never equates a send with a device echo or a human decision
- Uses the same triage rules only after complete observations

### Overpass

[overpass.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/overpass.test.ts)

- Reads a captured answer for Kurla, Mumbai, into the water map shape
- Refuses an answer that is not a list of map elements
- Looks the water up, counts it as a factor, and says where it came from
- Looks a place up once and remembers a place with no water near it
- Still answers when the map cannot be read, says so, and tries again next time
- Never looks water up while assessing every place in a row

### Photo

[photo.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/photo.test.ts)

- Reads the two answers, wrapped in a result or not
- Refuses an answer that is missing, out of range, or names an unknown depth
- Is trusted only when the model is sure either way
- Lets one report reach high when the photo shows the depth it claims
- Never lets one report reach severe, whatever the photo shows
- Leaves a report at watch when the photo is unclear or shows shallower water than claimed
- Sets aside a report whose photo shows no water
- Stores the verdict with the report and none of the photo
- Keeps the report without a verdict when the check fails or is not configured
- Rejects something that is not an image, and one that is too large

### Production

[production.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/production.test.ts)

- Treats a burst that overflows drains as heavy rain although the day total is moderate
- Leaves the same total spread over the day as moderate
- Ranks facts, not what the sender would pick
- Makes the deciding facts P1 whatever the score
- Names every point it adds
- Rejects counts that do not add up
- Lets a status only move forward, or close
- Round-trips through one short SMS
- Explains what is wrong with a malformed code
- Creates a request once, however many copies arrive
- Lets the sender update with their token, and re-triages
- Queues requests for rescuers by priority, behind the ward key
- Moves a request forward and shows the rescuer note to the sender
- Takes an SOS by SMS and always answers with a reply to text back
- Fails fast after repeated failures and lets one trial through after the cooldown
- Answers from the last forecast when the source is down, says so, and does not cache it
- Fails when the kept forecast is too old to act on
- Names an optional source that failed
- Lays out cells evenly over the bounds
- Fetches rain once per weather area, caps new terrain per run, and stores the grid

### Reservoirs

[reservoirs.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/reservoirs.test.ts)

- Reads the bulletin for the day of the 2015 flood
- Reads the bulletin for the day Cyclone Michaung hit and leaves out the total row
- Refuses a page that is not the bulletin instead of returning nothing
- Ignores a reservoir that is neither nearly full nor releasing heavily
- Counts a nearly full reservoir once
- Counts a heavy release double and says how much, where, and when
- Applies only to streets within 500 m of the river
- Makes very heavy rain severe beside a river whose reservoir is releasing
- Sets no floor for a reservoir that is only nearly full
- Holds a riverside street at high for a heavy release, with no rain at all
- Holds it at severe for a release the size of December 2015
- Leaves a street far from the river alone
- Does not repeat itself where the rain already reaches the same level
- Measures to the named river, not to closer water with another name
- Lets one report raise the level to watch, and no further
- Needs two reports that agree to reach high or severe
- Ignores reports that are far away, old, or of no water
- Raises a dry forecast and puts the reason first
- Never lowers a level the forecast already set higher

### Snapshot

[snapshot.test.ts](https://github.com/gowtham472/vellam/blob/432069e/tests/snapshot.test.ts)

- Assesses every listed locality and stores the result for the map
- Stays silent while the forecast is dry
- Alerts once when risk appears, not again while it lasts
- Refreshes silently without swallowing the next alert or reading personal watches
- Retries a place that failed, and names one that failed twice instead of failing the city
- Covers the major cities live, and only the Chennai localities in a replay
- Fails outright only when no place at all can be assessed
- Stores a replay under its date and never alerts for the past
- Subscribes a valid address and asks it to confirm
- Watches one street, storing the place without the address
- Tells an address that is already subscribed how to change its street
- Alerts the watchers of a street once when it reaches high risk
- Rejects something that is not an email address

## 69 · What the verification established

### Release record

The dashboard and Pages rollout used the two-board design. The release checks covered the TypeScript project, Android build and tests, simulated gateway and relay, browser paths and workbook. The recorded local suite had 191 tests in 16 files. The designer adds 15 scenario checks and tests 434 endpoint choices across both assemblies. These counts measure checks, not households.

The three A4 pages were rendered and the poster QR decoded to the local root. A physical phone still needs to scan the printed copy, stay associated without internet and enter a valid drill code. Browser tests cannot catch antenna orientation, a charge-only cable or a battery that sleeps. Keep the two evidence records separate.

### How to repeat or challenge this handbook

1. Inspect the exact data, control or protocol in the linked source at revision 432069e.
2. Match dates, city pack, forecast source and rule version before comparing results. Preserve the reason for a changed answer.
3. Use integration checks before a hardware rehearsal. Compare case state at all three locations. Record any stalled or unverified cases.
4. Keep an independent record of physical tests. Revise claims only after observing both delivery directions under the proposed conditions.

### Primary project references

- [README.md](https://github.com/gowtham472/vellam/blob/432069e/README.md)
- [architecture.md](https://github.com/gowtham472/vellam/blob/432069e/docs/architecture.md)
- [technical-guide.md](https://github.com/gowtham472/vellam/blob/432069e/docs/technical-guide.md)
- [relay-uart.md](https://github.com/gowtham472/vellam/blob/432069e/docs/field/relay-uart.md)
- [README.md](https://github.com/gowtham472/vellam/blob/432069e/gateway/drill/e220/README.md)
- [data-sources.md](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/data-sources.md)
- [imd.md](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/imd.md)
- [decision-log.md](https://github.com/gowtham472/vellam/blob/432069e/docs/accuracy/decision-log.md)
- [city-data.md](https://github.com/gowtham472/vellam/blob/432069e/docs/city-data.md)
- [phone-drill.md](https://github.com/gowtham472/vellam/blob/432069e/docs/phone-drill.md)
- [offline-research.md](https://github.com/gowtham472/vellam/blob/432069e/docs/offline-research.md)
- [decison.md](https://github.com/gowtham472/vellam/blob/432069e/decison.md)

The linked project materials and developer notes were adapted into this handbook. Product links are supplier references. Confirm availability and prices before ordering.
