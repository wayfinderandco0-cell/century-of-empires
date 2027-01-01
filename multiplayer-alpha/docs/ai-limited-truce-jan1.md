# Limited territorial peace and recovery experiment (January 1)

As of Jan1 #274 is live (`e691d02cadd53e3dd03e2f491134d559b0d5b6f5`, exact tree `e2606c7cc1ba837e60bb9289accb37b6edbb43fe`). Experimental candidate adds the one-province bounded limited peace policy (only actual occupied noncapital adjacent province, own home secure, resource/multiple war strain, existing offer and acceptance path) and extends existing **AI-only** pair cooling from 21 to 42 simulated days only for accepted territorial settlements. White peace still 21 days; no human declaration/choice restriction or automatic acceptance for human. Existing actual peace accept already revalidates territorial/financial terms; no changes to player settlement mechanics. No claim this constitutes a historical treaty duration.

## Matched offline 90-day passive runs
Seed | live #274 eliminated / wars / accepts | limited-21 eliminated / wars / accepts | limited-42 eliminated / wars / accepts | 42-day land / defense / objective / synchronized
---|---|---|---|---
1780 GB | 4 / 9 / 0 | 4 / 11 / 2 | 3 / 10 / 2 | 396 / 230 / 69 / 6
1781 PR | 5 / 10 / 0 | 4 / 14 / 2 | 3 / 12 / 2 | 331 / 190 / 58 / 7
1782 PL | 3 / 8 / 0 | 1 / 9 / 4 | 0 / 9 / 3 | 305 / 176 / 34 / 3
TOTAL 12/27/0 → 9/34/8 → 6/31/7. 21-day version had 5 actual recurrent declarations 27–38 days after treaty. 42-day variant has 2 recurring declarations, both 48 days after treaty, zero cooling violations. Minor survival improves in these samples, yet declarations are still higher than live baseline; Switzerland has 17 shortage days each 42-day sample. Do not claim a global cure. Exact paid production/market transactions 387/1244,368/1061,378/1254; zero duplicate orders, illegal neutral route, emptied or underfloor capital violations across all three.

## Active player tests
Three matched 90-day runs of actual seven accepted Prussian player orders, identical order content/timing in each pair, no resource/ownership hacks. Baseline -> limited-42, count of PL home provinces (original six only), same minimum across seeds. 1780 rapid: orders 7→8; home end 3→4, min 2, local battles one unchanged, peace accepted worldwide 0→5, still PR–PL at war. 1781 paced: PL orders100→79 (after the initial scripted confrontation; not a player challenge measure); home end6→6, min3, two observed local battles, 0→2 accepted peace. 1782 paced: PL orders81→49, home end6→6, min3, two observed local battles, 0→3 peace. Both paced PR–PL wars end by same 90-day horizon, compared exact original human orders. No human auto-accepted terms. Prior 45-day limited-21 experiment had same local outcomes and three/single/two AI peace acceptances elsewhere.

Six focused initiative and territorial cooling tests passed, ruling revalidated ordinary white-peace 21 and manual human redeclaration unaffected. Combined exact inverse restores #274 bytes; full source 637/637 passed (233.259s). New candidate NOT released; staging for separate exact QA. Hold until source and actual mobile continuity audits pass; user has only authorized already-live #274.


## Cumulative requalification
This candidate applies the same exact four limited-peace changes atop the live immediate Stop here release 6fa774ce90a914a9b2751d8684731c58004f55d7; existing commander, stop, map, and all data assets are retained. Earlier matched simulations were against #274; repeat checks against the current baseline before any release.
