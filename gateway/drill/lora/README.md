# Vellam | Two-way LoRa to the ward office for under ₹5,000

This guide covers the earlier radio experiment. Residents now use the [phone-only Wi-Fi drill](../../../docs/phone-drill.md). Connecting that service to a distant ward by LoRa remains future work.

**One home, one ward desk, one optional relay. Supervised drill only.** Firmware and desk software are included. The physical radios, their approval status and the distance between your sites have not been tested. Do not depend on this system for an emergency.

```text
HOME                                      WARD OFFICE
3-second button → ESP32 → Ra-02  ─LoRa→   Ra-02 → ESP32 → USB → Pi → SQLite
4 labelled lamps ← ESP32 ← Ra-02 ←LoRa─   Ra-02 ← ESP32 ← USB ← Pi ← operator
                   └──────── status echo back to the desk ────────────→
```

The Pi and its screen sit at the ward office. Place the ward radio by a safe, elevated, unobstructed window within USB cable reach of the Pi. Both radios are transceivers. They take turns on the same channel. The Pi only needs its own internal loopback interface. No router, Wi-Fi access point, smartphone, SIM, internet, LoRaWAN gateway, AWS account or laptop gateway is needed at run time.

## 1 · Buy these parts

Ask for **two identical sets** of the first three lines. Prices are Indian web listings or spending allowances checked for this plan on 29 December 2026. Verify dispatch, taxes, stock, SKU and the delivered total before payment. No order has been placed.

