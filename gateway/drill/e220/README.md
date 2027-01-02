# Vellam offline SOS · ESP32 and E220 drill

**Fictional tickets only.** This is a supervised point-to-point experiment. The Android APK, resident HTML and MicroPython firmware are implemented. Only software checks have run. Do not rely on this drill for emergency communication.

A phone uses the ESP32 hotspot **or** the Android BLE screen. The same ESP32 stores the request in flash and polls the ward through a transparent E220 UART link. The ward ESP32 passes frames to the laptop over USB. Only the loopback [SQLite desk](../../../engine/scripts/offline/desk.ts) signs a receipt after saving the case. Replies take the reverse path. There is no router, external API, SIM or cloud dependency for this drill.

## Test without radios

Use Node 24 and Python 3.12 from the project root. Stop any other drill desk first.

~~~powershell
python gateway/drill/e220/check_relay.py
node gateway/drill/e220/check_page.mjs
~~~

The first exercise uses the firmware handlers, fragmented UART bytes, USB bridge logic, actual UDP, Node, SQLite and operator HTTP actions. Flash, GATT and the radio path are simulated. The second runs the page script with simulated controls and responses. Neither measures real reception, latency or power.

## Prepare once before going offline

1. Follow the [board and wiring guide](../../../docs/field/relay-uart.md). Use two dedicated 30-pin ESP32-WROOM boards with matching E220-900T22D modules. Fit antennas before power. Use the standard [ESP32_GENERIC MicroPython firmware](https://micropython.org/download/ESP32_GENERIC/) on both. Check the board identity before flashing. The loader replaces main.py and its drill modules. Keep the ward board separate from the relay that holds the roster.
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

### Radio gate

Both boards start with M0 and M1 high. The firmware reads registers 00–05 at 9600 8N1. It never programs radio settings. Read the [manufacturer manual, sections 6–7](https://robu-prod-media.s3.ap-south-1.amazonaws.com/uploads/2024/07/E220-900T22D_UserManual_EN_v1.2.pdf#page=13) and the [project radio precautions](../../../docs/field/relay-uart.md). **Do not transmit on factory settings.** Have the lab confirm equipment approval, antenna, frequency, bandwidth, power, duty limits, minimum send interval and identical stored configuration at both ends. Verify the USB-fed supply and AUX. Never treat the software check as permission to transmit.

Only after that review, record the six approved register bytes as 12 lower-case hex characters in `radio.json` under `registers` (omit the C1 00 06 header). Set `interval_ms` to the reviewed minimum in milliseconds, at least 5000 and at most 3600000, and `reviewed` to true. Reload both roles. A mismatched readback, unready AUX, factory channel, unsupported UART mode, appended RSSI, fixed addressing or 32-byte subpackets blocks the link. The firmware restricts channels to 15 or 16 and requires a matching reviewed profile. Verify any additional module settings separately. If locked, the monitor shows the register response at startup. Close the monitor before running the bridge.

## Run the physical check

Unplug internet, disable mobile data and start two laptop terminals from the repository root. Use the actual ward USB port.

~~~powershell
python gateway/drill/e220/setup_drill.py desk
~~~

~~~powershell
python gateway/drill/lora/bridge.py COM9
~~~

Open **http://127.0.0.1:8790/** on the laptop. The bridge only forwards authenticated protocol frames to the desk on loopback UDP 8791. No remote desk exposure is needed.

1. **Wi-Fi.** The relay starts in Wi-Fi mode. Join VELLAM-DRILL with the card password, stay connected without internet and open **http://192.168.4.1/**. Enter ticket A, check it, then send once. Keep the page visible. Queued means the relay saved it. Saved at ward means the ward committed it. Mark it seen at the desk and wait for **Operator acknowledged** on the phone. Verify the desk's echoed state also advances. The phone sends the echo on the next poll. It does not prove a human read the message.
2. **Change mode.** With the board already running, hold BOOT for at least two seconds and release. The relay reboots into the other mode. Wait for startup. GPIO2 is steady in Wi-Fi and blinking in BLE on boards with a suitable LED. The mode persists. Do not hold BOOT during power-up. Switching is manual and disconnects the old interface.
3. **Bluetooth.** Turn off phone Wi-Fi, enable Bluetooth and open SOS → Offline relay drill. Allow Nearby devices, or location on older Android versions, and tap Check again. Check ticket A over BLE. It must return the same house and state. Disconnect and send ticket B via Bluetooth. Keep the screen open. Mark B seen on the laptop and verify the acknowledgement over BLE, then switch to Wi-Fi and check B. Test one nearby relay and one BLE client at a time.
4. **Failure checks.** With a fresh ticket, stop the bridge, send and reboot the relay. It must remain queued. Restart the bridge with `--drop-first`. The next retry must recover the saved reply without a second case. Test team confirmation and end of drill separately. Verify no cross-ticket changes. Stop if a wrong case or false receipt appears.

## Protocol and limits

Each request is one ASCII action (S, Q or the ward state digit 1–4 echoed after display), 12 ticket characters and six hex correlation characters. The response contains those six characters, a four-character house label and one status digit. The states are idle, queued, saved, seen, team confirmed and ended (0–5). A BLE write uses characteristic 8a781641-96b8-43c6-9c84-731e9402b310, then the phone reads 8a781642-96b8-43c6-9c84-731e9402b310 on service 8a781640-96b8-43c6-9c84-731e9402b310. Stale correlation values cannot update the screen.

Radio messages use the existing 26-byte [drill protocol](../wire.py) encoded as ! plus 52 hex characters and LF. The relay retries in round-robin order with jitter until closure and repeats phone echoes up to three times per update or reboot. Latency grows with active tickets. The ward uses its existing operator triage. The relay carries no personal details, live conditions or priority data. There is no automatic dispatch or cloud forwarding.

Tickets grant access to one case. The local HTTP page and unpaired BLE drill do not authenticate the relay to the phone. Keep the exercise isolated. The relay holds test keys in flash. Lost or compromised boards, spoofed local endpoints, concurrent load, stalled links, power endurance and physical coverage need separate testing. A cached response only establishes the last verified ward state.
