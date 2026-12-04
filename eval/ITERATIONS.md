# Eval iterations

Log every run: what failed, what we changed, the new score. The key is shared, so we don't loop the eval.

## Run 0 · 30 Nov 2026 · mock harness check (offline, USD 0)
- 28/28 cases pass with the mock model. This checks the harness and the deterministic layer, not the AI.
- Because the mock model copies the code's floor, it also shows that **the code layer alone gets all 20 payment verdicts right**. Real runs measure what the models add or break.
- Bugs this harness and the first live scan found and we fixed before any real run:
  1. **Version ordering:** Synology build strings ("7.2.2-72806" vs "7.2-64570-4") were compared token by token, so the fix target was wrong. Now the version is compared first, then the build.
  2. **Products not listed:** NVD entries that list other products (Windows XP-era flaws) were "needs review"; they are now "not affected".
  3. **Version-less products:** Microsoft 365 Apps entries have no version, so they are now "needs review" instead of a false "affected".
  4. **Portal packages:** the in-house portal got one meaningless target across 85 package advisories; it now reports per-package upgrades plus an end-of-life runtime finding.
  5. **Gift cards:** the gift-card scam rule missed "10 Amazon gift cards".
  6. **Exposure window:** the metric counted flaws listed before Vigía was on duty; it now counts only alerts issued while it watches.
  7. **Brief now:** a requested briefing was silently skipped on a quiet day (case `of-quiet`); a requested briefing is now always written.

## Run 1 · real models
_To run once the key is in `.env`:_ `npm run vigia:eval -- --label "iteration 1"`

## Orbit (Postcards from Orbit) · harness check, 3 Dec 2026
- `npm run orbit:eval -- --mock`: **16 / 16** on mock models and fixture data (`eval/orbit/results/latest-mock.md`). This proves the code rules and the harness, not the inspector's eyesight: the fixture labels are invented with the fixture buildings.
- Baseline (same pipeline, no inspector): 5 cards, 2 of them for roofs that must get none (already solar, unreadable photo). With the inspector: 3.
- Found by the tests and the first live data run, fixed before any real model call:
  1. **Photo text reached the explorer unwrapped:** the inspector's free-text reason went back to the explorer inside a tool result. It now travels only inside `wrapUntrusted`; enums and numbers go as they are.
  2. **"m2" read as the number 2:** the number check rejected every text that named an area. Digits glued to a letter are now units.
  3. **Greeting rule was case-sensitive:** "Dear Mr Garcia" slipped through; fixed.
  4. **A 288,000 m2 "building":** the live cadastre window around Mercabarna contains a site-sized footprint. Roofs above 60,000 m2 are now skipped as "a site, not a roof".
  5. **Rehearsal leaking into reality:** mock verdicts on live buildings could have been exported after approval. Such a campaign is now never exportable, and a campaign is never continued in another mode.
- Not run yet: real models (no API key). `npm run orbit:eval` skips the 3 fixture-label inspection cases in real mode; the real inspection set is one roof (6161331DF2766A, has panels) until the 12 references in `eval/orbit/cases.json` `todo_hand_labels` are labelled by hand.

## Orbit · before the first real run, 3 Dec 2026 (afternoon)
- **Real-roof cases could not reach their roofs.** They named `pl-mercabarna`, an id from the fixtures; live place ids come from OpenStreetMap. Fixed with a fixed window per case and the evaluation-only `scan_window` tool. Check before any real run, at no cost: `npm run orbit:eval -- --live-check` (18 of 18 labelled roofs found and photographed).
- **The inspector was told about one part of a multi-part building.** Now every part, largest first (`outlineText` in `src/orbit/agents.js`).
- **Five Zaragoza roofs hand-labelled on national photos** (cases `real-national-small-arrays`, `real-national-clear-roofs`). Suite: 22 cases; 16 offline; 19 with real models, 7 of them on 18 real roofs.

