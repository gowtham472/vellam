# VELLAM | Two-day radio prototype

**2 January 2027.** The [shared relay firmware and drill instructions](../../gateway/drill/e220/README.md) now cover both boards, the Android BLE client, Wi-Fi page and acknowledgement tests. The wiring and radio path still need physical verification.

**1 January 2027 · Indoor test proposal · India**  
[Supplier CSV](relay-uart-quote.csv) · [Shared relay design](../architecture.md#offline-sos-design) · [Previous integrated alternative](relay-purchase.md)

Use two identical ESP32 and E220 pairs. The phone and ward laptop are excluded from this order. The laptop needs an available USB-A port. The target is one direct bidirectional radio link with Wi-Fi and BLE access at the resident end. No external router, separate Bluetooth module, repeater, LoRaWAN gateway or soldering tools are required if the boards come populated.

## Buy together

The [complete Excel quote](Vellam-SOS.xlsx) covers two fictional tickets, one relay, a direct LoRa network and one USB ward receiver. **Purchase** lists orders. **Field kit** counts fitted controls, leads, software and borrowed supplies. Phones and laptops are excluded. The [supplier CSV](relay-uart-quote.csv) covers only the hardware below.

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

## Complete bench budget

### Where did the older equipment go?

The [two-router exercise](home-routers.md) measured household Wi-Fi coverage. The [earlier radio desk](../../gateway/drill/lora/README.md) used a Raspberry Pi. The current two-board drill tests one end-to-end radio path. It does not demonstrate coverage across a whole ward.

| Earlier item | Current drill |
|---|---|
| Two routers, two router UPS units and Ethernet cable | The first ESP32 creates a local Wi-Fi hotspot and runs from the power bank. |
| Volunteer phone forwarding | A nearby Android phone talks directly to the same ESP32 by BLE. Switching requires the relay operator to hold BOOT for two seconds and release. |
| Raspberry Pi, microSD, power supply, screen, keyboard, mouse and backup | The ward laptop provides those functions. Its battery also powers the second ESP32 over USB. Check battery life before the drill. |
| Experimental LoRa assemblies | Each end has an ESP32, E220, antenna and seven jumpers. The E220 pair forms one direct radio link. |
| Printed cards | One public local-page QR and two private cards with manually entered codes. The older router QR addresses do not apply. |
| Tools | Borrow the multimeter. Specify fitted headers to avoid soldering. |

The earlier ₹5,836 combined estimate included ₹500 for shipping and contingency. The new ₹3,934 estimate includes printing and excludes delivery. Retaining the full ₹500 allowance would bring this version to ₹4,434.

Allow ₹10 for the local page QR poster, ₹10 per private card for two cards and ₹10 for the ward log with two cut-out labels. These are planning allowances. ₹3,894 hardware plus ₹40 printing leaves **₹66** of ₹4,000 for delivery and extras. Confirm the included USB-A to USB-C charging cable, fitted headers, lab tools, tape, scissors and pen. If a separate ₹199 charge cable is required the total reaches ₹4,133 before delivery. Reuse a compatible lab lead or revise the quote before ordering.

Choose **Print kit** in the [designer](wiring.html) or print the [A4 PDF](Vellam-Print-Kit.pdf). One public QR opens the relay root after joining its hotspot. Fill in two private cards offline from the provisioned drill roster, then issue them separately. The E220 page expects manual ticket entry. Never publish completed cards. The previous router drill used different addresses and ticket URLs.

The resident SOS button is on screen. The running relay switches between Wi-Fi and BLE with its own BOOT button. Confirm that the selected board has the GPIO2 mode LED. The other ESP32 receives the same radio traffic and uses USB for power and data. Extra switches, discrete LEDs, breadboards and a separate network gateway are unnecessary for this indoor setup. Multi-hop coverage would need separate engineering and a new quote.

## Why stop here

The E220 handles radio packets internally. The ESP32 speaks serial to the module. This adds seven plug-in leads per board but avoids raw SPI radio drivers and antenna pigtails. Use matching pairs and one firmware project with two roles. The previous integrated Heltec order cost ₹7,604 excluding phone and laptop. The two approaches use different radio interfaces. Do not mix one of each. An integrated board reduces wiring if time is tighter than cost.

<a id="virtual-wiring"></a>

## Virtual wiring and return path

Open [wiring.html](wiring.html) directly in a browser, downloading the file first if viewing source on GitHub. The file contains all artwork, logic and styles. No server, internet, firmware, real tickets or device access is needed.

Use **Full screen** on the diagram and press **Esc** or **Exit full screen** to return. Choose the scenario first so that the whole diagram can stay visible during playback. Keep the Excel file next to the HTML file for the offline **Parts list** link.

1. Select **Relay** or **Ward**. View the ESP32 component side with USB down. The E220 label faces up with SMA right and M0 at the top. Pin labels on the radio are overlays. Header positions mirror when viewed from the other side. Check your own board revision and supply before assembly.
2. Drag boards or pan the background. Select a coloured jumper or radio pin, then an ESP32 pin or a destination in **Wiring**. Only endpoints connect. Try a swapped UART connection, correct it with **Undo** or **Restore this pair**, then return to **Both units**. Save and open layouts as local JSON.
3. Select **Simulation**, choose Wi-Fi or BLE, and press **Run SOS** or **Step**. A moving dot repeats the current hop. In **Wait for operator**, wait for Saved and choose **Mark seen**. After the phone displays Seen, follow its display echo back to the ward. The desk sends no receipt for that echo. Use **Confirm team** and **Close drill** to inspect later updates.
4. Test a lost reply, a duplicate, a mismatched receipt, a reboot or a switch from Wi-Fi to BLE. In a LoRa outage, restore **LoRa link available** and resume. Compare H001 and H002 using the ticket selector. **Event log** exports a chronological JSON trace. Changing scenario, replaying or clearing resets both fictional cases.
5. Choose **Tests → Run all checks** to exercise isolated copies of the current pin map. From the repository root, `node docs/field/check-wiring.mjs` also tests every destination on both boards. The [firmware integration checks](../../gateway/drill/e220/README.md#test-without-radios) are separate.

**Model limits.** The page models flash, radio frames, matching receipts, USB and SQLite in memory. It assumes reviewed radios for normal delivery. Physical radios start locked. Only the selected ticket advances. Playback pauses on failures, condenses repeated echoes and stops at an operator update. The 5.2 s transmit spacing is illustrative. The model cannot verify actual signatures, concurrency, radio coverage, timing, current, supply suitability or whether a person read the screen. The vector drawings follow the references below and enlarge details for interaction. Compare actual markings, header side and dimensions before wiring.

## Proposed wiring for both ends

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

## Acceptance plan

1. **Day 1.** Flash and check USB serial on both boards. Connect one pair to the ward laptop and power the other from the bank. After configuration checks, send a fictional incident ID. Persist it on the ward laptop before returning a matching receipt. Repeat the same ID and verify one case. Test a dropped reply and a reboot. Keep the radio point-to-point and take turns sending.
2. **Day 2.** Add a minimal local SOS page on the relay hotspot and a BLE GATT write and read service with the same incident handler. Use a BLE test client first. [Espressif marks active SoftAP and BLE coexistence as potentially unstable](https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-guides/coexist.html). Start with explicit alternate modes. Show which mode is active. Switching must preserve pending cases and should be tested without a Wi-Fi connection. This does not prove automatic failover.
3. **Day 3 if available.** Disable mobile data and internet. Send via Wi-Fi, read the stored ward response over BLE with the same ticket, then send a new BLE request. Disconnect the ward and verify pending status. Check power-bank sleep, range and repeated sends. An operator acknowledgement must remain distinct from a stored ward receipt.

The E220 implementation reuses the ward protocol and USB bridge with separate UART firmware. These physical tests remain proposed. No field delivery, security, runtime or 50-phone capacity has been demonstrated.
