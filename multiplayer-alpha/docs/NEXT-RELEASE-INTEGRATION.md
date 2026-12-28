# Staged next-release integration candidate

Source main baseline: 4579a7bc24acc40514d92cb98674e06b7aef0560. This is a new isolated review branch only. No live deployment, reset, or production campaign change authorized here.

Included exact verified source changes:
- Draft PR #37, head cc1610d4fae433ff0ef0af912a184f030f4b4ac1: two marriage candidates and four date-specific leadership references.
- Stacked draft PR #39, head e4b1a5720bd10ade795f52ab6d080250559aa20d: Charles IV and Paul I date-specific leadership references, audit of remaining saved historical cells.
- Draft PR #38, head db68448b35eeef8d31f3ce564a9693732f631e75: optional Field Guide, no orders or rules altered, clearer movement copy.

Only shared path is multiplayer-alpha/public/index.html. Applied all three exact PR #38 UI patch hunks against the character UI; each old context matched once. Applying those same hunks to the unchanged main baseline reproduced the exact verified PR #38 UI byte-for-byte. All remaining source files retain the corresponding exact verified Git blob. No active phase 2 map work or follow-on UX changes are included.

Combined workflow runs saved-character batch 01, batch 02 and Field Guide real-browser QA in isolated temporary campaigns; no remote storage; Chromium and WebKit. It also checks reproducibility of the 156-entry portrait coverage report. Existing full regression checks apply. Await exact-head test evidence and root review before considering a release.