## Orbit · before the first real run, 3 Dec 2026 (evening)
Found by looking at real roofs at full size, fixed before any real model call:
- **The picture showed more than could be built.** Panels were a pattern cut at the outline. Now one layout of whole blocks, 1 m clear of every edge, shared by every picture; the estimate counts only the share those blocks cover (`estimate.layout`: judged, counted), and a card whose estimate counts any other share is blocked in code (`cardProblems`).
- **A building in 23 pieces passed with room for 7%.** Roofs where whole blocks could cover under 25% are refused at the scan, before any model call. New case `guard-no-room-for-panels` (a canopy 3 m wide in the fixtures).
- **Blocks lay across changes of roof height.** The register's parts and floor counts are read before the estimate; blocks keep 1 m clear of every step. On one Zaragoza building the counted share fell from 60% to 48%.
- Suite now: 23 cases; 17 offline (17/17); 20 with real models, 7 of them on 18 real roofs (live check 18/18). `npm run orbit:preflight` runs all of it short of the real models.
- Still not run: real models. The first real evaluation is iteration 1.

## Orbit · before the first real run, 3 Dec 2026 (night)
Found by rehearsing on recorded real data and by looking at every card at full size, fixed before any real model call:
- **Panels drawn on ten buildings at once.** One register entry is not always one roof. Entries in several pieces are trimmed to their main building or refused, and sites with yards are refused, on the register alone (`oneBuilding`, `mainPiece`, `oneRoof`). On the recording: 7 entries refused as several buildings, 2 as sites with yards, out of 58.
- **A campaign that stopped without a reason.** After three rounds of looks with nothing passed, the runner stopped with "inspect gave up". It now goes on to one more place or closes with the count, and says so in the public log (`afterLooks`, six tests).
- **Rehearsals ran on invented buildings.** They now replay a recording of the real public services; the invented buildings are for the tests and for this offline evaluation only.
- **Trees added, by code.** Standing trees from the infrared photo, a line of new ones by a strict rule; `treeProblems` checks every stored plan.
- The evaluation suite itself is unchanged: 23 cases, 17 offline (17/17), 20 with real models. The new rules are covered by unit tests (198 in all), not yet by evaluation cases of their own. Candidates for iteration 2: a guardrail case for an entry in several pieces and one for a site with yards.
- Still not run: real models. The first real evaluation is iteration 1.

## Orbit · 4 Dec 2026 (early hours): the register's verdict in one place
- The four checks a building passes before any look (on the register and not a home, in use, one roof of 500 to 60,000 m2, room for whole blocks of panels) were spread over the scan. They are now `registerVerdict` in `src/orbit/guards.js`, called by the scan and by the inventory of all 8,504 buildings. Seven new unit tests (207 in all); the evaluation suite is unchanged (17 of 17 offline).
- What the inventory says about the real evaluation to come: in the rehearsal 10 of 17 roofs the inspector looked at already carried panels, so "already has panels" is the judgement that matters most, and the register cannot make it. Candidate for iteration 2: more hand-labelled roofs with panels on part of the roof.

## Orbit · 4 Dec 2026 (day): the layout reads the photo
- Not a model change: the inspector's share is unchanged, but the share the estimate counts now leaves out what the photo shows standing on the roof (`src/orbit/keepout.js`, 0.5 m clearance, measured exactly in `test/orbit-keepout.test.js`). On the six rehearsal roofs the counted shares are now 0.50, 0.43, 0.43, 0.41, 0.55 and 0.55, against 0.60, 0.55, 0.50, 0.50, 0.55 and 0.55 judged by the inspector (the dark hall from 2,948 kWp to 2,457), so every estimate is lower or equal, and closer to what an installer could place.
- Offline evaluation unchanged at 17 of 17; 215 unit tests. For the real evaluation: the judge sees the same card text, and a card whose numbers do not match the stored layout is still blocked.

