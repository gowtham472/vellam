# Vellam offline button drill

This is the earlier button experiment. Use the [shared E220 relay drill](e220/README.md) for Wi-Fi and Android BLE with a ward radio, or the [local Wi-Fi drill](../../docs/phone-drill.md) for a laptop-only desk.

**For a distant ward office, follow the [two-way 433 MHz LoRa build](lora/README.md).**
It uses a different registration, firmware and two physical transceivers, with an optional third relay.
The Wi-Fi instructions below are for the separate building-scale exercise.

This is an isolated **training system** for one operator, one physical button and a bench sender. It never contacts the public API, AWS, a rescue team, an SMS gateway or a weather service. Use synthetic cases only. The [research and cost review](../../docs/offline-research.md) separates the present local Wi-Fi link from the proposed private LoRaWAN network.

## Run now without buying parts

From the repo root, use Node 22.18+ with built-in SQLite and Python 3.10+. Tested on Windows with Node 24.18 and Python 3.12. No npm or Python dependencies are required for this path.

**Terminal 1**

```sh
npm run offline
```

Open [the desk on this computer](http://127.0.0.1:8790/) using the numeric address. The equivalent direct command is `node engine/scripts/offline/start.ts`.

**Terminal 2**

```sh
python gateway/drill/press.py --drop-first
```

Use `python3` on Raspberry Pi OS. Keep the sender running. It intentionally ignores its first reply, retries with the same number, then prints each verified change for up to 120 seconds. The same number can be replayed with `--seq NUMBER`. Use only one bench process at a time. Its counter is the Unix second for convenience, so two launches in one second or a clock rollback can reuse an ID. The ESP32 uses persistent storage instead.

1. Watch **one** call appear. The button’s reply may still be unconfirmed. A second entry for the same number is a failure.
2. Click **Mark seen**. Watch the terminal change to `SEEN` and the screen show the corresponding device confirmation.
3. Optionally click **Record conditions**. Enter CHEST, 2 people, 1 child, 0 older adults, 0 with disability, rising yes, medical no, injury no, can move up yes. Expect P1 and an explanation. Missing observations stay unscored. These are fictional exercise inputs.
4. Have a teammate read the case number back as a mock acceptance. Choose **Record team acceptance** and enter `TEST-01`. Watch for `TEAM_CONFIRMED`. This is an operator record and does not contact any team.
5. Choose **End drill**, then **Record**. Expect `DRILL_ENDED`. The row stays in history. This action makes no claim of rescue.
6. Repeat and stop the desk with Ctrl+C after storing a call. Restart it from the same folder. The same call should return. A missing or stale view must never be read as an empty ward.

With the interactive desk stopped, run the isolated check. It uses temporary keys, temporary SQLite, the same local ports and a forced shutdown of its own child process. It never opens your ordinary drill database.

```sh
python gateway/drill/check.py
```

Run in a normal Python interpreter with assertions enabled. A successful run reports 500 unique sequential calls and 100 discarded first replies. These are loopback software tests. They do not measure Wi-Fi, LoRa or battery performance.

## Build the phone-free test

**Equipment** — a borrowed Pi with onboard Wi-Fi, storage, display, keyboard, mouse and tested backup supply, a classic ESP32-WROOM 30-pin development board with its own USB supply, a momentary normally open switch, four LEDs, four 470 Ω resistors, jumpers and labels. The pins below are for a classic ESP32. They are **not a Heltec V3 pinout**. Confirm board markings, power requirements and radio approvals first. Use a dry low-voltage bench.

### 1 · Prepare the Pi in advance

Put this repo and a supported Node runtime on the Pi. Keep the repo private to the operator. Use a local screen and keyboard when configuring Wi-Fi since switching modes disconnects existing connections. In a lab-approved Raspberry Pi OS NetworkManager setup, set the correct WLAN country, unplug the WAN cable and remove any mobile backhaul. Use an isolated 2.4 GHz hotspot with a unique password. For example in Bash on the Pi, use the actual interface listed by `nmcli`.

```sh
nmcli device status
read -rsp 'Drill Wi-Fi passphrase: ' DRILL_PASS
sudo nmcli device wifi hotspot ifname wlan0 con-name vellam-drill ssid VellamDrill band bg password "$DRILL_PASS"
unset DRILL_PASS
ip -4 -brief address show wlan0
ip route
```

[Raspberry Pi hotspot guide](https://www.raspberrypi.com/tutorials/host-a-hotel-wifi-hotspot/) · [Network configuration](https://www.raspberrypi.com/documentation/computers/configuration.html). The hotspot can share an existing uplink. Check there is no default route to the internet and no second uplink. Confirm 2.4 GHz availability on the Pi. Note the actual private IP **without** the slash suffix. Replace 10.42.0.1 below if different.

```sh
node engine/scripts/offline/start.ts 10.42.0.1
```

Open the local screen at [127.0.0.1:8790](http://127.0.0.1:8790/). HTTP is deliberately loopback-only because this drill has no individual operator accounts or TLS. Only button UDP port 8791 listens on the specified isolated interface. Use `python3 gateway/drill/press.py --desk 10.42.0.1 --drop-first` on the Pi for a local check of that binding. This still runs on the Pi itself. Only the physical ESP32 tests the over-air path.

### 2 · Prepare the button

With USB power disconnected, connect the push switch between GPIO27 and GND. It uses the internal pull-up. Connect each output to its own resistor, then to the LED anode. Each cathode goes to GND. Use positions and large text labels, plus a tactile mark on the switch. Test accessibility with users before adopting the design.

| GPIO | Label | Meaning |
|---|---|---|
| 25 | No confirmation | Flashing during the first 10 seconds, steady afterwards while retries continue |
| 26 | Saved | Desk has stored the request |
| 33 | Seen | Operator has marked it seen |
| 32 | Team accepted | Operator recorded a drill team’s acceptance |

All lamps are off at idle, following drill closure **or with no power**. This ambiguity is a known limitation. Add a self-test, independent fault indication, nonvisual feedback and a battery monitor before field use. The last verified status stays displayed if a later poll fails. It cannot establish that the desk is still connected.

Prepare MicroPython and the package while internet is available or from an approved local mirror. See [ESP32_GENERIC firmware and flashing instructions](https://micropython.org/download/ESP32_GENERIC/), [mpremote](https://docs.micropython.org/en/latest/reference/mpremote.html), [micropython-lib HMAC](https://github.com/micropython/micropython-lib/blob/master/python-stdlib/hmac/hmac.py), [ESP32 NVS](https://docs.micropython.org/en/latest/library/esp32.html) and [Wi-Fi](https://docs.micropython.org/en/latest/esp32/quickref.html). Use a dedicated board and preserve any existing firmware before replacing it. Confirm that the selected MicroPython build includes SHA-256.

The first run creates **two distinct** random registrations under ignored `gateway/drill/local/`. Copy only `button.json` from the selected Pi to the physical button. Keep `bench.json` for the software sender. Create the following local file as `gateway/drill/local/wifi.json` with the actual hotspot address and a private passphrase. Never commit these files or include them in a demo video.

```json
{"ssid":"VellamDrill","password":"REPLACE_WITH_PRIVATE_PASSPHRASE","desk":"10.42.0.1"}
```

Using the prepared board connected over USB to the provisioning machine, run the following from the repo root. Select the correct serial port with `mpremote connect PORT` if there is more than one attached board.

```sh
mpremote mip install hmac
mpremote fs cp gateway/drill/local/button.json :button.json
mpremote fs cp gateway/drill/local/wifi.json :wifi.json
mpremote fs cp gateway/drill/wire.py :wire.py
```

**Once per brand-new registration only**, initialise the counter. Reinitialising an existing registration can cause wrong or stale receipts. If persistent state is lost retire the ID and issue a new registration and key, with the old key removed from service.

```sh
mpremote exec "import esp32; n=esp32.NVS('vellam'); n.set_i32('call',0); n.commit()"
mpremote fs cp gateway/drill/main.py :main.py
mpremote reset
```

Check serial output and a full test before detaching the data cable. Release the button once after boot, then hold it for three seconds. An active incident survives a restart via NVS. Another long press during an active drill polls that case. Only an authenticated end state allows a fresh counter. Disconnect the provisioning computer and repeat using an independent USB supply. The demonstration needs no resident phone, laptop gateway, internet, hotspot from a phone or existing router. Stop the trial if a hold fails silently, a lamp misleads, or the board loses power. The firmware was syntax-checked and its packet code tested with CPython. It has **not** run on physical hardware here.

### 3 · Keep the protocol boundary clear

| Bytes | Field |
|---|---|
| 0 | Version 1 |
| 1 | 0 for request or status poll, 1–4 for desk states, 129–132 for their one-way echoes |
| 2–5 | Random registered device ID, big endian |
| 6–9 | Nonzero incident counter, big endian |
| 10–25 | First 16 bytes of HMAC-SHA-256 over the preceding 10 bytes, per-device 32-byte key |

The receipt is authenticated for the same ID and counter. A repeat asks for the latest stored state. An echo cannot create an incident or trigger an additional reply. The desk ignores unknown old counters, future-state echoes, invalid tags and unregistered devices. No address or medical details travel in these packets. HMAC does not encrypt them. SQLite and the configuration files are local and unencrypted. There is no production identity, deletion policy, relay, message replication, cloud sync, multi-operator arbitration, automated welfare check or LoRa adapter here.

Each unconfirmed attempt uses a growing Wi-Fi retry delay up to about 31 seconds with jitter. After a reply the device polls roughly every 5–6 seconds. The 200 ms receive timeout, power draw and error handling require bench measurement. This traffic schedule is **Wi-Fi only**. In a future LoRaWAN adapter queue the application receipt only after commit, use the device’s receive windows and combine status echoes with later uplinks. Test actual downlink limits and reboots before deployment.
