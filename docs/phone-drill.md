# Phone-only blackout drill

**Supervised exercise with synthetic houses.** The desk and phone server run together on a computer connected to an isolated Wi-Fi LAN. No SMS, app, online login or external website. No live rescue connection. Do not use real addresses, health details or identities.

To compare two donated home routers with a single desk, use the [two-router pilot](field/home-routers.md). It includes a manual change of Wi-Fi network and backup power test.

## Set up one building

1. Borrow an existing dual-band router, a Pi with a local display and backup power. Leave the WAN unplugged. Connect the Pi by Ethernet. Use a dedicated protected drill SSID such as VELLAM-BLOCK-A, with 2.4 GHz available. Permit phones to reach the Pi on TCP 8792, isolate residents from each other and restrict router administration. No public port forwarding. Reserve the Pi's LAN address. The example below assumes 192.168.10.2.
2. From the repository root with Node 24, choose a fresh private directory for each exercise. On the Pi run the following commands in one terminal.

~~~sh
export VELLAM_DRILL_DIR="$HOME/vellam-phone-test-01"
node engine/scripts/offline/start.ts --phones 192.168.10.2
~~~

3. Open http://127.0.0.1:8790/ on the Pi only. Give each tester only their own row from the private phone-cards.csv created in the drill directory. Keep that directory off GitHub. The URL contains a private ticket. Anyone holding it can submit and read this one fictional case. Use an offline QR encoder for private URLs. Never publish the CSV or send it to an online QR service.
4. Print a common network QR using the router's Wi-Fi sharing feature. Print the network name and password as fallback. Give each test house a second, private QR for its ticket URL, with the 12-character code and http://192.168.10.2:8792/ printed underneath. A shared poster should never include a private ticket. Rehearse joining before a storm.
5. On a phone with mobile data off, join the drill Wi-Fi and stay connected if warned about missing internet. Scan the second QR or open the numeric address in the normal browser and enter the code. Check the displayed house, send once, and wait for local storage. The operator marks seen. Check for the update. Disconnect, then rejoin and check from another phone with the same ticket. Opening a card never creates a case.
6. Each card supports one case for this exercise. Repeated submissions return its current state. Keep the page open for polling or check manually. A lost link leaves the latest contact uncertain. An echo only means the client reported a state. Stop the server with Ctrl+C. Restart with the same folder to recover the exercise.

## Verify before expanding

Use the [phone trial sheet](field/phone-trials.csv) for one row per planned attempt, including failures. Start the timer at the first scan or manual join attempt. Leave missing times blank. Use anonymous test identifiers only. Record whether a different phone can retrieve the same case after disconnection. Stop the drill if a wrong case appears.

Stop other desks and run `python gateway/drill/check_phones.py` for a software-only test. To preview on one computer use `node engine/scripts/offline/start.ts --phones` and open http://127.0.0.1:8792/ with a ticket from gateway/drill/local/phone-cards.csv. No router settings are changed by the software.

For physical trials start with five unfamiliar users, then 10, 20 and 50 phones. Compare QR and manual joining on low-cost Android devices and iPhones, with and without mobile data. Test the weakest rooms, forgotten credentials, shared phones, access-point failure and backup power. Log all attempts, time from first scan to local receipt, wrong-house errors and successful return checks. Aim for 9 out of 10 unaided first-time users within 60 seconds in the first usability round. This is a proposed usability target only.

## What could 1,000 households cost?

This example assumes 25 reachable households per shared point. It is a planning calculation, not a quote or tested capacity. Borrow a router, Pi, display and backup supply before buying equipment for the first trial.

| Assumption | Amount |
|---|---:|
| 40 shared sites at ₹8,000 | ₹3,20,000 |
| 1,000 printed cards at ₹10 | ₹10,000 |
| Two ward gateways at ₹25,000 | ₹50,000 |
| Installation and spares at 25% | ₹95,000 |
| **Initial total** | **₹4,75,000** |

That is ₹475 per household only if all 1,000 can obtain a reply. With just 10 households per site, 100 sites under the same assumptions cost ₹10,75,000 including cards, gateways and overhead. Confirm whether quotes cover backup power and protected links. Add operating costs, staffing, maintenance and replacement batteries separately. The old button-kit price does not price a shared phone network.

## Limits and next engineering steps

- This local HTTP exercise has no transport confidentiality, robust user authentication, abuse controls, lost-card recovery or visitor flow. A household code does not prove the caller is at the registered location. Before real use, add verified current location, accessible guest reporting, repeat incidents, credential revocation, protected transport, operator access control and independent security review. Never rely solely on an SSID to identify a trusted site.
- Wi-Fi and the proposed direct BLE fallback both end at the same local relay. For the offline ward connection, test a two-way LoRa link with a persistent queue, unique incident IDs, deduplication, return receipts and fair scheduling. Cache status locally so each browser refresh does not trigger a radio transmission. Show “saved in building” until the ward itself confirms. Do not connect live traffic to the earlier one-button firmware.
- Compare borrowing existing equipment against purchasing dedicated access points. Include backup power, replacement, maintenance, operator time and measured indoor coverage. Use cost per household that can actually obtain a reply. Test escalation via another person's phone and consented welfare checks for missing or discharged phones.
- [Android Wi-Fi sharing](https://support.google.com/android/answer/9075847) · [Apple captive network guidance](https://support.apple.com/en-la/102554) · [Web Bluetooth limitations](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API).
