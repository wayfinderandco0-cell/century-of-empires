# Negotiated territorial peace and recovery, rebased on #283 (January 1)
Candidate based on exact current live #283 commit a80315a1e46ea8173838ead93cf4c549c89a8725, tree e3614f2b6a51e3126961e04348bbf8c7d16d0f78. Reuses the four independently reviewed #278 policy edits. Existing #282 tactical local contacts/battle relief, #283 Gazette, world, client, command controls and data remain unchanged. No deployment.

The proposer must be an AI nation already at war, with at least seven observed war days, an intact homeland, actual strain (multiple wars, food shortage or low cash), no active bilateral battle/contact, no linked allied/protectorate obligations, no surrender settlement/pending offer, and a genuine occupied adjacent noncapital province. Demand at most one province; independent recipient uses existing acceptance rules. Human recipient must explicitly accept/reject. Other occupation returns under existing treaty rules. AI re-initiation is blocked for 42 campaign days after actual accepted territorial settlements; ordinary white peace remains 21. Human choice to declare war is unchanged.

A new directly demonstrated pre-existing #283 issue: actual peace cancellation of an in-flight local pursuit left its old target metadata on the stationed army, blocking a new lawful nearby contact in another war the next day. The only additional runtime change calls the established route-bound pursuit cleanup precisely when that existing peace branch cancels a march. It does not change the route decision, ownership transfer, treaty price, political authority or unrelated active routes. Exact baseline reproduction and resulting next-day legal response tests passed.

Final server SHA256 33c37abe5ec50e11a06308ed9cae83a0010e780d0c3da8af28ed44b81dfa3721, Git blob e40a0d9a4493fc5bf42c5cf0065116a6d3c769e1. Exact inverse restores current live server SHA e9057612a474a1e38e54d8b57f5499851e0b6d5fdadc1ec2878e932640814295 and passes prior Gazette/contact/command proof chain.

## Fresh matched passive simulations on current #283, not old #274
Six full 90-day actual engine runs with deterministic seeds and same human spectator in each pair. Final exact candidate, after route-metadata cleanup:

| Metric | 1780 GB | 1781 PR | 1782 PL |
|---|---:|---:|---:|
| Eliminated nations | 4→3 | 5→4 | 3→1 |
| Accepted territorial peace | 0→2 | 0→1 | 0→3 |
| Autonomous declarations | 9→8 | 11→12 | 7→9 |
| War pair-days | 214→144 | 185→198 | 299→252 |
| Land orders | 359→282 | 363→367 | 512→249 |
| Visible defense orders | 218→154 | 186→199 | 266→148 |
| Local contact pursuits | 11→11 | 6→6 | 8→4 |
| Visible defense/war pair-day | 1.02→1.07 | 1.01→1.01 | .89→.59 |
| Engaged formation-days | 427→450 | 462→430 | 430→309 |
| Original/current legal home-loss territory-days | 267→237 | 280→295 | 403→350 |
| Supply-shortage nation-days | 14→17 | 12→24 | 5→17 |
| Paid production / market orders | 371/1274→371/1260 | 377/1061→370/1068 | 377/1274→370/1265 |

Net: eliminated 12→8 (four more states survive across sample), accepted territorial settlements 0→6, aggregate war-pair-days 698→594. One recurrent autonomous declaration, exactly 48 days after settlement; zero cooldown violations or human autoaccept, unlawful neutral march, duplicate accepted same-day land orders, capital depletion below the established floor, negative stocks or incorrect paid costs.

Tradeoffs, not a universal military or economic improvement: declarations 27→29, aggregate land orders 1234→898. Seed1782 visible defense per war pair-day fell .89→.59; France ended its Netherlands conflict with one Rotterdam cession on day42 and changed its front against Prussia, Switzerland ceded Zurich day42, and Russia ended the Ottoman front by ceding Smolensk day85. Engaged and marching formation-days 430→309 and 528→255, overall home-loss days 403→350. France's home loss-days 22→0, but Prussia's 1→40 and one home province lost at the end versus none before. Less war and altered strategic geography are meaningful; do not claim improved defense in every seed. Existing direct local pursuit/Warsaw reinforcement actual regression cases remain green.

All extra shortage days are Switzerland, which survives the candidate horizon in every seed. Surviving days 88/81/81→91/91/91; shortage rates among Swiss surviving days 15.9%/6.2%/6.2%→18.7% each. Last surviving food0, cash15 and net income0 both variants. The additional shortage is predominantly longer survival exposure plus some changed onset; its economy still needs separate work. Aggregate shortage/surviving-nation-days 0.93%/.82%/.32%→1.13%/1.63%/1.07%. Other shortage nation-days unchanged (Prussia 7 in seed1781).

## Focused and actual entry-point verification
43 focused source tests passed: prior six limited/territorial/white peace tests, existing stalemate diplomacy/linked alliances, new exact baseline stale-pursuit and subsequent lawful other-war contact, stale territorial offer/rejection, Warsaw and nearby-contact engine cases, Gazette compatibility. Actual disposable HTTP integration on final engine passed: AI-generated one-province proposal, human acceptance, one province legally ceded and other returned, separate war preserved, 42-day AI recovery persisted through restart, and human redeclaration allowed. Paired actual mobile browser workflow will verify the actual on-screen terms, canceled confirmation without order, explicit response, persisted recovery and manual redeclaration, plus the full #283 Gazette and command/AI regressions.

## Matched actively commanded Prussia campaign
Three independently matched full 90-day pairs against the exact #283 server, same seven accepted human orders (Breslau, deliberate war on Poland, five subsequent marches) and exact timings in each pair. No human aid, resources or ownership edits. Candidate never accepts for the human.

| Seed / pace | Poland minimum/final original 6 home provinces | Polish land orders | Polish local pursuits | observed PR–PL town battle sites | independently accepted territorial peace (other fronts) |
|---|---:|---:|---:|---:|---:|
| 1780 rapid | 0/0→0/0 | 16→17 | 0→0 | 0→0 | 0→4 |
| 1781 one day | 3/6→3/6 | 91→97 | 0→1 | 1→1 | 0→2 |
| 1782 one day | 3/6→3/6 | 75→178 | 1→0 | 1→1 | 0→2 |

By day90 the PR–PL war ended in all six runs. The rapid sweep still overwhelms Poland in either engine; this limited peace policy does not solve that separate rapid-defense gap. The paced campaigns retained all six original home provinces in both. Evidence supports this as a narrow negotiated-peace improvement with different emergent balance, not a claim of universal stronger aggression. Reproduction scripts: `scripts/ai-peace-strategy-benchmark.cjs` (passive; set AI_BENCHMARK_SOURCE to exact baseline for paired runs) and `scripts/ai-peace-active-benchmark.cjs` (both exact sources). No production changes.
