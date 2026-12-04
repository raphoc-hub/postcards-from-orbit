---
name: run-eval
description: Run Postcards from Orbit's evaluation once (offline harness, or real models when asked), read the report, and log the iteration in eval/ITERATIONS.md. Use when asked to evaluate, test the agent's judgement, or check a fix. Rival's suite is npm run eval; Vigía's is npm run vigia:eval.
---
1. Always first, free: `npm run orbit:eval -- --mock`. It must pass every case it runs (17 of 17 on 4 Dec 2026; the 6 inspection cases on real roofs need the real inspector and are skipped offline). The report is `eval/orbit/results/latest-mock.md`.
2. Also free, about a minute, no model call: `npm run orbit:eval -- --live-check` confirms the 18 hand-labelled real roofs are still in their photo windows.
3. Only if asked for a real run: `npm run orbit:eval -- --label "iteration N"`. It needs the key in `.env` (presence checked by `npm run orbit:preflight`, never printed). Run it once. Never loop it: the key is shared with the class.
4. Read `eval/orbit/results/latest.md`. For each failure, separate a code check that failed from a judge that marked down a card, and read the judge's reason.
5. Fix the root cause in code where a rule matters (`src/orbit/guards.js`, `src/orbit/estimate.js`), add a test in `test/orbit-*.test.js`, and re-run only the failing cases: `npm run orbit:eval -- --cases id1,id2 --label "iteration N+1"`.
6. Append the run to `eval/ITERATIONS.md`: date, score, what failed, why, what changed. Then update sheet 14 of `presentation/deck/index.html` ("Run 1") with the real result.
