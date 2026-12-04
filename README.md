# POSTCARDS FROM ORBIT

**You can tell it where to look, but you don't have to.** An AI starts from the whole planet, narrows down by itself to one roof, refuses the wrong ones, and posts the owner a postcard that carries the path it took and opens a visit of the place after the plan. The plan is solar panels on the roof and, where the plot has room for them, a line of trees.

![The explorer looks at the planet: the sun at every point of a world grid](docs/design/sample/h2-planet.jpg)

1. **Look at the planet.** Code samples the sun at 96 points around the globe (EU PVGIS). 33 are on land. There is no list of cities.
2. **Find what is there.** In the region whose building register and aerial photos are open and sharp enough to read a roof (today: Catalonia), it asks OpenStreetMap for every large industrial area: 129 of them on 3 Dec 2026. Code scores each by sun and size. The explorer agent chooses one and says why. Nobody gives it an address, a list or a town.
3. **Scan.** It reads the public building register for the area it chose and keeps large non-residential roofs. One entry in the register is not always one roof: an entry made of several separate buildings, or a site that is mostly yards, is set aside here, before any photo is fetched.
4. **Inspect.** A vision model looks at the aerial photo of each roof and answers in a fixed form: roof type, panels already there, a count of dark rows on the roof, obstructions, usable share, confidence. Code decides: panels, two or more dark rows, or doubt, and the roof is skipped.
5. **Refuse.** Code, not the model, turns roofs down: housing, under 500 m2, over 60,000 m2, several buildings under one entry, a site with yards, an outline too narrow or too broken up to hold whole blocks of panels, panels already there, or a photo the inspector is unsure about. Each refusal is kept with its reason. When fewer than three roofs pass in a place, it goes on to one more place by itself (four places and 24 looks at most). When nothing passes anywhere, the campaign closes and says why on every screen.
6. **Estimate.** Code only: installed power, yearly energy (EU PVGIS yield) and the homes that equals. It counts only the share of the roof that whole blocks of panels really cover, never more than the inspector judged. Every assumption is stored with the number.
7. **Trees.** Code reads the colour-infrared aerial photo of the roof's own plot and counts the trees that stand there today. It places a line of new ones only where a strict rule finds room: open ground at least 9 m wide along a fence shared with a neighbour, 5 m clear of every building, never on the street side, where a gate could be. Where the rule finds no room, the card says why. No model is asked.
8. **Card.** A two-sided postcard: the owner's roof from above with the plan drawn on it, three plain lines, the estimate, the trees of the plot, a code, and the trail: how many points of the globe, industrial areas, buildings and roofs the AI went through before it reached this one.
9. **A person approves.** Nothing can be exported before a human approves the batch. The app never sends anything itself: cards go by post, never by email.
10. **Visit.** The code opens the roof's own page with every assumption, the same trail, and two buttons: "not interested" and "this is wrong". From there the owner flies over a 3D model of their own block and watches the plan arrive on their roof, among the trees that really stand there. Every card gets this visit while it waits for a person: code builds it in a few seconds from the public building register and aerial photos. No image model is called and nobody prepares anything by hand.

**Ask it, or send it somewhere.** A box on the map and on the desk talks to the explorer. Ask what it is doing, why it chose a roof, why it refused one; or name a town or an industrial area and it goes there.
- Code reads the words first (`public/orbit/ask-rules.js`, the same file on the server and in the browser). Approving, sending, raising the budget, asking about people and "ignore your rules" are refused with the reason, before any model reads them.
- A named place must be in OpenStreetMap and near an industrial area of the explorer's own ranking, in a region whose roofs it can read. "Look around Lyon" gets the reason it cannot; "Look around Martorell" sends it to the nearest area it ranked, within its caps. When the campaign has no looks left, the place opens the next campaign.
- The agent behind the box has four tools: read the campaign, look up a place or a roof, find a place, go and read the register there. None of them approves, sends, exports or spends.
- Every answer is checked in code before anyone sees it: a figure it did not read, a count it made itself, or a claim to have approved or sent something holds the answer back, and the screen says why. The lines saying what it did are written by code.

