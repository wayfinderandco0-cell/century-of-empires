# Local visible AI contact and nearby battle support — Jan 1, 2027
Candidate based on live #281 e49c7e21d705214c5eae13a16f2ec4327a031947, tree de8a7d3304554e15edcc85d4328963162fcf2406. Gameplay server only; unchanged world, client, and assets. Staged candidate; not a live deployment.

User reported Poland's nearby 18 troops did not respond to 5 Prussian troops near Lublin or send timely help to the Warsaw battle (Prussia 27, Poland 14). The picture cannot establish whether the 5 were physically stationary or marching near the town. Engine reproductions cover both: previous Warsaw support path sent zero because entire donor was blocked by the necessary defensive reserve, while previous between-day local pursuit left an idle 18-troop formation despite a visible 5-troop contact on the Lublin→Grodno road.

## Design
* Existing server-authoritative war, terrain connections, fog-of-war and reserve rules remain. A ready formation can pursue a favorable visible contact one adjacent legal land leg; no new war, unseen future order, or automatic longer chase. A visible hostile strength estimate uses only observed troops, morale and unit level, considers same-sector concentrations and fort/terrain, and skips overmatched, low-morale, supply-starved, transfer/retreat/grouped or otherwise committed forces. Province combat and route interception use the established physical engine, not special AI combat advantages.
* Existing active battles include secondary allied defenders; timely incoming forces count toward relief. When the donor must retain local defenders, detach only a legal safe contribution using normal game split/march mechanics. The screenshot reproduction sends 6 of the 18 toward Warsaw and retains 12 against the nearby 5, with actual subsequent arrival. No forced attack into an untenable fight.
* Between strategic turns, at most 6 scans per campaign day (7.5 seconds at DAY_SEC=45), only nations at war with an eligible donor and visible local contact or active battle. Reuse the same fog projection and check the actual target at dispatch. Existing full daily strategy remains; battle relief gets priority. Process-local day-scoped accepted-order ledger excludes already ordered and retained-guard formations, and at most one new reinforcement per nation/battle object/day; the next day or a new battle reevaluates. Guard is not exported or persisted; in-flight routes and incoming estimates remain the existing saved, authoritative safeguards at restart.
* Existing human action semantics and campaign seats are unaffected. The new internal planner can only use the ordinary existing-war pursuit action for a nonhuman nation with an actual legal path of at most one leg. Client cannot declare itself the internal planner.

## Evidence before draft
23 focused actual-engine tests passed: exact baseline reproduction, actual reactive ticks and contact battle, actual Warsaw split/arrival, no second same-day relief and next-day reevaluation, secondary allied side, actual 17 nations with land corridors, Malta isolated, neutral/treaty/visibility/overmatch/donor/transfer/group/duplicate/late/paused/human and stale authority guards. Exact inverse reconstructs #281 server SHA256 fdc9bff66314cb8c86242401da136d3383f763771d17cc3bd36e3b05ced723cb; candidate SHA256 5e1f976162db8b9e144f73e6e298352d4e5726ffd6d6560481fe532d56aa9865.

Three matched 90-day offline actual-engine runs, human Prussia spectator, deterministic seeds 1780–1782, simulated 1s steps. Baseline → cumulative:
| metric | 1780 | 1781 | 1782 |
|---|---:|---:|---:|
| accepted land orders | 378→417 | 257→363 | 253→485 |
| visible defense orders | 215→234 | 142→186 | 142→275 |
| ordinary local contact pursuits | 0→8 | 0→6 | 0→8 |
| combined splits (all purposes) | 1→5 | 0→2 | 1→9 |
| objectives | 71→67 | 56→66 | 52→74 |
| synchronized | 9→12 | 7→11 | 7→7 |
| supply-shortage nation-days | 7→8 | 20→12 | 26→12 |
| nations eliminated | 5→5 | 5→5 | 5→5 |
| war declarations | 11→11 | 10→11 | 9→12 |
| paid production / market orders | 380/1078→375/1107 | 380/1056→377/1061 | 369/1097→375/1078 |
| concurrent runtime (seconds; not an isolated performance benchmark) | 113→111 | 103→112 | 105→122 |

All six runs full 90 days, zero duplicate accepted same-day army orders, unlawful route legs, capital depletion below the established floor, human AI orders, incorrect paid costs or negative stocks. The evidence demonstrates legal local response, not a universal military balance cure. Different seeds can lead to different campaigns. The dedicated benchmark script checks actual AI orders including reactive pursuit; UI scope must still qualify both real mobile browser engines and existing full source/continuity suite.

Actual mobile test uses disposable real server save and human Prussia observer, validates an AI moving marker with hidden private route, real encounter on map, Warsaw's additional six troops and twelve retained at Lublin. Browser route controls unchanged.

Local disposable actual HTTP integration passed both scenarios, including live state showing moving enemy contact without its private route, actual battle, six real troops reaching Warsaw, twelve retained, zero human order requests, and persisted retained guard. Local Chromium binary unavailable; true paired mobile verification remains required on the exact staged head.
