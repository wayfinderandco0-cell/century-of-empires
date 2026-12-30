# Unit function verification gate

Test on actual Chromium landscape and WebKit portrait with disposable authenticated campaigns. An engine-only result is not a mobile UI pass. Track each command by scenario, access from the selected formation or contextual More, eligibility, one intentional request, authoritative resulting state, cancellation/dismissal, and reload where relevant. An unavailable command should be omitted or give a useful reason. Touch targets and Execute must remain reachable without duplicated menus. Never use the public campaign for QA.

| Area | Actual mobile scenarios / coverage |
|---|---|
| Select, deselect, switch formation, overview zoom, details, composition, unit actions, command scroll, stale results | contextual-command-dock, command-layout, command-continuity, split-formation (current cumulative workflow; additional walk-through still required for selection switch and blocked actions) |
| Army march, pause, resume, recall, redirect, destination preview, path legality, forced march, routed withdrawal | map-context-orders, forced-pace, routed-withdrawal; active route append prototype must be connected and rerun separately |
| Army group/add, split, merge, reinforcement | contextual-command-dock and split-formation; actual merge/group, multi-army selection and reinforce still need explicit mobile order verification |
| Direct attacks and deliberate neutral war | direct-formation-target, direct-formation-neutral; neutral destination and group approval use modern map selection rather than removed dropdown |
| Artillery, naval and direct bombard, support, auto fire, cancel/retreat, field battle, allies | directed-fire, tactical-artillery-help, static-battlefield, allied-battle-join; explicit stop-barrage and road battle withdrawal should be covered separately |
| Sail, pause/resume, recall, redirect, invalid water, pursuit | map-context-orders, naval-visible-contact; active course append & initial multi-port planning pending |
| Full sail and ship condition, paid repairs, cooldown | forced-pace, fleet-repair-clock |
| Embark, multiple cargo units, unload individually/all, neutral invasion/cancel, ally/passage | amphibious-landing; actual loading through selection and cargo limits require dedicated mobile walkthrough |
| Fleet merge, split, escort and transfer locks | existing engine regressions; mobile walkthrough still required |
| Commander assign/detach/travel, unit veteran stats | attached-commanders, veteran-experience; detach/travel mobile walkthrough needed |

The explicit retest workflow covers the additional current mobile scenarios listed above. Do not mark the entire gate complete until all remaining cases are covered and actual results are green. No code/control functionality is removed just to satisfy a test.
