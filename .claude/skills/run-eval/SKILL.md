---
name: run-eval
description: Run Rival's eval suite once (mock or real; Vigía's is npm run vigia:eval), read the report, and log the iteration in eval/ITERATIONS.md. Use when asked to evaluate, test the agent's judgement, or check a fix.
---
1. Run `npm run eval -- --mock` first (free) to make sure the harness is green.
2. Only if asked for a real run: `npm run eval -- --label "iteration N"`. It costs about USD 0.5. Never loop it: the API key is shared.
3. Read `eval/results/latest.md`. For each failure, separate "code check failed" from "judge failed", and read the judge's rationale.
4. Fix the root cause (prompt, fraud rule or code), add a unit test if the bug was in code, then re-run only the failing cases with `--cases id1,id2`.
5. Append the run to `eval/ITERATIONS.md`: date, score, what failed, what changed.
