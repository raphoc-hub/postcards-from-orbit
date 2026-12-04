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
_To run once the key is in `.env`:_ `npm run eval -- --label "iteration 1"`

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

## Orbit · 4 Dec 2026 (night): the register's verdict in one place
- The four checks a building passes before any look (on the register and not a home, in use, one roof of 500 to 60,000 m2, room for whole blocks of panels) were spread over the scan. They are now `registerVerdict` in `src/orbit/guards.js`, called by the scan and by the inventory of all 8,504 buildings. Seven new unit tests (207 in all); the evaluation suite is unchanged (17 of 17 offline).
- What the inventory says about the real evaluation to come: in the rehearsal 10 of 17 roofs the inspector looked at already carried panels, so "already has panels" is the judgement that matters most, and the register cannot make it. Candidate for iteration 2: more hand-labelled roofs with panels on part of the roof.

## Orbit · 4 Dec 2026 (day): the layout reads the photo
- Not a model change: the inspector's share is unchanged, but the share the estimate counts now leaves out what the photo shows standing on the roof (`src/orbit/keepout.js`, 0.5 m clearance, measured exactly in `test/orbit-keepout.test.js`). On the six rehearsal roofs the counted shares are now 0.50, 0.43, 0.43, 0.41, 0.55 and 0.55, against 0.60, 0.55, 0.50, 0.50, 0.55 and 0.55 judged by the inspector (the dark hall from 2,948 kWp to 2,457), so every estimate is lower or equal, and closer to what an installer could place.
- Offline evaluation unchanged at 17 of 17; 215 unit tests. For the real evaluation: the judge sees the same card text, and a card whose numbers do not match the stored layout is still blocked.
