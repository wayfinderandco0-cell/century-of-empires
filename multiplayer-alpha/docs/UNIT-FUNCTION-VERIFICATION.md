# Unit function verification gate

Test actual Chromium landscape and WebKit portrait on disposable authenticated campaigns. Engine-only evidence is not a mobile UI pass. Check eligibility, contextual access, one intentional request, authoritative results, cancellation/dismissal and reload where relevant. Keep commands discoverable, Execute reachable, unavailable actions explained, and avoid duplicated menus. Never use public campaigns for QA.

## Verified baseline (December 30, 2026)

Exact runtime c027ed9ebccf160478e30275a7f29fd95a391a8b: 553 source tests passed, no failures/skips. Standard CI 52876240324; paired cumulative mobile 52876240528; broad ten-scenario mobile audit 52876240447; five service scenarios 52876240345; four special controls 52876240306: both engines successful. QA-only child daf68f29e61cc9ece295ad7b91e566fe5801c350: source CI 52879083301 and selection/pursuit mobile 52879083396 both engines passed. Runtime unchanged in this documentation/QA integration.

| Area | Actual mobile scenarios verified |
|---|---|
| Selection, details, composition, overview zoom, scroll | contextual-command-dock, command-layout, command-continuity, split-formation; active-target selection switches to correct other formation, blank-map dismissal, invalid/cancelled draft sends no order |
| Army movement, pause/resume, recall, redirect, route preview, path legality, speed, withdrawal | map-context-orders, forced-pace, routed-withdrawal, active-target; initial and active Add Target, actual multi-stop arrival, cancellation |
| Army group/add, split, merge, reinforcement | contextual-command-dock, split-formation, unit-service audit: coordinated selection, group/ungroup, split and merge, independent controls, resource-paid reinforcement |
| Direct attacks and deliberate neutral war | direct-formation-target, direct-formation-neutral: actual map target, intentional approval/cancel and existing passage rules |
| Artillery, naval bombard, support, auto fire, cancel/retreat, field battle, allies | directed-fire, tactical-artillery-help, static-battlefield, allied-battle-join; stop bombard, road engagement marker and confirm/dismiss withdrawal, authoritative morale and troop cost |
| Sailing, pause/resume, recall, redirect, invalid water, pursuit | map-context-orders, naval-visible-contact, initial-naval-target, active-target: stationary fleet/single ship multi-port route, active/paused append, grouped pursuit cancellation (one request, both members, no unintended war) |
| Full sail, hull condition, paid repairs, cooldown | forced-pace, fleet-repair-clock |
| Embark, quantity, unload, neutral invasion/cancel, ally/passage | amphibious-landing, unit-service audit: actual 42 capacity, 43 rejected, multi-formation loading, individual/all unload, no unintended war |
| Fleet merge, split, escort and transfer locks | unit-service and special controls: merge/split hull preservation, escorted synchronized sailing and UI order validity; transfer locks covered by source regressions |
| Commander assign/detach/travel, veteran stats | attached-commanders, veteran-experience, special controls actual independent commander travel |
| Combined gameplay and persistence | cumulative both engines: command flow, recruitment center, veteran/Gazette, map and portrait/sprite integration, save/restart; exact saved-day economy regression |

This establishes the listed scenarios, not proof of every combination or device. Rerun the exact combined candidate after rebasing against the recovery release. Any new UI fault gets a reproducible test before changing gameplay or removing controls. Public availability remains subject to hosting recovery; this is staged, not deployed.