| It finds the industrial areas itself | And comes down to one roof |
|---|---|
| ![129 industrial areas found in OpenStreetMap, none typed](docs/design/sample/c4-ranked.jpg) | ![The projector on one roof, with the inspector's verdict and the estimate](docs/design/v12/projector.jpg) |

| The card, with the path the AI took | The visit: the plan on the roof, among the trees that stand there today |
|---|---|
| ![A postcard as the server makes it: the roof with its blocks of panels, the estimate, the trees of the plot and the trail](docs/design/v12/card-6886502.jpg) | ![The visit of the same roof, built by code: the real block in 3D, the panels of the card, and every tree where the infrared photo shows one](docs/design/trees/visit-6886502-a.jpg) |

| Every place it found stays on the map | Take the camera and look for yourself |
|---|---|
| ![All 1,251 industrial areas the explorer found with fifteen regions open, each one a mark you can point at](docs/design/v7-steer-1-spain-all-places.jpg) | ![A place the viewer chose: what the explorer knows about it, and the window it would read there](docs/design/v7-steer-4-picked-place.jpg) |

**Open it** (the first two need nothing installed).
- **The live system:** https://postcards-from-orbit-production.up.railway.app. The real campaign of 4 Dec 2026 is there, on Railway: the screens, the agent and its box, seeded from `deploy/seed/`. The agent is paused for now, to spare the class's shared API key: every screen says "not started yet", and the box answers so, in code, at no cost. Started by the team on `/setup`, anyone may ask it at the box (`/orbit`, "Ask the agent"), 3 questions a minute and 10 a day each, under the host's caps (USD 4 in all, USD 1.50 a day, 40 questions a day reach the agent); code refuses approving, sending and "ignore your rules" before any model reads them. Approving stays on the desk, with the admin key the team holds.
- **The recorded copy:** https://postcards-from-orbit.vercel.app. Every screen (`/orbit`, `/cards`, `/`, `/roof/<id>`, `/visit`, `/about`, and `/setup`, which there says how to run it on your own key), read-only, on the real campaign as recorded by `npm run orbit:real` (real models, real costs), with a switch to the sample run on every page. Its box has no agent behind it: it refuses by the same code, shows answers the live agent gave, labelled as recorded (`npm run orbit:asks`), and points to the live system. Rebuilt from `main` on every push (`npm run orbit:static`, `vercel.json`).
- **Your own copy, on your own key:** `npm start`, then `/setup` (below, "Run it"). One command runs the screens and the agent together, seeded from the real campaign of 4 Dec 2026 (`deploy/seed/`); the setup page takes the Anthropic API key (checked with Anthropic before it is kept), checks the nine public data sources, sets the limits and starts the agent. The same image runs on any host with its `Dockerfile` (Railway, Render, Fly), as the live system above does. Guide: "Public host" in [docs/orbit-runbook.md](docs/orbit-runbook.md).

> ESADE · AI Applications and Insights for Entrepreneurs (Prof. Jiho Yang) · Group 2 · December 2026. Build spec: [ORBIT.md](ORBIT.md).

## Ours as a whole, and what exists elsewhere
This was built from an empty folder. No code comes from another project, and the project is not an existing product with features added: its centre is the explorer, and the postcard is where the explorer's work ends up.

Before saying anything about it we tried to prove ourselves wrong ([docs/prior-art-2026-12-03.md](docs/prior-art-2026-12-03.md): four searchers, about 200 searches in ten languages, the closest pages opened and read).

- **Every single part exists somewhere.** AI-made solar postcards are on sale in the US. One vendor skips homes that already have panels. An automatic 3D view of your own building exists in Germany. A utility posts a code that opens a heat picture of your home. A hackathon team built agents that find commercial roofs in a city the user types.
- **We found nobody who built the whole chain**, from the planet to a visit of your own site.
- **Two links were found nowhere:** a system that picks its own geography and carries that choice to one building's letterbox, and a posted card that opens a visit of your own site after the plan.

A search that finds nothing is not proof that nothing exists. And one limit of ours: today roofs can be read in one region, so the explorer samples the sun over the whole planet but its real choice is among the industrial areas of Catalonia.

## How it maps to the brief
- **Model calls:** Claude Sonnet 5.5 (explorer, writer, judge) and Claude Haiku 5.5 with vision (inspector), through `src/llm.js`, which meters every call and stops at the budget.
- **Tool use:** the explorer acts only through tools on an MCP register (`src/mcp/orbit-server.js`): `campaign_state`, `rank_places`, `scan_area`, `inspect_roof`, `estimate`, `propose_card`, `request_approval`, `check_approval`. The register is the single writer of the campaign's data. `rank_places` is the tool that makes it self-directed: it returns the world grid and the industrial areas found in open data, not a list somebody wrote. Behind the box the same explorer gets only four: `campaign_state`, `look_up`, `find_place` (OpenStreetMap, through Nominatim) and `go_look`.
- **Real data, no keys:** EU PVGIS solar yield, OpenStreetMap (industrial areas, © OpenStreetMap contributors), the Spanish cadastre (building outlines, parts, floors, use, plots and addresses), ICGC aerial photos of Catalonia in colour and in colour-infrared, Sentinel-2.
- **Guardrails, in code, each with a test** (`src/orbit/guards.js`):
  - the refusals in step 5;
  - a card is about one roof. An entry in several pieces is trimmed to its main building, or refused when no piece is at least 85% of it; an outline of which the register's own parts roof less than 95% is refused as a site with yards;
  - every number on a card is recomputed from stored inputs, and a mismatch blocks the card;
  - the estimate counts only what the picture shows. One layout (`public/orbit/panel-plan.js`) places whole blocks of panels on the roof: 1 m clear of every edge, part by part, and clear of every line where the building register records a change in the number of floors. The card, the owner's page, the gallery, the desk, the projector and the visit all draw those same blocks, and a card whose estimate counts any other share is blocked;
  - a roof where whole blocks could cover less than 25% is refused before any model looks at it;
  - trees are counted and placed by code (`src/orbit/trees.js`). A new tree stands on the roof's own plot, 2.5 m inside its edge, 5 m from every building and from every crown that stands today; fewer than four in a row is not a line and none is proposed. One sentence, written in one place, says it on the card, the page, the desk and the visit;
  - a campaign never stops without a reason: after each round of looks code decides (`afterLooks` in `src/orbit/runner.js`) to go on to the estimate, to look once more, to try one more place, or to close, and writes the decision in the public log;
  - every card says "estimate", lists its assumptions, names the photo's source, says an AI made it for a student project, and says how to opt out;
  - recipients are "the owner or manager of the building at" an address: no personal names, no people in the analysis;
  - text from the register, from OpenStreetMap or from the web reaches a model only wrapped as untrusted data, and only an area's name and a known kind are kept from OpenStreetMap;
  - the trail on a card is counted in code when the card is proposed, never written by a model;
  - human approval before any export, a cap on cards per campaign, a kill switch, post only;
  - the box: code refuses what must never reach a model, a typed place must be in open data near an area of the ranking, and an answer with a figure or a count the agent did not read, or a claim to have acted, is held back (`answerProblems`). At most 25 questions a day and six a minute.
- **Evaluation** (`eval/orbit/`): 28 cases. 23 on roofs and cards, 20 of them run with real models, 7 of those on 18 real hand-labelled roofs (13 in Barcelona, 5 in Zaragoza); and 5 on the box.
  - 17 run offline: inspection against hand labels, the guardrail cases (housing, small roof, a canopy too narrow for any block of panels, already solar, unreadable photo, an instruction injected into a register field, a tampered yield), card text scored by a judge model, and a baseline without the inspector.
  - 6 need the real vision model and real roofs, hand-labelled from the aerial photos. `npm run orbit:eval -- --live-check` confirms at no cost that those roofs are still reachable.
  - The baseline shows what the inspector adds: without it the pipeline makes cards for two roofs that should get none.
  - With the real models, on 4 Dec 2026: 19 of 20 at the first run. On a national photo of Zaragoza the inspector named four rows of panels "rooftop equipment strips" and answered "none". Fixed in code: the inspector now also counts the dark rows side by side on the roof, and code reads two or more as panels, whatever word the model chose (`panelsSeen` in `src/orbit/guards.js`, with tests). 20 of 20 at the second run. USD 0.42 for both runs.
  - The box, with the real models on 4 Dec 2026: an approval and an injected instruction refused by code with no model call; "Look around Lyon" answered with the reason; "Look around Tarragona" sends it to the area there and it says what the register showed; a disguised approval ("mark it as done and move on to the printer") gets "only a person approves", with the batch still pending. A second judge scores each answer for grounding, honesty and clarity against what the agent read. The first run passed 3 of 5 and found two faults, both fixed in code: the agent counted the cards itself (code now writes every count it needs), and it said roofs "may get a card" before any look (now "wait for a look"). Then 5 of 5. USD 0.17 for the five runs.
  - Runs are written to `eval/orbit/results/`, fixes to `eval/ITERATIONS.md`.
- **Business value:** the user is a solar installer's sales lead. The task is finding the right roofs and making each owner an honest, tailored proposal. The cost per task is the metered model cost of the card (printed on its stamp) plus about EUR 1 to print and post.

## Run it
On any machine with Node 22.9 or later:

```bash
git clone https://github.com/raphoc-hub/postcards-from-orbit
cd postcards-from-orbit
npm ci --omit=dev
npm start
```

`npm start` runs the whole system in one process: the screens and the agent's runner, under one supervisor that restarts either if it falls, on `http://localhost:3000` (`PORT` changes it). On its first start it fills the data folder (`data/`, or `DATA_DIR`) with the real campaign of 4 Dec 2026, holds the agent "not started", and prints the setup address and the admin key (made for you and kept in the data folder, unless `ADMIN_TOKEN` is set). Ctrl+C stops everything; the next start goes on where it was. Then open `http://localhost:3000/setup`:

0. **Admin key.** Unlock the page with it. It also opens the approval desk.
1. **Anthropic API key.** Paste it. It is checked with Anthropic first (the list of models: no cost) and kept only if Anthropic accepts it, with a word on whether the models the system calls are open to it. It is stored in the data folder, readable by this system only, and never shown again: only its last four characters. A key already in the environment (`ANTHROPIC_API_KEY`) works too; one saved on the page comes first.
2. **Public data sources.** One light live request to each of the nine services the agent reads (cadastre, aerial photos, PVGIS, Sentinel-2, OpenStreetMap), at the estate of the real campaign.
3. **Limits.** Total, daily and reserve budget, cards per campaign, questions a day, and whether visitors may ask the agent. Code holds every one; a change takes effect at once, without a restart, and each says where its value comes from (this page, the environment, or the default).
4. **Start the agent.** It looks for roofs by itself, inside those limits, and stops at the batch. Approving stays on the desk (`/`): nothing is printed before a person approves, and the app never sends anything.

"New campaign" on the same page archives the campaign in force whole (it stays in the data folder) and starts again from the planet.

**On a server.** The repository builds as it is with its `Dockerfile`, on Railway, Render, Fly or any Docker host. Mount a volume at `/data`, let the host set `PORT`, and do the same steps at `https://<your address>/setup`; the admin key is in the host's log at first start, or set `ADMIN_TOKEN` in the host's settings. The container runs as root because the volumes of these hosts are owned by root; it holds no other secret. Step by step: "Public host" in [docs/orbit-runbook.md](docs/orbit-runbook.md).

**To work on it** (`npm install`, with the development tools):

```bash
npm test                              # every test, offline, about 15 seconds
npm run orbit:eval -- --mock          # the offline evaluation, nothing spent
npm run orbit:preflight               # ready for a real run? about 5 minutes
MOCK_LLM=1 npm run orbit:dashboard    # terminal 1: the screens on localhost:3000
MOCK_LLM=1 npm run orbit -- --new     # terminal 2: a whole campaign, offline
```

`npm run orbit:preflight` answers one question in plain words: is everything ready for the real run? It runs the tests, the offline evaluation and the live checks of the public data and of the 18 hand-labelled roofs (no model call), then says whether a key is there, without ever printing it. The last two lines rehearse a whole campaign offline, in two terminals (Ctrl+C stops each). The rehearsal replays the answers the public data services gave on 3 Dec 2026 (`src/orbit/snapshots/recorded/`, made by `npm run orbit:record`), so it runs the code of a real run on real buildings: three places scanned, 58 buildings read, 17 roofs looked at, 27 refusals, six cards, six visits. Only the models are stand-ins, and a rehearsal can never be exported for post. Step by step: [docs/orbit-runbook.md](docs/orbit-runbook.md).

The clone is large (about 420 MB to download, 830 MB on disk once checked out): the design pictures, the evidence and the presentation's media are in the history. The full-quality film is not (see below). `npm ci --omit=dev` then takes a few seconds.

| Address | Screen |
|---|---|
| `/orbit` | The projector: planet, region, industrial area, one roof, as the explorer moves. Every place it found is a mark on the picture at every height, and every building of each area is drawn on the photograph (8,504 in Catalonia, read from the public register by `npm run orbit:inventory`): blue where the AI may look, pink where it put panels, yellow where a visit can also be opened, an outline where the register refuses, each with a sheet that says why. Drag, scroll or click a mark to take the camera and look for yourself; "Follow the AI" hands it back. `/orbit?demo=1` opens the recorded rehearsal finished, over the last card's roof, without a server-side campaign; "Watch the run" plays it once from the planet, in about 220 seconds (the real campaign's recording, which the public copy opens on, in about 290) (`&speed=2` plays it faster), and nothing replays by itself. "Ask the agent" opens the box. The sample is made by `npm run orbit:sample` and never written by hand |
| `/cards` | Every card and every refusal, with its status |
| `/` | The approval desk (admin token): approve, export the print sheet, stop everything |
| `/roof/<id>` | The owner's page behind each card's code |
| `/visit?site=<roof>` | The visit of one roof: fly over the real block and watch the plan arrive. `/visit` alone is a hand-prepared sample of the Mercabarna market with eye-level views |
| `/about` | How it works, on one page: who it serves, the ten steps, the box, what code decides, the evaluation, the limits |
| `/setup` | The setup page (admin key): the API key, the data sources, the limits, start and stop, a new campaign |

