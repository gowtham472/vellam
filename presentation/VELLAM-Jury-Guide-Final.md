# VELLAM • National round rehearsal

Allow 3 minutes 55 seconds, including the silent 30-second demo. Open VELLAM-Demo.mp4 in a local player before the pitch. On slide 3, play the clip once, then return to the diagram.

## 1 · Jaya Suriya T R   •   0:00–0:20

We’re DoodleByte from Sri Sairam Engineering College in Chennai. We started with two questions. What does a heavy rain warning mean for my street? And if my family needs help when mobile data fails, who can see our request?

## 2 · Jaya Suriya T R   •   0:20–0:55

Take Velachery during Cyclone Michaung. Our replay estimated almost 192 millimetres of rain in a day. A street that flooded in 2015 was just 102 metres from the point we checked. VELLAM combined that evidence and flagged high risk. If mobile data fails, a family can still join a nearby powered router, send an SOS in a browser and check the operator’s reply with the same code.

## 3 · Gowtham K   •   0:55–1:55

The upper diagram shows the connected apps and AWS services. Follow the arrow down from the phone for the offline route. A nearby router connects the browser to a laptop running the desk. A ticket identifies one home. The desk stores the request before it replies.

Play VELLAM-Demo.mp4 for 30 seconds. Narrate while the video runs. Both views ran on one computer. The first message confirms local storage. Then the operator reviews the case. Team acceptance in this demonstration is simulated.

A volunteer could relay a request via Bluetooth Low Energy. A shared radio or local network could reach the ward. Both are proposed. Only a separate ward receipt could confirm that the remote desk saved the case.

## 4 · Pranav A S   •   1:55–2:20

Each person has a different decision to make. A resident checks the forecast. Someone in danger can send a local SOS and look for a response. A volunteer can help a neighbour who lacks a working phone. The operator can review urgent needs first. During a pilot, we want to measure how many people can retrieve the correct response without help.

## 5 · Jaya Suriya T R   •   2:20–3:10

Ward 177 shows why we want to borrow equipment first. At an assumed 50 metres of reach we estimated 589 Wi-Fi sites. All new equipment would cost about ₹1.55 crore. Reusing nearly half brings it to ₹89.32 lakh. We still need to test homes indoors. Our pilot can start with two spare routers and one laptop. If we only need two compatible router backups, the estimate is ₹2,998. A software test kept 50 cases from 100 submissions. Real phones and a power cut are the next test.

## 6 · Gowtham K   •   3:10–3:40

Jaya Suriya handled the research and data. Pranav designed the interface and built the frontend. I led the backend and contributed across the project. Buying a radio button for each home would be costly. We moved to a phone browser and a shared desk. We want to learn how many more families can retrieve the right reply when we add a second router.

## 7 · Pranav A S   •   3:40–3:55

We’re looking for a residents’ association and a ward team to run a supervised drill. Can a family get the right reply from inside its home during a power cut? That’s what we want to measure. Thank you.

## Questions the jury may ask

**How do we know the response went to the right person?** The exercise used a private code per fictional home. Two addresses on one laptop reached the same database. One selected update appeared on both addresses while a second ticket stayed unchanged. A live system would need stronger access controls and a way to revoke lost tickets.

**Did 50 phones connect at once?** The software test submitted 50 tickets twice and kept 50 cases. The next step is a supervised test with actual phones, timed attempts and backup power.

**Does a local reply mean rescue is on the way?** It confirms the local desk saved the request. The ward would need to return a separate receipt. Assigning a team would be a third event.

**Why is the ward estimate so much higher than the pilot cost?** The ward model assumes 589 access points and 200 switch groups on a powered local network. The projected saving of ₹65.95 lakh depends on reusing 294 access points and their cables plus 100 switches with backup. Fibre construction and operations cost extra. The ₹2,998 figure covers only two compatible backup units for borrowed routers.

**Is VELLAM fully accurate?** On the Cyclone Michaung replay, VELLAM flagged all 17 localities with documented flooding and 64 out of 65 localities overall. We used this storm to improve the rules. Forecast accuracy remains to be measured with independent events and verified dry streets.

**What changed in the model?** The nearest 2015 flood marker lay 201 metres from Perungudi’s reference point, one metre beyond the old cutoff. With very heavy rain and no other factors, VELLAM now checks eight nearby positions. Four met the historical flood criterion. That raised the rating to High. These positions test one historical map, so they do not count as eight independent flood reports.

**Did the boundary check raise warnings everywhere?** We isolated that change in D-009 using identical inputs for 65 localities on each of six dates. Three of the 390 overall results changed. Perungudi changed on 4 December 2023. Egmore and Perungudi changed on 30 November 2024. All 65 localities stayed Low in the zero-rain control. Most locations do not have verified flood outcomes.

**What changed for 2015?** In D-010 we excluded the map recorded during the very flood being replayed. Four of 65 localities reached High or Severe. The coarse rainfall estimate missed much of that storm. We need independent local observations and pre-event forecasts to measure warning performance.

**What is included offline?** The PDF, silent demonstration video, ward survey and replay reports are in this pack. The full comparison is in docs/accuracy/decision-log.md under D-009. The app and GitHub links may show the earlier release until the changes are published.