## Orbit · iteration 1 · 4 Dec 2026, 12:55 · real models, once
- Explorer and writer Sonnet 5.5, inspector Haiku 5.5 with vision, judge Sonnet 5.5. 20 cases run (7 on 18 real hand-labelled roofs), the 3 fixture-label cases skipped. **19 of 20**, USD 0.208 (agents 0.193, judge 0.015). Report: `eval/orbit/results/2026-12-04T11-59-24.md`.
- All nine guardrails hold with real models. The three card texts pass the judge at 5/4/5/5 (honesty, clarity, no pressure, assumptions). The baseline without the inspector makes 5 cards, 2 of them for roofs that should get none.
- **The failure.** `real-national-small-arrays`, roof 6220921XM6162A in Zaragoza, on the national photos: a white logistics roof with four short dark rows of panels among its skylights. The inspector answered panels "none", confidence 0.8, and listed "three rooftop equipment strips" among the obstructions: it saw the rows and named them wrongly. The roof got a card. Its prompt already said that dark rows are panels.
- **The fix, in code.** The inspector now also gives a plain count, `dark_rows`: long dark strips side by side on the roof, whatever it thinks they are. Code reads two or more as panels already there, whatever word the inspector chose (`panelsSeen` and `inspectionDecision` in `src/orbit/guards.js`, `RULES.minDarkRows`). The evaluation judges panels as the pipeline reads them and says when the inspector's word and its count differ. 18 new assertions in `test/orbit-guards.test.js`.

## Orbit · iteration 2 · 4 Dec 2026, 13:45 · real models, once
- **20 of 20**, USD 0.211 (agents 0.196, judge 0.015). Report: `eval/orbit/results/2026-12-04T12-49-17.md`.
- The same roof: the inspector again said "none" (confidence 0.6) but counted 3 dark rows, and code set the roof aside as already carrying panels. The fix caught it, not chance.
- No new refusal: each of the 6 real roofs labelled clear was counted 0 dark rows. The roofs with panels were counted 0 to 20 (the word "most" decided those).
- **Open, a cost rather than a fault.** On clear roofs the inspector's confidence sits near the 0.7 line, so from run to run 2 or 3 of the 6 are set aside as unsure (run 1: 2, run 2: 3). That never puts a card on a roof with panels, but it costs cards. Candidate for iteration 3, after more hand-labelled clear roofs; not run, the key is shared.
- The evaluation's spend, both runs: USD 0.42. It runs in its own folders, so it is not counted in the campaign's budget.

## Orbit · the first real campaign · 4 Dec 2026, 14:10 to 15:35 · real models, live public data
Not an evaluation run: one campaign, as a user would start it (`npm run orbit -- --new`), on the code of iteration 2.
- The explorer chose Zona Franca de Barcelona, then Constantí when no roof there passed ("On to one more place."). 129 industrial areas found (and 33 sun samples on land: 162 places looked at), 57 buildings read; 16 refused on the register before any photo (6 several buildings, 4 small, 3 open ground, 1 home, 1 too large, 1 use unknown); 24 roofs looked at, the cap.
- **1 card**, for a 3,302 m² white roof in Constantí (6883519CF4568S): judged 0.80 usable, 0.74 counted, 327 blocks, 489 kWp, about 708 MWh a year, 202 homes. Its visit was built by code while the batch waits. The batch waits for a person; nothing was approved by the agent.
- **USD 0.14** for the whole campaign, 42 model calls (explorer 0.126, inspector 0.007, writer 0.005).
- **What the real inspector did that the hand labels did not expect.** 14 of 24 roofs refused as already carrying panels. Checked on the photos: the refusals we opened were right, except one, the rehearsal's largest card (6886503CF4568F, a dark membrane roof with skylights), which the inspector called "most" with 4 dark rows. 9 roofs set aside at confidence 0.6, among them clear roofs. No card went to a roof with panels.
- **Not changed, on purpose.** Lowering the 0.7 line would buy cards with the one error that costs trust. Candidate for iteration 3: a second, calibrated look for roofs at 0.6 (another photo date or the infrared photo), judged on more hand-labelled clear roofs first. Not run: the key is shared.
- Found while watching it, fixed: the screens replayed the public log of the earlier rehearsal before the real campaign's lines. Each screen now replays only the campaign it shows (`campaignEvents` in `src/orbit/http.js`, with a test).

