# Server stability investigation and durable campaign save design

## Observed and inferred separately

The free-host deployment replacement problem is distinct from CPU pressure. The application currently writes its game state atomically to a local JSON file when dirty (normally after about four seconds and on graceful shutdown). An ordinary free Render service does **not** preserve that local file across an instance replacement. A user can therefore see a new campaign or a rejected old seat even when the game code never threw a crash. Do not use a public redacted state response to reconstruct a private campaign.

The #206 server also did avoidable work every second:

- Victory detection always computed two full national ranking traversals, although most ticks had no possible winner.
- Every timer built the anonymous state frame, even without a recipient; authenticated viewers then got their own frame.
- Each state response recomputed national economic summaries for rankings, coalition standings, prestige and marriage estimates, each of which rescanned port blockades.
- The old blockade calculation visited every port and searched all fleets. That cost grows with fleet count.

The isolated candidate uses a cheap necessary territory-count gate before the existing victory score and tie-break, builds anonymous SSE payloads only when needed, performs the same authoritative blockade checks in one fleet pass, and shares economic/ranking/prestige observations only **within one synchronous response**. It never shares a private response among different tokens and never retains results across orders, tick mutations, ownership changes, or requests. Client cadence, game rules, battle/formation decisions, diplomacy, fog of war and saved data schema are unchanged. Existing client fallback polls and SSE cadence are deliberately not changed in this candidate.

A deterministic local comparison and actual isolated HTTP/mobile tests are required before considering release. Local timing and synthetic 54/144 additional docked-fleet cases measure the code path; they are not observations of live server fleet counts or a guarantee of a Render CPU reduction. If further optimization is needed, profile daily AI, pairwise combat, synchronous local-save I/O, idle roster scans, polling while SSE is healthy, and SSE backpressure separately rather than change several behaviors at once.

## Durable saves: future $0 prototype option, not enabled