| Quantity | Exact part | Line budget |
|---|---|---:|
| 2 | [Robocraze TIFCC0162](https://robocraze.com/products/nodemcu-32-wifi-bluetooth-esp32-development-board30-pin), classic ESP32-WROOM 30-pin development board, CP2102 USB bridge, 4 MB flash, ₹434 each | ₹868 |
| 2 | [TechyTron TT-8EC9C70AACA4](https://www.techytron.in/product/ai-thinker-sx1278-lora-ra-02-long-range-wireless-module-for-iot-with-breakout-board), Ai-Thinker Ra-02 SX1278 433 MHz **SPI with breakout** and IPEX socket, ₹406 each | ₹812 |
| 2 | [Autobotix 433 MHz 3 dBi spring antenna for Ra-02](https://www.autobotix.in/product/lora-antenna-3dbi-ipex-spring-for-ra-02-module/), 50 Ω, U.FL/IPEX plug, ₹24 each | ₹48 |
| 2 | USB-A to Micro-USB **data** cables for the listed CP2102 boards, about 1 m. Confirm actual socket. | ₹240 allowance |
| 1 set | 2 small perfboards, one 40-pin 2.54 mm male header strip, 20 short insulated jumpers or hookup wire | ₹250 allowance |
| 2 of each | 100 µF electrolytic capacitor rated at least 6.3 V and 100 nF ceramic capacitor | ₹120 allowance |
| 1 set | Large normally-open momentary push button, 4 LEDs (red, amber, blue, green), 4 × 470 Ω resistors, labels | ₹150 allowance |
| | Delivery, small parts and contingency | ₹500 allowance |
| | **Two endpoints** | **₹2,988** |

Borrow a **Raspberry Pi 4 with 64-bit Raspberry Pi OS Desktop**, microSD, screen, keyboard, mouse, Pi power supply, home USB power bank, soldering tools and multimeter. Backup power at the office must support the Pi **and** screen. This is a dry lab budget. Buying the Pi and all power equipment separately is outside the estimate.

**If the direct path fails**, add one identical ₹434 ESP32, ₹406 breakout, ₹24 antenna, ₹120 cable and ₹150 for the same capacitors, headers, small board and wire. Borrow another power bank. Total **₹4,122**, leaving ₹878. The intermediate site needs permission, independent power and a tested path to both ends. The relay mode is a deliberate alternative to direct mode, with one additional hop. It is not automatic failover.

**If the ₹406 breakout is unavailable**, [Robocraze's SmartElex Ra-02 breakout](https://robocraze.com/products/smartelex-lora-module-ra-02-sx1278-433mhz-wireless-transmission-breakout-board) listed ₹861. Two at that price bring the direct build to ₹3,898. Three at that price exceed the cap. Confirm a fitted Ra-02, header pitch and IPEX connector with the seller. Skip raw SMD-only Ra-02 modules, ordinary 433 MHz ASK transmitter/receiver kits, UART E32 modules, 868/915 MHz boards and RP-SMA antennas for this build.

### Before ordering or transmitting in India

This is a separate **433 MHz raw LoRa** design. It will not interoperate with the 865 MHz plan, Heltec SX1262, Meshtastic or LoRaWAN. The [DoT Gazette G.S.R. 347(E), 9 May 2022, rule 3 row 1 and rule 5](https://www.eservices.dot.gov.in/sites/default/files/circular-notifications/the-use-of-low-power-radio-frequency-devices-in-the-frequency-band-433.05-to-434.79-mhz-exemption-from-license-rules-2022.pdf#page=5) gives a conditional shared-use option at 433.05–434.79 MHz, 10 mW ERP maximum, duty cycle ≤10%, EN 300 220 and equipment type approval. Interference protection is unavailable. Avoid treating a shop listing, chip maximum or a configured power setting as authorisation.

Ask the seller or college RF lab for the applicable Indian [WPC ETA](https://www.eservices.dot.gov.in/equipment-type-approval-eta) for the precise radio/assembly, whether the intended antenna, firmware and use are covered, and confirmation of measured ERP, bandwidth, duty accounting and any current requirements. If they cannot document coverage, keep to the software checks or arrange an authorised lab setup before radiating. Approval or lab costs are excluded. No specific product approval has been verified.

The fixed test profile uses **433.920 MHz, SF9, 125 kHz, coding 4/5, preamble 8, explicit header, CRC, sync 0x12**, nominal PA_BOOST +5 dBm. Allowing for a listed 3 dBi antenna, nominal ERP is 5 + 3 − 2.15 = 5.85 dBm (about 3.85 mW) before feed losses and tolerances. Verify it. The advertised maximum 18–20 dBm is inappropriate here. A 26-byte packet takes about 206 ms, or 226 ms for a 27-byte wrapped packet, by [Semtech §4.1.1.7](https://cdn.sparkfun.com/assets/7/7/3/2/2/SX1276_Datasheet.pdf#page=31). Firmware spaces its own transmissions by at least 3.2 s after each send, approximately 6.6% or less at this fixed profile in steady operation. Re-evaluate if the profile changes.

## 2 · Wire both boards identically

Remove USB power before working. Use the **GPIO numbers on the board**, not header position. Ask your lab to solder headers if the breakout arrives without them. Keep SPI wires under about 10 cm. Fit both antennas first and never transmit into an open antenna connector. Support the cable so it cannot lever off the miniature socket.

| Ra-02 SPI breakout | ESP32 30-pin board |
|---|---|
| 3.3V or VCC | 3V3 only |
| GND, all available ground pins | Common GND |
| SCK | GPIO18 |
| MISO | GPIO19 |
| MOSI | GPIO23 |
| NSS / CS | GPIO21 |
| RST / RESET | GPIO22 |
| DIO0–DIO5 | Leave open. The driver polls interrupt flags over SPI. |
| IPEX socket | 433 MHz antenna, gently pressed straight down |

Place both capacitors in parallel directly between radio 3V3 and GND. Electrolytic **negative stripe to ground**. Use the ESP32 board's regulated 3V3 output only if it can support the radio in addition to the ESP32. Check rail stability during TX. If it droops, fix the supply and wiring before making range measurements. Never feed the Ra-02 from VIN/5V. [Ai-Thinker electrical specifications](https://docs.ai-thinker.com/_media/lora/docs/c048ps01a1_ra-02_product_specification_v1.1.pdf) · [MicroPython ESP32 SPI](https://docs.micropython.org/en/latest/esp32/quickref.html).

**Home only**

| ESP32 | Connection or label |
|---|---|
| GPIO27 | Push button to GND. Normally open, internal pull-up. |
| GPIO25 | Red LED, sending or no fresh confirmation |
| GPIO26 | Amber LED, saved by the ward Pi |
| GPIO33 | Blue LED, operator marked seen |
| GPIO32 | Green LED, operator recorded team acceptance |

Each LED gets its **own** 470 Ω resistor between the GPIO and the long leg (anode). Short leg (cathode) to GND. Label the positions. The amber LED establishes only that the local database has the call. Green never means rescued. If red lights beside another LED, that other LED is the last known state and contact is currently unconfirmed. All lamps off can mean idle, end of drill or power loss. This prototype lacks battery supervision.

## 3 · Prepare the ward Pi and program the boards

Use the same Pi for provisioning and for the drill. The installation needs internet once to obtain software. Run the following from the root of the repository or unpacked kit, where `engine/` and `gateway/` are visible. Use a local screen. You do not need to build the web app or run npm install.

On a clean 64-bit Raspberry Pi OS system with `uname -m` showing `aarch64`, install Python tools and a current Node 24 LTS runtime. If `node --version` already shows Node 24, skip the Node download. The following example uses [Node 24.18.1 ARM64](https://nodejs.org/en/blog/release/v24.18.1). Use a currently patched Node 24 build for ongoing work.

```sh
sudo apt update
sudo apt install -y python3-venv curl xz-utils
curl -fLO https://nodejs.org/dist/v24.18.1/node-v24.18.1-linux-arm64.tar.xz
curl -fLO https://nodejs.org/dist/v24.18.1/SHASUMS256.txt
grep ' node-v24.18.1-linux-arm64.tar.xz$' SHASUMS256.txt | sha256sum -c -
```

Continue only after the checksum reports OK. If using the downloaded runtime, run the export in every new terminal from the same kit root.

```sh
tar -xf node-v24.18.1-linux-arm64.tar.xz
export PATH="$PWD/node-v24.18.1-linux-arm64/bin:$PATH"
node --version
python3 -m venv gateway/.venv
source gateway/.venv/bin/activate
python -m pip install 'esptool>=5,<6' mpremote pyserial==3.5
node engine/scripts/offline/start.ts
```

Confirm the desk appears at [http://127.0.0.1:8790/](http://127.0.0.1:8790/). Stop the desk with Ctrl+C to run the tests. It has created `gateway/drill/local/lora.json`, the dedicated button registration. Protect this file and the database. No real home information belongs in the kit.

```sh
python gateway/drill/lora/check_lora.py
python gateway/drill/check.py
python gateway/drill/lora/check_50.py
python gateway/drill/lora/burst50.py
```

These checks need no radios. The first uses a simulated radio, UART and clock against the actual desk. The second sends 500 sequential loopback calls. The third uses 50 independent temporary registrations with the same call number and tests lost replies and targeted team status. All three need the desk ports free. The last models a proposed radio schedule. **The installed boards still use individual replies.** See the [50-house Q&A](../../../decison.md#burst).

### Flash MicroPython on each new board

Download [ESP32_GENERIC v1.29.0](https://micropython.org/download/ESP32_GENERIC/), the standard main **.bin** for classic 4 MB WROOM, and save it in the kit root as `esp32.bin`. Avoid the S3, C3, OTA and app-bin files. Connect only the target board to the Pi at a time. Use `python -m serial.tools.list_ports -v` to identify its CP2102 device. Change the port in every command if needed. Your user needs permission to access the serial port.

**The erase command wipes that board. Use it once per new dedicated board, after preserving any existing project.** Never erase a deployed button and reuse its counter and key. To change the ward role simply re-run the loader without erasing.

```sh
python -m serial.tools.list_ports -v
PORT=/dev/ttyUSB0
python -m esptool --chip esp32 --port "$PORT" erase-flash
python -m esptool --chip esp32 --port "$PORT" --baud 460800 write-flash 0x1000 esp32.bin
```

If flashing hangs at Connecting, hold BOOT and briefly tap EN, releasing BOOT when writing starts. Retry at 115200 if necessary. Tap EN once after flashing. [Espressif flash commands](https://docs.espressif.com/projects/esptool/en/latest/esp32/esptool/basic-commands.html) · [MicroPython serial tools](https://docs.micropython.org/en/latest/reference/mpremote.html).

### Assign the roles

Run **only the appropriate pair** of commands on each board, then unplug it and label it. The check copies the RF driver, reads chip ID 0x12 and checks the register profile without intentional transmissions. If it fails, check the wiring. Fully loading a role enables operation. Confirm approvals before taking that step.

**Board A, home** — attach the switch and LEDs. The loader installs the MicroPython HMAC library from the package index, checks packet compatibility and provisions the persistent counter and individual key. Do this while provisioning internet is available.

```sh
python gateway/drill/lora/load.py home "$PORT" --check-only
python gateway/drill/lora/load.py home "$PORT"
```

**Optional numbered drill homes.** Skip this for the single-button build. For multiple boards, replace the default home loading step with a separate numbered registration per board. First start the desk once to initialise the local folder, then stop it. Create the list once with the desired count (1–50). These commands show two home boards. Run each load only with the correct new board attached, after flashing and checking SPI. Recheck the port between boards.

```sh
python gateway/drill/lora/enrol.py 2
python gateway/drill/lora/load.py home "$PORT" --house H001
# Unplug H001, label it, connect H002 and verify its port before continuing.
python gateway/drill/lora/load.py home "$PORT" --house H002
```

The desk reads the numbered files in `gateway/drill/local/homes/` at startup. Check its reported count and test each label individually against a private installation list. Never assign the same file to two boards. Re-running enrolment refuses to overwrite an existing directory. Preserve the registry and database. Numbered enrolment changes identity only. It does not enable grouped transmissions, add radio capacity or provide a validated 50-house alarm service.

**Board B, ward** — flash the second board with the same generic image, then load its role. Keep it plugged into the Pi. Only the Pi stores the desk database and keys.

```sh
python gateway/drill/lora/load.py ward "$PORT" --check-only
python gateway/drill/lora/load.py ward "$PORT"
```

## 4 · Operate with the internet disconnected

Remove Ethernet and disable Wi-Fi on the Pi. Neither ESP32 starts Wi-Fi. Power A from the borrowed USB bank, B from the Pi. Make sure both antennas remain connected. Use two terminals at the kit root on the Pi.

**Terminal 1** — add the Node export from above if needed, then start the desk.

```sh
node engine/scripts/offline/start.ts
```

**Terminal 2** — point the serial bridge at the actual ward port.

```sh
gateway/.venv/bin/python gateway/drill/lora/bridge.py /dev/ttyUSB0
```

Watch for `READY WARD 433920 SF9 RX DIRECT` within 15–20 seconds. Open [the desk](http://127.0.0.1:8790/) locally. UDP 8791 is used only between two processes inside the Pi. The home-to-ward distance is covered entirely by LoRa.

1. Start several metres apart. Release the switch after boot and hold for 3 seconds. Red lights. A signed 26-byte request carries an opaque ID and a persistent counter. Conditions remain unknown.
2. The desk commits before replying. Only its authenticated response lights amber. The home sends back an echo so the operator can see which reply reached the button.
3. Click **Mark seen**. On the next poll expect blue. Have a mock team repeat the house code **and** case number, select **Record team acceptance** and enter `TEST-01`. Expect green. Allow roughly 15–20 seconds per change with a healthy link. These are polled replies, not instant push messages.
4. Select **End drill** and wait for the home lamps to clear. Keep both ends on until then. A second hold while the case is still active does not create a second alert.
5. Restart the bridge with `--drop-first` to deliberately suppress the first reply of a new exercise. Expect red followed by amber on retry and only one desk row. Stop the desk completely for a separate test. Red must remain on with no new confirmation. Restart the desk and watch the same counter recover.

Unconfirmed exchanges wait up to 8 seconds for a return then back off by 5, 10, 20, 40 and at most 60 seconds plus jitter. A healthy link polls 12–14 seconds after its echo. **No reply means unconfirmed.** A dashboard action alone cannot prove the person saw it.

## 5 · If the ward is too far away

Try both endpoints at safe, higher, outward-facing windows first. Keep antennas similarly oriented and clear of metal. Do not rely on a distance printed on a shop page. With consent, choose an intermediate site where a third radio can hear both ends. Test each leg. No roof access or testing during flooding is necessary.

Use the same wiring without LEDs or a switch on C. Stop the bridge before programming. Activate the Python environment again if needed. Flash the generic image on C, then run the first command on C. Unplug C, reconnect B and run the second command on B without reflashing MicroPython.

```sh
python gateway/drill/lora/load.py relay /dev/ttyUSB0
python gateway/drill/lora/load.py ward-via /dev/ttyUSB0
```

Leave A unchanged. Run C on independent power at the intermediate site. Restart the bridge with B connected. Verify `RX RELAY`. The relay wraps each home packet once and returns only a matching desk response. The button verifies the original desk authentication. The relay has no registration key. In this test B ignores direct packets, so powering C down must break the return path. Restore C and verify recovery. To revert, switch off C and load `ward` onto B again. Do not deploy multiple repeaters.

**Range acceptance** — after the bench test, move out in stages to the actual home and office. Log 30 distinct completed attempts at each candidate placement, including the worst indoor location, with office backup power and with the relay if needed. Record failed presses too. As a provisional screen, look for at least 29/30 correct saved replies within 60 seconds and zero false confirmations. Verify blue and green separately. Do not commission a location that fails. A passing drill cannot establish emergency-grade availability.

**Limits** — one sender, supervised mock team, visible identifiers with authenticated payloads, open local screen on the Pi, no automatic failover, no certified enclosure or operational rescue service. The repeater forwards without authenticating locally, so unrelated traffic can consume its capacity. Wrong or missing keys prevent the desk from accepting the case. The code has been compiled and exercised with simulated hardware. Actual RF performance, USB timing, GPIO, supply stability, antenna matching and field range still need tests.
