# Active-player campaign comparison, Jan 1 2027
Research-only deterministic actual engine tests; no production access, no changes to user campaigns. Compare exact live #269 server blob fa51437c85bfc1d8faa5a7749f2346e13a26f43a and cumulative qualified draft #274 blob df9b3195b7a42b63e56ec4585a14cf7af3cedc97. Fresh campaigns, same seeded RNG/clock and same actual player order calls in each pair; PR protected human seat, AI cannot issue orders on behalf of the human seat. Itinerary is an artificial in-game test, not Stanley's exact saved session. No modified resources or preset occupation. Actual orders submitted for each formation, not direct state edits. All 7 intended player orders accepted in each run. Both 21-day runs continue after selected player's itinerary ends.
 
| Run | Polish land orders | Split orders | First accepted land order | Lowest PL-owned-theater provinces controlled | Day21 controlled | Observed local battles |
|---|---|---|---|---|---|---|
| seed1780 rapid, live | 2 | 0 | day4 | 1 | 3 | 0 |
| seed1780 rapid, staged | 5 | 1 | day1 | 2 | 5 | 0 |
| seed1781 one game-day between orders, live | 5 | 0 | after day5 initial peace offer | 1 | 2 | 1 |
| seed1781 paced, staged | 11 | 1 | day3 | 3 | 6 | 2 |

In seed1780 the staged opponent detached and reclaimed occupied provinces while retaining Warsaw. In seed1781 the staged opponent regained all six initial PL provinces by day21; the original PR formation no longer exists at end. This tests the actual reported weakness more directly than passive-seat benchmarks; the improved AI is not perfect and two seeds do not establish global challenge balance. Rapid run did not create a battle; paced run did. Earlier passive campaigns still show fast minor-country collapse. No claims of globally balanced AI. No new gameplay changes. 
 
Run with Node 22: node active-human.cjs /path/to/live269/server.js /path/to/draft274/server.js 1780 21 active-1780.json 0 (or 1781 21 active-1781-paced.json 1). Both server directory trees needed for their real modules and data. Script output includes all player commands, recorded Polish land/peace orders, daily snapshots and observed battles. Baseline run output produced before pause support was added; unpaused behavior unchanged. Exact output snapshots local sha256 6d3f2d34d1f19138eaa1915f2b810e6704b47c9b5cef2cc12ca0a66cbc265ecc and 045921d5764c02ae4a7aa55a9c1f33fa88083c4edcee66e6e1a73dfc3662a961. Results do not imply a production release.