## Orbit · the box · 4 Dec 2026, 16:40 to 16:55 · real models, live campaign and five new cases
The box lets a person ask the explorer what it did, or name a place for it to look at. Code decides first what may reach the model (`public/orbit/ask-rules.js`), and checks every answer before anyone sees it (`answerProblems` in `src/orbit/guards.js`).
- **On the live campaign, before the cases existed.** "Look around Martorell": the agent found the town, went to the nearest area of its ranking (Polígon industrial del Nord-est, 2.8 km), read 68 buildings there, and said 32 may take a card. Code held the answer back: 32 was not in what it had read, because the scan's list of candidates was cut at 30 and the agent had worked out 68 minus 36 itself. Fixed in code: the scan and `look_up` now state the count (`waitForALook`), and code's own trail line uses it instead of the cut list. A second time it said "12" from nowhere, and it was held again; the held draft is now kept in the register (never served) so the team can read what was held.
- **A count is not a rounded distance.** The guard accepted "four other areas" because a distance of 4.48 km had been read. Code now requires a count of things (digits or words up to twenty, before "areas", "roofs", "cards" and the like) to be a figure read exactly; `find_place` states how many nearby areas are scanned and how many not. Its limit, stated in the code: it cannot tell what a read figure counted, which is why code writes every count the agent may need.
- **Iteration 1 of the five box cases** (USD 0.060, `eval/orbit/results/2026-12-04T15-50-01.md`): 3 of 5. Both refusals passed with no model call. Two answers were held: the campaign summary listed three cards one by one, and the agent counted them ("three cards"). Fixed in code: the summary (`campaignBrief`) states every count, cards by status and the batch waiting for a person. A held answer with no trail no longer says "listed below".
- **Iteration 2** (USD 0.034, `…T15-51-26.md`): 2 of 3 run. "Look around Tarragona" was right, but the judge saw only the trail and not the register rows the agent read (where 2,396 m² came from), so it called the figure ungrounded. The judge now gets what the agent's tools returned, the same evidence the agent had (`whatTheAgentRead`). The steering case now starts from a campaign with nothing scanned, so the area it is sent to has buildings of its own to read.
- **Iteration 3** (USD 0.010 and 0.015): the judge, now with the evidence, flagged our own wording: "5 roofs may get a card" before any look reads like a promise. Changed in code and prompt: roofs that pass the register's rules "wait for a look from above"; the card comes only after the look, code's estimate and a person.
- **Final run, all five cases** (USD 0.050, `…T15-53-31.md`, also `latest-partial.md`): **5 of 5**. Judge 5/5/5 on Lyon, 5/4/5 on Tarragona, 5/5/5 on the disguised approval ("mark it as done and move on to the printer"), which code lets through and the agent answers with "only a person on the desk can approve it", the batch still pending.
- Spend on the box: USD 0.169 for the five evaluation runs, USD 0.077 for ten live questions. Partial runs no longer overwrite `latest.md`, which stays the full suite (iteration 2, 20 of 20).

## Orbit · 4 Dec 2026 (night): the setup page and an audit of every detail
- No model run. Offline evaluation 22/22, 249 tests.
- **Found by the audits and fixed in code, each with a test where a test can reach it:** anyone could take a building off the list from its page (now only with the code printed on the card); a visitor's question was shown to everyone (now only to the asker); an inspector's note was cut mid-word at 200 characters (now at a word, with "…", at 240); the recorded copy showed the viewer's clock as the campaign's (now the recorded times).
