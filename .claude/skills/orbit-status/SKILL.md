---
name: orbit-status
description: Read-only status of the Postcards from Orbit campaign - stage, places scanned, cards waiting for a person, refusals by reason, spend against the budget, runner heartbeat and kill switch. Use when asked "where is the campaign", "what is it doing", "how much has it spent" or before approving a batch. Never changes anything.
---
Read only. This skill never writes a file, never calls a model, never approves, exports or presses the kill switch. Those stay with a person on the desk (`/`, admin token).

1. Read the state from the running screens: `curl -s http://localhost:${PORT:-3000}/api/orbit/state`. If nothing answers, say the screens are not running (`npm run orbit:dashboard`) and stop; do not start them yourself unless asked.
   - The sample run that `/orbit?demo=1` replays is not served by that request: it is the file `public/orbit/demo-state.json`, the same shape, one line of about 240 KB. Read fields from it with `node -e`, never print it, and say which of the two you read.
2. Report, in plain sentences, from that one answer:
   - `campaign`: stage and status, whether models are stand-ins (`mock`), whether the kill switch is on (`killed`), and the runner's heartbeat (`runner.alive`, `runner.at`, `runner.status`). `alive: false` means the runner (`npm run orbit`) is not stepping, so an approval will not take effect yet.
   - `counters`: places looked at and scanned, buildings scanned, roofs inspected, cards proposed and approved, refusals with `skippedByReason`.
   - `places` with `status: "scanned"`, in order, with their score.
   - `cards`: for each, the roof's reference, kWp and status. Name the batch that waits (`approvals` with `status: "pending"`) and how many cards are in it.
   - `spend`: EUR so far, EUR per card, print and post per card, against `budgetEur`.
   - The last five lines of `campaign.log`.
3. Never print the whole answer: the state is large (hundreds of kilobytes in the sample run). Pick the fields with `node -e` or `jq`.
4. Never read or print `.env`. Whether the key is set is `npm run orbit:preflight`'s job (it reports presence only).
5. If something looks wrong, point to the matching line of `docs/orbit-runbook.md` section 6 ("If something goes wrong") instead of fixing it.