- [Render's free service limitations](https://render.com/docs/free): local changes are lost on restart/redeploy/idle spin-down. Free services can restart at any time, cannot attach a disk; free Render Key Value is memory-only, and free Render Postgres expires after 30 days. An external datastore also consumes network bandwidth and Render can suspend excessive service-initiated traffic.
- The repository has an optional Upstash REST checkpoint path, but the default local mode has no external durability. It sends the whole game as plaintext JSON and periodically overwrites one key. It is **not** suitable to enable unchanged. Campaign snapshots contain bearer-token keys, private messages, routes, and every nation's resources; never expose them publicly or send them to a third party in plaintext.
- [Upstash Redis durability](https://upstash.com/docs/redis/features/durability), [billing](https://upstash.com/docs/redis/overall/billing), [pricing](https://upstash.com/pricing/redis), [security](https://upstash.com/docs/redis/features/security), and [FAQ](https://upstash.com/docs/redis/help/faq) checked December 30, 2026. The claimed free account presently offers one database, 500,000 commands/month, 250 MB stored and 10 GB monthly bandwidth; verify those limits again before any setup. Adding a payment method upgrades free resources to paid. Do not add a card, pay for HA, enable auto-upgrades, or use the unclaimed short-lived scratch database. Long-inactive free resources can be removed; no SLA or guarantee.

Suggested later design, only after the owner ends the active test campaign and explicitly approves remote setup:

1. Keep one owner-controlled, single-region free database with no payment method. Use a dedicated campaign key namespace and minimal-scoped credential where supported; server-only HTTPS REST bearer token and a separate randomly generated 256-bit encryption key in service secrets. No secrets in Git, application HTML, URL, logs, client tokens or support messages.
2. Serialize and gzip the authoritative state, then encrypt and authenticate with AES-256-GCM using a fresh random nonce for every checkpoint. Include format/schema/map revision, campaign identifier, monotonic checkpoint epoch, revision, and integrity metadata in a versioned envelope. Do not log ciphertext inputs or plaintext contents. Keep the encryption key accessible only to the owner/service with a separate secure recovery copy.
3. Write a current and bounded previous checkpoint atomically with revision compare-and-set and instance fencing, preventing a terminating old process from overwriting a newer instance during a deploy. A transient network/read failure, wrong credential, bad authentication tag or incompatible save must never silently overwrite the last known good checkpoint with a fresh empty campaign. Restore validation, map migration and seat/privacy verification must precede accepting gameplay.
4. Use a bounded dirty-checkpoint cadence (start with 60–120 seconds; graceful shutdown best effort), exponential retry/backoff and monotonically acknowledged revision. Monitor compressed envelope size and actual command/bandwidth usage; reserve headroom for compare-and-set commands, writes, backup copies, boots and retries. At one full SET per 15 seconds, 30 days produces 172,800 writes; a large full snapshot could exceed the free bandwidth limit even though command count fits. At 60 seconds, at most 44,640 interval opportunities per 31-day month; budget all actual operations/bytes, including redundancy, not just cadence. If quota or size is unsafe, slow future saves transparently or remain local; do not incur fees. Expose only non-sensitive last successful checkpoint age/status, not raw save data.
5. Test in a local mocked datastore first: authenticated round-trip with all private seats/commands preserved, corrupt/truncated envelope rejection, missing key versus failed read, stale writer rejection, interrupted write, previous-checkpoint restore, free-quota cutoff and graceful shutdown. Then obtain explicit permission for a separate free account connection and isolated test. A user-owned independent encrypted backup/recovery plan is needed because a free provider can discontinue an idle account.
6. Initial remote-enable deployment cannot magically recover the current free instance's local campaign file after it is replaced. Unless an independently designed authenticated migration becomes available first, deliberately begin a new campaign after the active session ends. No public save export, no lost-seat recreation by name, and no attempt to bypass current privacy.

No live service resources, settings, environment variables, persistence configuration, secrets, credentials, or campaign data were changed in this work. Durable storage is a future separate release, not part of the CPU-only runtime candidate.

## Offline checkpoint prototype (not an enabled persistence mode)

The isolated prototype adds durable-checkpoint.cjs, durable-checkpoint-mock.cjs and
test/durable-checkpoint.test.js. It is deliberately **not imported by server.js**,
has no HTTP client, provider URL, credential lookup, environment toggle, health endpoint,
configuration migration or deployment step. Existing local gameplay and local-save bytes
are unchanged. The old plaintext REST option remains unmodified and **must not be enabled**.
No real database, storage, account, production data, source secrets, or payment was used.

- Every snapshot is JSON, gzip, then AES-256-GCM with a new 96-bit random nonce, separate
  256-bit supplied key, 128-bit authentication tag, and authenticated format, campaign
  namespace, map revision, checkpoint epoch/sequence and game revision. Only ciphertext,
  nonce, tag, bounded non-secret metadata, and CAS version/fence are in the mock record.
  The key is copied in process, never persisted. Tests use synthetic keys/seats only.
  Metadata necessarily reveals checkpoint frequency and revision count; this is not
  protection against provider-side traffic analysis.
- Limits: 4 MiB uncompressed, 128 KiB encoded per envelope, two envelopes plus record
  metadata. Reject oversized envelope, malformed base64, wrong key/campaign/map/schema,
  corrupt tag or compressed payload, decompression output over the uncompressed bound,
  revision mismatch and malformed campaign structures. Validate exact province set,
  known owner/controller, playable seat/token/proof, distinct claimed nations, formation
  locations/routes and key field types. Full semantic validation of every battle,
  cargo, queue, command, treaty, and historical migration is not claimed; exact current
  map revision only. A future integration needs a versioned migration and private-state
  validation gate, not relaxed acceptance of future schema/map versions.
- The provider interface is only atomic read(namespace) and
  cas(namespace, expectedVersionOrNull, record). It must distinguish null as
  genuinely absent from any failure. Initialization requires an explicit flag and
  initial authoritative snapshot. Validate both current and previous before attempting
  CAS claim; claim increments the writer epoch without rewriting the checkpoint.
  Each dirty save atomically rotates current to previous and increments version.
  A writer fenced by any later successful acquisition cannot commit stale state,
  including a delayed shutdown. A failed read, lost response or corrupt current
  never silently seeds a new game; explicit previous recovery is a separate choice
  preserving the authenticated backup and advancing epoch. Restoration can rewind
  to the previous verified revision only under that choice.
- Lost CAS responses reconcile against exact record bytes: committed candidate is
  acknowledged; unchanged prior record backs off; different record fences old writer.
  Failed reconciliation makes that writer uncertain and stops further writes until
  a fresh verified acquisition. Lost response during boot rejects startup; fresh
  acquisition may safely supersede a committed claim. The mock models atomic
  transitions; it is **not** evidence that an actual Redis REST command or another
  provider is safe under failure.
- The default dirty attempt cap is 120 seconds; clean state creates no writes.
  Backoff is bounded (120 seconds to 15 minutes); a graceful close waits for one
  pending save, then uses the newest dirty snapshot, with one permitted final attempt
  outside the ordinary timer if not backing off. The caller is responsible for
  driving interval calls and stopping gameplay before final capture. No live
  application timers or signal handlers are changed. Real provider deadlines must
  bound shutdown time. Fencing prevents stale *storage writes*, not simultaneous
  gameplay acceptance; future integration must stop old instance writes/orders on
  loss of authority and resolve deployment overlap explicitly.
- At the maximum encoded payload, a full record replacement could transfer about
  256 KiB per dirty attempt; 22,320 opportunities in a 31-day month at 120 seconds
  is about 5.85 GB decimal before headers, reads, backup/recovery and retries.
  Actual network shape depends on the atomic provider implementation. A 60-second
  cadence at that worst case exceeds a nominal 10 GB allowance. The mock has
  explicit operation and byte caps; it aborts before an over-budget write.
  These are local test counters, not a verified account-wide monthly quota
  mechanism. A real adapter must budget across process replacements, initialization,
  traffic and retries and cut off safely without billing. Never add payment.
- Authenticated ciphertext does not by itself prevent a hostile provider replaying
  a whole previously valid record, including its metadata and CAS counter; durable
  anti-rollback needs a separately trusted anchor/audit and owner-controlled backup.
  The mock models an honest atomic provider with failures, not Byzantine behavior.
  Real credential scoping, durable commit/atomic CAS, network/timeouts, backup and
  key recovery, cross-instance lease, quotas, privacy and failure behavior all
  require separate design review and owner-approved isolated testing.
- The test harness creates an actual synthetic campaign on loopback, claims three
  seats, sends a private message, marches and pauses an army, closes the unmodified
  server, encrypts the authoritative save into mock, removes the original local
  file, validates/decrypts into a new isolated local file, and starts the same
  unmodified server. It verifies original token and join proof, preserved private
  messages only for participants, paused movement/resume, new checkpoint and
  previous exact snapshot. This simulates local-file loss; it does **not** recover
  existing production campaigns or prove persistence across mock-process loss.

Run node --test test/durable-checkpoint.test.js or the normal full source suite.
The mock exists only in memory. No real remote integration or production rollout
until the owner deliberately ends a campaign and separately approves setup.
