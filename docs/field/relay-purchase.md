# VELLAM | Two-way offline SOS prototype

**India · 1 January 2027 · Buy-new indoor engineering trial**

Use rows R1–R7 of the [supplier price sheet](relay-quote.csv) for a complete two-site development bench. No borrowed equipment. The prices are public listing snapshots, some cached. Get written stock, delivery to Chennai, GST, warranty and shipping confirmation. No order has been placed.

**One resident phone ↔ Wi-Fi or direct BLE ↔ shared relay ↔ LoRa ↔ ward radio ↔ USB ↔ ward laptop.** The resident relay would host its own local page and BLE service. Only LoRa links the two sites. An ordinary USB power bank powers the first board. The laptop powers the second and provides the screen, keyboard, storage and battery. This design avoids a second computer, separate Pi kit, routers, radio breakouts, buttons and soldering. Start with both devices charged and the relay already on battery.

## Primary order

| Item and vendor | Specification | Qty | Unit ₹ | Total ₹ |
|---|---|---:|---:|---:|
| R1 [Heltec WiFi LoRa 32 V3 · TIFCC0193](https://robocraze.com/products/heltec-wifi-lora-32-v3-sx1262-esp32-s3-development-board) | ESP32-S3FN8, SX1262 high band 863–928 MHz, USB-C, OLED, onboard Wi-Fi and BLE, LoRa U.FL socket | 2 | 2955 | 5910 |
| R2 [Ebyte TX900-FPC-4420](https://hubtronics.in/index.php?limit=100&order=ASC&route=product%2Fsearch&search=868&sort=p.price) | 860–940 MHz FPC, 3 dBi, 15 cm lead, IPEX IPX-I plug | 2 | 49 | 98 |
| R3 [Konnect Y USB to Type C](https://www.portronics.com/products/konnect-y-usb-to-type-c) | USB-A to USB-C power and data cable | 2 | 199 | 398 |
| R4 [Luxcell B](https://www.portronics.com/products/luxcell-b?variant=44539737964768) | 10000 mAh, USB-A output, USB-C charging input | 1 | 999 | 999 |
| R5 [Adapto 12](https://www.portronics.com/products/adapto-12) | 12 W USB-A, 2.4 A wall charger | 1 | 199 | 199 |
| R6 [vivo Y19 5G Majestic Green](https://shop.vivo.com/in/product/10309?cid=noPreload) | 4 GB RAM, 128 GB, Wi-Fi, Bluetooth 5.4, charger and USB cable | 1 | 11499 | 11499 |
| R7 [Aspire One A114-45 · UN.371SI.00A](https://store.acer.com/en-in/best-laptop-under-40000/screen_size-35_6_cm_14) | N4500, 12 GB, 256 GB SSD, Windows 11 Home, 14 inch, battery, AC adapter, USB-A | 1 | 35999 | 35999 |
| **All new** | **Two sites, one resident** | | | **55,102** |

The two radios alone cost ₹5,910. The radio components, cables, power bank and charger together cost ₹7,604. Add ₹11,499 for the test phone and ₹35,999 for the ward computer. If the supplier includes both compatible antennas, the full total drops to ₹55,004. Shipping and installation are excluded. Do not add an extra GPS, SIM, subscription, soldering kit, printer or external memory for this bench design. Enter a fictional ticket manually. The old 433 MHz button firmware and antennas do not match these boards.

## Separate tests only

These X rows are alternatives or extensions. Leave them off the base order.

| Item and vendor | Purpose | Qty | Unit ₹ | Total ₹ |
|---|---|---:|---:|---:|
| X1 [iPhone 17e White](https://www.apple.com/in/shop/buy-iphone/iphone-17e) | Only for iOS testing. Wi-Fi page and BLE client require separate checks. | 1 | 79900 | 79900 |
| X2 [TP-Link Archer C6 AC1200](https://www.reliancedigital.in/product/tp-link-archer-a6-v320-ac1200-dual-band-wireless-mu-mimo-gigabit-router-black-l2yy58) | Separate two-router LAN drill. Listing URL mentions A6. Confirm C6 on invoice and power labels. | 2 | 2799 | 5598 |
| X3 [RouterUPS Micro CRU12V2A](https://www.resonate.store/products/resonate-routerups-micro-cru12v2a-power-backup-for-router) | Only for X2. Confirm barrel size and polarity. | 2 | 1499 | 2998 |
| X4 [Mport X1](https://www.portronics.com/products/mport-x1) | Only for a laptop without Ethernet during separate two-router test. | 1 | 949 | 949 |
| X5 [vivo Y19 5G Majestic Green](https://shop.vivo.com/in/product/10309?cid=noPreload) | Optional second Android sender to test duplicate cases and private receipt separation. | 1 | 11499 | 11499 |

The earlier [two-router drill](home-routers.md) is a separate experiment using the laptop locally. X2–X4 total ₹9,545. [TP-Link lists a 12 V, 1 A version with a patch lead](https://www.tp-link.com/in/home-networking/wifi-router/archer-c6/). Verify the shipped revision first. Do not assume a router and its backup supply provide any ward radio function.

## Before accepting a quote

- Confirm the [Heltec V3](https://heltec.org/project/wifi-lora-32-v3) high-band board, USB data interface and LoRa antenna connector. Ask for the exact radio and antenna configuration, applicable Indian WPC/ETA documentation and permitted operating settings under the [DoT short-range equipment rules](https://www.dot.gov.in/static/uploads/2025/07/84f33f09e137fa81930f44bcd5f2d238.pdf#page=136). A tuning range alone cannot establish approval. Confirm these before purchase or transmission. Fit antennas before powering the boards.
- The [radio listing](https://robocraze.com/products/heltec-wifi-lora-32-v3-sx1262-esp32-s3-development-board) shows ₹2,955 at the product header and a lower figure in its FAQ. Budget the header price. Verify antenna stock and IPX-I/U.FL fit in writing. A pigtail is unnecessary with the specified direct-fit antenna.
- Confirm USB-A data access on the laptop. Test that the bank stays on when the relay is idle, and that USB remains powered with the laptop awake on battery. Runtime is unmeasured. No automatic mains failover is assumed.
- This design requires new ESP32-S3/SX1262 firmware, a local Wi-Fi page, a BLE client and service, persistent incident storage, authenticated retries, ward USB integration and return receipts. The existing laptop Wi-Fi exercise cannot run unchanged on an ESP32. Quote software work separately.
- Start with a fictional SOS. Verify local save, ward storage and operator acceptance separately. Disconnect Wi-Fi and read back over BLE with the same ticket. Test a lost reply, power cycling, switching interfaces, duplicate sends and a second ticket. Measure range with the actual buildings before adding repeaters. A single phone cannot demonstrate 50 simultaneous clients. No outdoor mounting, floodproofing or field coverage is included.
