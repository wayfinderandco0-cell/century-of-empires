# Century of Empires — Development Handoff

## Checkpoint: 2026-12-26 16:31:40 CST — stability review started

This file is the permanent resume point. Update after each meaningful milestone and before major changes. Preserve working systems; keep batches small; no new expenses. Current task supersedes the historical map-only scope in AGENTS.md. Work only on the deployed multiplayer-alpha game.

### Verified baseline
- Repository: wayfinderandco0-cell/century-of-empires, branch main.
- Latest application commit: ee39f9147f70bf314b6b5d2ecb31869c3bb3ccd4 (province-anchored stacks and Gazette illustration updates).
- Render: srv-db9f6qajnfac73c2no2g, owner tea-db9f4rfavr4c73dr9c50, existing free plan; autoDeploy=yes, trigger=commit.
- Latest verified live deploy: dep-dco3t67b9u1s73dobk7g, commit ee39f9147f70bf314b6b5d2ecb31869c3bb3ccd4, finished 2026-12-26T22:24:51Z.
- Playable: https://century-of-empires-alpha.onrender.com
- Start command: node multiplayer-alpha/server.js. No build dependencies.
- Live browser opened successfully; live state connected, 12 nation choices, nation preview showed strengths/weaknesses/commander. No live nation claimed for testing.
- Health endpoint is /health (not /api/health).

### Current objectives
Review crashes, campaign startup, military/economy/AI/diplomacy mechanics, map selection, mobile usability, Gazette and notifications. Correct reproduced bugs without rebuilding; run regression tests; commit and deploy tested changes.

### Completed / issues discovered
- Verified remote main and Render match the supplied baseline.
- Read repository instructions and identified active code/test/CI entry points.
- multiplayer-alpha/README.md is stale: it says several implemented systems and hosting do not exist. Correct the continuity documentation during this review.
- No gameplay fixes yet; no full mechanics pass claimed.

### Files modified
- DEVELOPMENT_HANDOFF.md (new).

### Tests
- Baseline npm test: 7/7 passed, 0 failed, ~4.2 seconds. Covers parsing, network orders/restart, and AI simulation through 90 game days.
- Live browser startup and nation preview passed in desktop Chrome.
- Physical iPhone/Safari and long-campaign performance remain unverified.

### Exact next step
1. Run existing npm test; inspect server.js, public/index.html and test coverage.
2. Reproduce high-impact gaps in isolated test campaigns, then fix a small batch.
3. Update this file with failures/fixes and test evidence before committing gameplay changes.
4. Push stable changes; watch automatic Render deploy (do not trigger duplicate deployments); verify /health and live UI; update this file again.

### Technical concerns / decisions
- Existing code is heavily compressed into long lines; avoid broad formatting/refactors.
- Existing alpha uses local JSON campaign storage and demo seat tokens; durable storage/accounts remain deferred by user. Do not add hosting expenses.
- Historical geometry/art fidelity and strategic difficulty are separate from correctness; no major feature expansion is authorized by this stability review.
- Docs-only checkpoints should use [skip render] [skip ci] to avoid unnecessary deployments/tests. The handoff records the last application commit; its own containing commit is available from Git history.
