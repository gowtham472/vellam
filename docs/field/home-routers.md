# Two home routers, one offline SOS desk

30 December 2026 · Ward 177 pilot · Supervised exercise with fictional cases only

**Start in one apartment building.** Borrow two spare household routers, one laptop with a battery, Ethernet and Wi-Fi, one Ethernet cable and two phones. Choose hosts who already have backup power and can reach different flats. The first question is how many additional homes can get the right reply when the second router is added.

## How it works

~~~text
Phone A  ↔  VELLAM-A  ↔  router A  ↔  Ethernet  ↔  laptop at 192.168.10.2
                                                  one local SOS database
Phone B  ↔  VELLAM-B  ↔  router B  ↔  Wi-Fi     ↔  same laptop at 192.168.20.2
~~~

The laptop sits next to A and must receive a reliable signal from B. The two routers do not need to see each other. Each issues addresses to its own phones. The laptop serves the same case records on both networks. A resident with a ticket can check it through either working connection. No traffic needs to pass between the two networks. There is no automatic handover.

### Which routers can we use?

| Equipment offered by a host | Decision |
|---|---|
| Spare router that boots, assigns addresses and passes local traffic with its internet cable out | First choice for this drill. Disconnect all personal devices and use a fresh, protected drill network. |
| Router still serving a family | For future use only with owner and provider permission where applicable, a separate VELLAM network and verified rules allowing access to the SOS service while protecting the family, management interfaces and other users. Keep the family password private. |
| Locked provider router, overlapping addresses that cannot be changed, or a guest network that blocks the desk | Skip the site or borrow a spare. Never disable household protections to make the trial work. |
| Several donated routers with existing dedicated building cabling | Try [access point mode](https://www.tp-link.com/us/support/faq/1384/) on a separate VELLAM network with one DHCP server. Use the [single-address drill](../phone-drill.md). Back up every switch. |

[Local Wi-Fi can operate without internet](https://www.tp-link.com/us/blog/2608/wi-fi-connected-but-still-no-internet-complete-fix-guide/). The same network name on two unrelated routers does not link them. [Guest isolation can change in access point mode](https://www.tp-link.com/in/support/faq/2420/). A [compatible spare in extender mode](https://www.tp-link.com/de/support/faq/4331/) is another way to test one short wireless hop on a dedicated network. Verify offline reboots and two-way traffic with the exact models.

## Bench procedure

1. In a dry, supervised location, disconnect both drill routers from the internet. Leave both in router mode. Configure separate protected networks and separate address ranges as below. Use current supported firmware. Do not join two family LANs together.
2. Reserve the laptop addresses on the corresponding routers. Ensure the computer keeps both interfaces connected at once, even on battery. Disable sleep for the attended test. Keep IP forwarding, network bridging, connection sharing and file sharing off. Restrict incoming traffic to the resident service on TCP 8792 from the corresponding drill subnet on each interface. Keep the operator screen local. Disconnect other networks.
3. On B, check that test phones can reach the laptop over Wi-Fi. Wireless client isolation may block this. If B cannot allow only the desk, try a second Ethernet adapter with a permitted wired desk connection or use a different unit. Verify that test clients cannot reach one another, router administration or the opposite network. Stop if separation fails. The software does not set network policies.

| Setting | A | B |
|---|---|---|
| Wi-Fi name | VELLAM-A | VELLAM-B |
| Router and subnet | 192.168.10.1/24 | 192.168.20.1/24 |
| Laptop | 192.168.10.2 wired | 192.168.20.2 wireless |
| Phone URL | http://192.168.10.2:8792/ | http://192.168.20.2:8792/ |
| Card column | url | alternate_url |

4. With Node 24 installed, run from the repository root. Use a new private folder per exercise. For a restart, keep the same folder. These examples assume the addresses above are already assigned to the laptop.

~~~powershell
$env:VELLAM_DRILL_DIR = Join-Path $HOME 'vellam-two-router-01'
node engine/scripts/offline/start.ts --phones 192.168.10.2 --also 192.168.20.2
~~~

5. Wait for both resident URLs and the desk to start. Open http://127.0.0.1:8790/ on the laptop. Give each tester their own fictional code from private `phone-cards.csv`. Both links on a row use that same code. Use separate Wi-Fi cards showing the matching numeric address. Never publish the ticket list. This drill uses plain HTTP and possession of a code. No personal data or real SOS traffic.
6. Disable mobile data. Join A and stay connected if the phone warns about missing internet. Open A's address, enter a test code, check the fictional house and send once. Mark it seen on the laptop. Turn off A. On a phone within reach of B, join B, open B's address and check the same code. The reply must persist. A different ticket must remain unchanged. Repeat in reverse. If the laptop's Wi-Fi drops when Ethernet returns, the setup fails.
7. Repeat on backup power including a cold start with both internet links absent. Log time to first reply, last successful reply, failed joins, wrong cases, reconnection and load using the [phone trial sheet](phone-trials.csv). Use the trial ID to identify site A or B and elapsed minutes. Run a simultaneous 50-phone test before claiming capacity. Test a desk outage separately. Both sites share that failure.

**Software evidence.** Run `python gateway/drill/check_phones.py` with other desks stopped. The dual-address exercise uses two loopback addresses on one machine. It checks a send on A and lookup on B, 100 submissions for 50 tickets, a targeted status, rejection of mismatched origins and hosts, and restart with one address. No physical range, isolation, handover, battery endurance or ward delivery has been demonstrated.

## What to spend

Borrow everything first. With existing power and cables, incremental equipment spend can be ₹0. If only two compatible 12 V router supplies are missing, [Resonate lists its Micro backup at ₹1,499](https://www.resonate.store/products/resonate-routerups-micro-cru12v2a-power-backup-for-router) each. That makes ₹2,998 for the pair. Check voltage, current, connector and polarity against the exact equipment. The advertised maximum is four hours per unit. Two running simultaneously do not give eight hours.

For an eight-hour target, a hypothetical 6 W router needs 60 Wh of nominal battery at 80% delivered energy. Two such routers and a 12 W laptop would need 240 Wh total, appropriately distributed, before extra reserve for aging. Measure actual load and run a full discharge trial under supervision. Include phones, switches, onward radios and the ward system separately. Plan safe recharging or replacement for longer outages. If the laptop dies, both paths stop.

## From a building to a ward

Select hosts by the number of **additional** flats that can send and retrieve the right receipt from their weakest indoor location on backup power. Use an anonymous roster and count untested flats as unresolved. A spare in a well-placed flat can be worth more than several overlapping units. Include replacements, host withdrawals, staffing and backup maintenance in the budget. Two routers on one laptop count as one desk failure group.

For a larger building, prefer the separate wired layout above. For a distant ward, the proposed next step is a shared two-way radio link per reachable cluster. Store a unique report locally, retry until the ward records it, then return the matching receipt. Keep “saved locally” distinct from “ward received” and “team assigned”. If the link fails, the local operator needs an agreed escalation procedure. The existing button radio code does not provide this phone link.

An optional alternative is to ask a local fibre provider for an isolated route to the ward service that works with public internet disconnected. [GPON can carry multiple services](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst_pon/software/configuration_guide/get_start/b-gpon-config-getting-started/configuring_service_profiles.html). The provider must provision the service, isolate customers and prove local addressing, authentication and backup power at both ends and every active hop. A cut fibre or dead exchange still breaks it. No provider agreement is assumed.

The [Velachery model](velachery/README.md) used outdoor survey points. Indoor donated routers will have different reach. Recalculate from tested dwellings and separately quote the ward link before projecting a ward total. Keep an assisted check-in plan for anyone with a flat battery, an inaccessible phone or no reachable site.