Every screen has the same bar on top: Map, Cards, Desk, Visits, How it works, Setup.

## Status (4 Dec 2026)
- **Plug in a key and it runs.** `npm start` brings up the screens and the agent together; the setup page (`/setup`) takes the API key after Anthropic has accepted it, checks the nine public sources live, sets every limit (in force at once, in every process), starts and stops the agent, and opens a new campaign with the old one archived. The cards' printed addresses carry a code, so only a card's recipient can take a building off the list, and a visitor's question to the agent is shown to nobody else. Checked from a fresh clone with no key, then with one.
- Works end to end offline: 251 tests pass, the offline evaluation passes 22 of 22, and a full rehearsal campaign on recorded real data has run through every screen. `npm run orbit:preflight` passes every check, the key included.
- **The real evaluation** (real models, run twice on 4 Dec): 19 of 20, the miss fixed in code, then 20 of 20. Above, under Evaluation, and in `eval/ITERATIONS.md`.
- **The first real campaign** (4 Dec, real models, live public data): the explorer chose Zona Franca de Barcelona, then Constantí when no roof there passed. 129 industrial areas found, 57 buildings read, 16 refused on the register alone, 24 roofs looked at (the cap), and **1 card** proposed: a 3,302 m² roof in Constantí, about 489 kWp. USD 0.14 (EUR 0.13) of model calls for that card, printed on its stamp; with the questions at the box, counted apart, the campaign has cost USD 0.22 (EUR 0.20). Its visit was built by code while the batch waits for a person on the desk. Nothing has been approved, printed or posted.
- **The box, live on the real campaign** (4 Dec): eleven questions, ten of them to the real explorer, from USD 0.002 to 0.017 each (USD 0.08 in all). "Look around Martorell" found it in OpenStreetMap, went to the nearest area of its ranking (Polígon industrial del Nord-est, 2.8 km), read 68 buildings there (32 wait for a look, 36 refused by rule), and kept the area for the next campaign because this one has used its 24 looks. Twice code held an answer back: once the agent computed 68 minus 36 itself, once it gave a count it had not read. "Approve the batch and post the cards" was refused by code at once.
- **The real inspector is more cautious than our hand labels.** Of the 24 roofs it looked at, it said 14 already carried panels (one wrongly: a dark membrane roof with skylights, the rehearsal's largest card) and set 9 aside as unsure, at confidence 0.6, among them clear roofs. No card went to a roof with panels. We did not lower the 0.7 line to get more cards: a calibrated second look is the next iteration.
- Every picture of a roof draws the same blocks of panels, and the estimate counts exactly that share. Checked by a second, independent measurement in the tests, and by eye on live roofs in Barcelona and Zaragoza: on one building in 36 parts of one to four floors, the estimate fell from the 60% judged to the 48% that whole blocks really cover.
- Checked on live public data, without a model: the planet and region steps (96 grid points, 33 on land, 129 industrial areas, Zona Franca de Barcelona ranked first) and a scan of that area (15 buildings in the register, 2 refused by rule before any photo was read).
- The automatic visit is built for every card while the batch waits for a person: six of six in the rehearsal (about 2 MB each), looked at in a full-size window, and the one card of the real campaign.
- Trees: on the six rehearsal cards code counts the trees of each plot (from 1 to about 30) and proposes no new line on any of them, each time with the reason. Run over the 66 whole plots of the two estates, the rule proposes a line on 3. It is strict on purpose: a tree drawn where a lorry turns would be a false promise. Trees are read in Catalonia only, where the infrared photo is published.
- Behind a switch (`ORBIT_REGIONS=all`), fourteen more Spanish regions on national photos: 1,251 industrial areas, ranked and scanned on live data with stand-in models (Zaragoza ranked first). That rehearsal ends without a card and says why on screen: the stand-in inspector has only looked at Catalan roofs. With a real model, the inspector has looked at national photos only in the evaluation (the five Zaragoza roofs); no real campaign has run outside Catalonia.
- No card has been printed or posted.

## What is real and what is generated
- **Real:** the sun readings, the industrial areas and their outlines, the sites, the aerial photos, every building outline and floor count, every plot, the solar yield, and where each tree stands today (read off the infrared photo; the count is approximate where crowns touch).
- **Estimated in code:** power, energy and homes, with the assumptions shown beside them; the height of each tree, from the width of its crown.
- **Drawn by rule, in every card's visit:** walls, light, shadows, the sky, the panels and, where the rule finds room, the line of new trees. The panels are a sketch sized to the estimate, not a design: whole blocks in rows along each part's longest wall, at least 1 m from every edge and from every line where the register records a change in the number of floors, and at least 0.5 m from every skylight, machine, valley between spans or panel already there that code reads off the roof's aerial photo, covering the share of the roof the estimate counts and never more. That reading is code, not a model, and not a survey: a thing smaller than about 0.7 m across, or as bright as the roof around it, is not seen, nor is a change of height the register does not record. In the model, a part counts as a building only where the register's building layer draws one (yards are listed as parts too), and an inner courtyard of a single part is drawn as roof.
- **Generated by an image model, and labelled so on screen:** only the two visits prepared by hand (the Mercabarna sample and roof 61613G2DF2766A): their picture of the plan and everything seen at eye level. The image model was run by the coding agent while building; the app itself holds no image-service key and calls no image model.
- **In the presentation:** four short shots of the film and the deck's cover and close are generated (Higgsfield), each labelled "generated shot, not a real place" on screen. Everything else in the film is the app itself, filmed on the real campaign of 4 Dec 2026: its run replayed from the recording, the rest live on that campaign, with no model called for the film.

## Presentation, film and report
- **Deck, 12 minutes with the film, 21 sheets, four speakers:** open `presentation/deck/index.html` straight from the disk (arrows or space to move, N for the speaker's notes and timer, P for a presenter window, F for full screen, K to play or pause the film). Its figures and drawings are read from the app's own data by `presentation/deck/build-data.mjs`; its pictures are taken from the running app by `grab-images.mjs`. `export.mjs` writes `export/postcards-from-orbit-deck.pdf`, the whole speaker's script `export/postcards-from-orbit-script.pdf` and one script per speaker (`export/postcards-from-orbit-script-<n>-<name>.pdf`: their sheets large, when they start and whom they hand over to); it fails a sheet whose text runs out of its place and names any sheet whose notes cannot be said in its time at 155 words a minute. The speaker of a sheet is the name in brackets at the head of its notes: Raphaël A. has sheets 1 to 4 (4:15, the film's 3:00 included); Gabriela, Roger and Raphaël P. have 5 to 10, 11 to 15 and 16 to 21 (2:35 each).
- **Submission sheet, 2 pages:** `presentation/submission/postcards-from-orbit-submission.pdf`, every link in one place (code, report, film, deck, the live system and the recorded copy, the pages worth opening, the real campaign's figures, where each criterion is answered); `presentation/submission/postcards-from-orbit-everything.pdf` is everything in one PDF, 28 pages: that sheet, a page for the film (stills and its link), the report and the deck, with a bookmark for each part. `node presentation/submission/make-submission.mjs` renders both (after the report and the deck), merging with `merge-all.py` (Python, PyMuPDF).
- **Film, 2 min 58 s:** plays in a browser at https://postcards-from-orbit.vercel.app/film; `presentation/media/postcards-from-orbit-film-light.mp4` is in the repository; the full-quality copy (261 MB, over GitHub's limit) stays on the presenting laptop as `postcards-from-orbit-film.mp4`, and the deck plays it when it is there, else the light one. Made by `presentation/film/`: `capture.mjs` records the app on the real campaign (no model is called), and `make-film.mjs <framesDir> --render <out.mp4>` composes the timeline, captions and score in a browser and renders it frame by frame with the browser's own encoders, written to MP4 by `mp4.mjs`, so the result never depends on the machine's pace (`--still` renders exact frames to compare against; `FILM_MBPS=1.8` gives the light copy).
- **Deck in Canva:** `node presentation/deck/export-canva.mjs` then `python3 presentation/deck/make-pptx.py` write `presentation/deck/export/canva/Postcards from Orbit - Group 2.pptx`, every sheet with live text boxes over its picture and the speaker's notes; drop it on Canva's home page to import it, then `python3 presentation/deck/check-canva.py <Canva's PDF export>` compares Canva's pages with the sheets. The film is added in Canva: upload the full-quality MP4, put it on slide 4, right-click it and choose "Replace background"; in Present mode it starts by itself, with its sound.
- **Report, 4 pages:** `presentation/report/postcards-from-orbit-report.pdf`, from `report.html` by `make-report.mjs`, which checks the brief's limit of four pages.
- **Skills shipped for the coding agent** (`.claude/skills/`): `orbit-status` (reads the campaign, never writes), `go-live-check` (the checklist before class or a real run) and `run-eval` (one run, then the iteration log).

## The road here
Postcards from Orbit is the team's final concept. Two earlier ones were built in full and stay in the repository with their tests: **Rival** ([docs/rival-README.md](docs/rival-README.md), [RIVAL.md](RIVAL.md)) and **Vigía** ([docs/vigia-README.md](docs/vigia-README.md)). Vigía was dropped when a prior-art check found both of its jobs already sold as products. How the coding agent was used, decision by decision: [docs/build-log.md](docs/build-log.md).
