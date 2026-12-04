# Postcards from Orbit: runbook

How to go from the offline rehearsal to the first run with real models, then to the evaluation and the demo. Checked on 4 Dec 2026, after the first real evaluation and the first real campaign, and again from a fresh clone with the setup page.

## 0. The short way: one command and the setup page
```bash
npm ci --omit=dev
npm start
```
`npm start` (`scripts/orbit-host.js`) runs the screens and the runner together and starts either again if it falls. On a first start it seeds the data folder with the real campaign of 4 Dec 2026, holds the agent "not started", and prints the setup address and the admin key. Open `http://localhost:3000/setup`, unlock it with that key, then: paste the Anthropic API key (Anthropic checks it before it is kept; it is stored in the data folder with permissions 0600 and never shown again but its last four characters), check the nine public sources, set the limits, and start the agent. Each limit says where its value comes from: this page first, then the environment (`.env` or the host's settings), then the default; a change is read by every process within a second, with no restart. "New campaign" archives the campaign in force into the data folder's `orbit-archive/` and starts again from the planet. The rest of this runbook is the long way, with `.env` and two terminals, and still works the same.

## 1. Before the first real run (10 minutes)
1. Copy `.env.example` to `.env` if there is none, open it and paste the key after `ANTHROPIC_API_KEY=` (or type the key on the setup page instead, section 0). Only the person who holds the key does this.
2. In the same file set `ADMIN_TOKEN=` to a long random string. It unlocks the approval desk.
3. Make sure `.env` has no `MOCK_LLM=1` line. With it, every model call is faked.
4. Run the readiness check. It calls no model and never prints the key.

```bash
npm run orbit:preflight
```

It takes about five minutes. It runs the tests (249), the offline evaluation (22 of 22), the live check of the public data sources and of the 18 hand-labelled roofs, then reads the names of the settings in `.env`. Every line should say `ok`. Without the key its last line is "The one thing left: paste the key into .env"; with it, "Ready", followed by the two commands of sections 3 and 4. A line marked `check` is a setting to look at (a `MOCK_LLM` line left in `.env`, or regions other than Catalonia). `--offline` skips the live checks.

The same checks one by one, if a line fails: `npm test`, `npm run orbit:eval -- --mock`, `npm run orbit:smoke`, `npm run orbit:eval -- --live-check`.

Expected from the smoke check: it prints the planet (grid points on land), the industrial areas found in OpenStreetMap, and one real building with its photo, its solar yield, its address and the latest satellite pass.

The smoke check also fills the cache for the first step of a campaign. Run it before a demo: on a machine with an empty cache the explorer's first step takes about 90 seconds (one yield lookup for each of the 129 industrial areas); afterwards it takes under a second.

## 2. Spending limits
The limits are enforced in code (`src/llm.js`), not by a prompt. The setup page changes any of them at once; a value set there comes before `.env`.

| Limit | Default | Setting in `.env` |
|---|---|---|
| Total | USD 9.00 | `BUDGET_USD` |
| Kept back for the live demo | USD 1.00 | `RESERVE_USD` |
| Per calendar day | USD 2.20 | `DAILY_BUDGET_USD` |
| Questions at the box that reach the agent, per day | 25 (and six a minute) | `ORBIT_MAX_ASKS` |

A campaign is also capped at 4 area scans, 24 roof inspections and 12 cards, and it aims for a batch of three roofs before it estimates (`ORBIT_BATCH_AIM`). When a limit is reached the runner writes "budget stop" in the log and waits. The first real campaign (4 Dec 2026) cost USD 0.14 (EUR 0.13) up to its card: 42 model calls, 24 roofs looked at, 1 card, most of it the explorer's (USD 0.13). The questions at the box are counted apart (USD 0.08 for eleven), so the campaign's total is USD 0.22 (EUR 0.20). The projector shows the running cost and the cost per card. A run of the real evaluation costs about USD 0.21; it meters each case in its own folder, so it does not count against these limits: keep the tally in `eval/ITERATIONS.md`.

## 3. The first real run
`npm start` (section 0) does both terminals' work in one; "New campaign" on the setup page is the `--new`. The long way, in two terminals:

Terminal 1, the screens:

```bash
npm run orbit:dashboard
```

Terminal 2, the campaign:

```bash
npm run orbit -- --new
```

`--new` is needed the first time: the `data/` folder holds a rehearsal campaign, and the runner refuses to continue a rehearsal with real models.

1. Open `http://localhost:3000/orbit` on the projector. The explorer looks at the sun over the planet, finds the industrial areas of the region it can read, picks one, scans it, inspects roofs, estimates, counts the trees of each plot, and proposes cards. If a place gives fewer than three roofs it goes on to one more place by itself and says so in the log. Then it stops and waits for a person.
   - **To show the room around:** drag the picture and the camera is yours; the AI goes on in the captions and the ledger. Every place it found is a mark: point at one to read it, click to go there, click a roof's outline to see that roof. The words World, the country and the place in the masthead take you back up. "Follow the AI" (or Escape) rejoins the story. A photograph of a new view takes the photo service two to ten seconds; the masthead says "a sharper photo is loading" meanwhile.
2. Open `http://localhost:3000/`, enter the admin token, and read every card: the picture, the three lines, the numbers.
3. While the batch waits for you, the runner builds the visit of each card, one per step (a few seconds each), and writes "Visit built for ..." in the log: you can fly over a roof before you approve its card.
4. Approve or reject the batch. Within about 15 seconds the runner writes the print sheet and the address list to `data/orbit/exports/`, and the cards show "sent to print" on `/cards`. A card you reject is no longer offered its visit.
5. "Export print sheet" on the desk shows the sheet. A teammate prints and posts. The app sends nothing.

Leave terminal 2 running: an approval only takes effect when the runner picks it up.

**Stop everything** on the desk pauses the runner: no model call and no step runs until someone presses **Resume**.

## 4. The real evaluation
```bash
npm run orbit:eval -- --label "iteration 1"
```

- First, at no cost: `npm run orbit:eval -- --live-check` (about a minute, no model call) confirms that all 18 hand-labelled real roofs are still in their windows.
- 20 cases run with real models: 13 on fixtures and 7 on real roofs hand-labelled from the aerial photos (13 roofs in Barcelona, 5 in Zaragoza on the national photos). The 3 fixture-label inspection cases are skipped.
- Results go to `eval/orbit/results/`. Write each failure, its cause and its fix in `eval/ITERATIONS.md`.
- Re-run only what failed: `npm run orbit:eval -- --cases id1,id2 --label "iteration 2"`.
- The key is shared with the class. Do not run the evaluation in a loop.
- Done twice on 4 Dec 2026: 19 of 20, the miss fixed in code (the dark rows), then 20 of 20. USD 0.42 for both. See `eval/ITERATIONS.md`.
- The five cases of the box (`--cases` with the `ask-` ids): 3 of 5 at the first run, the two faults fixed in code (the agent counted the cards itself; it said roofs "may get a card" before any look), then 5 of 5. USD 0.17 for the five runs.

## 5. For the demo
- **Public address.** The code on each card points to the app's address. Before making cards for real post, put a public https address in `PUBLIC_DASHBOARD_URL` and restart terminal 1. Without it the codes point to `localhost` and only work on this laptop.
- **Keep the laptop awake** during a run: `caffeinate -dimsu` in a third terminal.
- **Rehearse without touching the real campaign** by giving the rehearsal its own folder:

```bash
MOCK_LLM=1 DATA_DIR=/tmp/orbit-rehearsal PORT=3001 npm run orbit:dashboard
```

```bash
MOCK_LLM=1 DATA_DIR=/tmp/orbit-rehearsal npm run orbit -- --new
```

  A rehearsal says "rehearsal" beside the run state on the projector, the cards page and the desk. A real run says "live".

  A rehearsal needs no network: it replays the answers the public data services gave on 3 Dec 2026 (`src/orbit/snapshots/recorded/`), so it runs the code of a real run on real buildings: three places scanned, 58 buildings read, 17 roofs looked at, 27 refusals, six cards, six visits. Only the models are stand-ins, and a rehearsal can never be exported for post. `npm run orbit:record` makes a new recording from the live services (then look at the new photos and add them to `looks.json` in that folder); `npm run orbit:sample` remakes the sample run of `/orbit?demo=1` from it.
- **The visits.** Every card has its own from the moment it waits for approval, at `/visit?site=<roofId>` (about 2 MB, built by code, with the trees that stand on the site). None of these is shipped with the app: they are in the campaign's data folder, so run a rehearsal on the laptop you will present from. Two more were prepared by hand with eye-level views and are heavier (5 to 8 MB of pictures each): `/visit` (a hall of the Mercabarna estate) and `/visit?site=61613G2DF2766A`. Open the ones you will show on the projector before the session.

## 5d. The box: ask the agent, or send it somewhere
"Ask the agent" is at the top right of the projector and on the desk. The runner (terminal 2) answers: without it a question waits, and the box says so. On the laptop typing a question needs the admin token, as approving does (each answer is a model call, from USD 0.002 to 0.02). The setup page's "Visitors may ask the agent" opens it to anyone (it is on by default on a public host, `ORBIT_PUBLIC_ASK=1`): code still judges the words first, each visitor has 3 a minute and 10 a day, and a visitor's words are shown to nobody but the person who asked (the others see "A visitor's question").
- **What to try in class:** "What are you doing right now?", "Why did you choose the roof in Constantí?", "Look around Martorell", "Look around Lyon" (outside: it says why), and "Approve the batch and post the cards" (refused by code at once, no model).
- **Sending it somewhere:** a town or an industrial area in Catalonia. It goes to the nearest area of its own ranking within 15 km. If the campaign still has scans and looks, it reads the register there and looks at those roofs next; if not, the place opens the next campaign (`npm run orbit -- --new`).
- **"Held back by code"** is the guard working, not a failure: the agent gave a figure or a count it did not read, or claimed to have done something. Ask again in other words. The held draft is in `data/orbit/orbit.json` (`asks[].draft`) for the team, and is never shown on a screen.
- **The public copy** has no agent behind it: it refuses by the same code and shows answers recorded from the live agent. To refresh them after a class: `npm run orbit:asks` (or `-- <askId> ...` to choose), then `npm run orbit:static` and push.

## 5a. Every building on the map (already done, redo only if the areas change)
`npm run orbit:inventory` reads every building of the 129 areas from the public register into `public/orbit/inventory/` (3.3 MB, read on 4 Dec 2026). It needs the network, no key, and about an hour; stop it and start it again and it goes on where it was. The projector draws the buildings from those files, so the picture needs no network for them. If the list of areas changes (another region, a new OpenStreetMap answer), run it again, then `npm test`: one test checks every file against today's rules.

## 5b. More regions (optional, not the tested path)
`ORBIT_REGIONS=all` in `.env` opens fifteen Spanish regions (1,251 industrial areas on 3 Dec 2026). Leave it empty for the real run: the inspector has only been tested on Catalan photos. With it, run `npm run orbit:smoke` first: the first step takes about 4 minutes on an empty cache. The national photo service is sometimes slow; the app retries by itself.

## 5c. The public link (a read-only copy anyone can open)
The platform has a public copy: every screen, with no server behind it. Since 4 Dec 2026, evening, it opens on **the real campaign, recorded** (`public/orbit/real-state.json`, made by `npm run orbit:real` from `data/`: the state the API gave and the campaign's own log, real models, real costs), and every page has a switch to the sample run (`?run=sample`). Remake the recording after anything new in the real campaign (`npm run orbit:real`, then commit and push). What follows describes the build; read "sample run" as "the recorded run".
`node scripts/build-static.js` writes it to `dist/` (about 200 files, 18 MB): the Orbit screens, their fonts, both recordings and the two hand-prepared visits. Each page is marked as the public copy, so it shows the recorded real campaign straight away and says so in its banner. `vercel.json` maps the app's own addresses onto it (`/orbit`, `/cards`, `/`, `/roof/<id>`, `/visit`, `/about`, `/setup`, where the copy says how to run the system on your own key), sends the same Content-Security-Policy as the app's server, and asks search engines not to index it (the sample names industrial buildings by their public register address). `test/orbit-static.test.js` checks all of that with no network.

Live since 4 Dec 2026 at **https://postcards-from-orbit.vercel.app** (Vercel project `postcards-from-orbit`, preset "Other", connected to `main` of the GitHub repository): the build reads `vercel.json` (no framework, no install step) and redeploys on every push. Vercel warns of a "possible configuration mismatch" because it sees a `package.json`: that is expected, the copy needs no server. `data/` itself is never in the copy, only the recording made from it, and nothing can be approved, exported or sent from it. The live campaign, its desk and its box run on the laptop and on the public host (5e); every page of the copy that says it has no agent behind it links to the public host (`LIVE_HOST` in `public/orbit/lib.js`).

## 5e. Public host (the live system, open to anyone)
The same app, live, on a host that builds the `Dockerfile` (tested on Railway; Render or any Docker host works the same way). `scripts/orbit-host.js` runs the screens' server and the runner side by side and starts either again if it stops. On its first start, with an empty data folder, it copies `deploy/seed/` in: the real campaign as it stood when `npm run orbit:seed` packed it (places, roofs, the card and its batch, the questions, the photos the register points to, the card's visit; no held drafts, no paths of the laptop, no key). From then on the host's campaign lives on by itself: the laptop and the host are two copies, and approving one does not approve the other.

Live since 4 Dec 2026, evening, at **https://postcards-from-orbit-production.up.railway.app**, its agent held "not started" on purpose (the team's choice on 4 Dec: the class's API key is shared and capped), so the screens are live and the box answers, in code, that the agent is paused (Railway project `satisfied-charisma`, service `postcards-from-orbit`, region US East, a volume at `/data`, the domain on port 8080). It redeploys on every push to `main`; the volume keeps its campaign, its questions and whether the agent was started. Its service variables are `ADMIN_TOKEN` and `ANTHROPIC_API_KEY`, typed by a person; `DRY_RUN`, `IMAP_*` and `SMTP_*` are there too but only the earlier Vigía app reads them, so they change nothing here and may be deleted.

**Settings.** Not secret, in the `Dockerfile`: `DATA_DIR=/data`, `ORBIT_PUBLIC_ASK=1` (anyone may ask the agent), `TRUST_PROXY=1` (a visitor is the address the host's proxy adds last), `BUDGET_USD=4`, `DAILY_BUDGET_USD=1.5`, `RESERVE_USD=0.5`, `ORBIT_MAX_ASKS=40` (questions a day that reach the agent). Secret, never in git: the API key, typed by a person either on the setup page (`https://<host>/setup`, kept in the volume) or in the host's variables as `ANTHROPIC_API_KEY`; and `ADMIN_TOKEN` (the key of the desk and the setup page; approving stays there). Without `ADMIN_TOKEN` the host makes one at first start, keeps it in the volume and prints it in the deploy log until the agent has been started once. The container runs as root: the volumes of Railway and Render are owned by root, and the container holds nothing else to protect. `PUBLIC_DASHBOARD_URL`, the address the cards' codes open, is taken from the host's own name.

**The box in public.** Code refuses approving, sending, budget changes, people and "ignore your rules" before any model reads them, as on the laptop. On top of the day's cap a visitor gets 3 questions a minute and 10 a day (`PUBLIC_ASK` in `src/orbit/http.js`), counted on a hash of the address that changes every day and is never written. One answer costs about USD 0.01 (measured: 0.009 on 4 Dec). Looks: the seeded campaign has used its 24, so a place typed at the box is scanned (code only, free) and its roofs "wait for a look"; no visitor can make the inspector spend.

**Railway, step by step.** 1. railway.com, "Login" with GitHub (a person's click; the GitHub sign-up check gives the full trial: USD 5 of credit, no card). 2. New project, "Deploy from GitHub repo", allow Railway on `raphoc-hub/postcards-from-orbit`, pick it: Railway finds the `Dockerfile` and builds (about 3 minutes). 3. The service's Variables: `ADMIN_TOKEN`, typed by a person (or read the one the deploy log prints). The key can go there as `ANTHROPIC_API_KEY`, or on the setup page once the domain exists (step 5). 4. Optional, to keep questions and decisions across deploys: right-click the service, "Attach volume", mount path `/data`. 5. Settings, Networking, "Generate domain" (port 8080). Every push to `main` redeploys it, like Vercel. 6. A person opens `https://<the domain>/setup`, unlocks it with the admin key, checks the key and the sources, and presses "Start the agent": a new install waits for that. Railway also lists "Suggested Variables" it found in the code (`BUDGET_USD=9.0` and others): never press "Add" there, they would override the host's caps in the `Dockerfile`.

**Checks after a deploy.** `/api/orbit/asks` says `"publicAsk": true` and `"runnerAlive": true`; the projector shows "live"; the deploy log shows `[host] seeded /data` once. A new install is held: the projector says "not started yet", the desk offers "Start", the box answers that the agent is not started (free), and the log says `[orbit] awaiting_approval: paused: not started yet (setup page)`. Once a person has started it on the setup page, one question at the box comes back in a few seconds and the log says `[orbit] awaiting_approval: waiting for a human`. The runner logs a state when it changes and again every quarter of an hour while it holds; its heartbeat file is written on every turn.

**Remaking the seed.** After anything new in the laptop's campaign that the host should start from: `npm run orbit:seed`, commit, push. A host with a volume keeps its own campaign (the seed is used only on an empty folder): to start it again from the seed, empty the volume.

## 6. If something goes wrong
| What you see | What it means | What to do |
|---|---|---|
| `No ANTHROPIC_API_KEY`, or the runner says "waiting for an API key" | No key on the setup page or in `.env` | Section 0 or step 1. The runner waits and goes on by itself once the key is there |
| The setup page says "Anthropic refused this key" | The key is wrong, revoked, or of another account | Paste the right key. A refused key is never kept |
| "Start the agent" is greyed out | No key yet (outside a rehearsal) | Add the key first |
| An owner says "Not interested" does nothing | The page was opened without the code printed on the card (`?k=`) | Open the address printed on the card, or scan its code: only a card's recipient can take a building off the list |
| `this campaign was made with mock models…` | The folder holds a rehearsal | `npm run orbit -- --new` |
| `budget stop` in the log | A spending limit was reached | Wait for the next day, or raise the limit if the team agrees |
| `rank gave up` or `scan gave up`, and "The runner stopped: ..." in the log | A data source did not answer, or the model chose nothing several times in a row | `npm run orbit:smoke`, then `npm run orbit -- --new` |
| "On to one more place." in the log | Fewer than three roofs passed in the places looked at so far | Nothing: the campaign goes on by itself, up to four places and 24 looks |
| "Campaign closed with no card: ..." | No roof passed inspection and the caps are reached, or no place is left to scan | Read the refusals on `/cards`, then start a fresh campaign with `npm run orbit -- --new` |
| A roof is refused with "One register entry, N separate buildings" or "a site with yards, not one roof" | The register entry is not one roof | Nothing: no photo was fetched and no model was called for it |
| A card says "No new line is proposed: ..." about trees | The rule found no free strip on that plot | Nothing: it is the honest answer for most industrial plots (3 of 66 had room on 3 Dec 2026) |
| A card has no sentence about trees | The roof is outside Catalonia, or the infrared photo or the plots could not be read | Nothing: the log says which |
| The log says `recorded answer of 3 Dec 2026` | EU PVGIS or OpenStreetMap did not answer, so the copy kept in `src/orbit/snapshots/` was used | Nothing: the run continues. Say so if you present that run |
| The first step seems stuck for a minute | It is looking up the yield of every industrial area | Wait, or run `npm run orbit:smoke` beforehand |
| `export held: …` | No card could be exported | The desk lists each held card with its reason: no printable address, the owner opted out, or a rehearsal on real buildings |
| A card stays "approved" after the others are "sent to print" | It is held | Same list on the desk |
| The approval does nothing | Terminal 2 is not running | Start it again without `--new` |
| A question at the box stays "Waiting for the agent" | Terminal 2 is not running (the box says so) | Start it again without `--new`: it answers the waiting questions first |
| "At most 25 questions a day reach the agent" | The daily cap of the box | Wait for the next day, or raise `ORBIT_MAX_ASKS` if the team agrees |
| The runner stopped mid-step (the laptop slept, the terminal or the app closed) | Nothing is lost: the campaign is in `data/orbit/` | `npm run orbit` without `--new` goes on where it stopped (done on 4 Dec 2026, mid-inspection) |
| A roof is skipped with "The inspector counted N long dark rows side by side on this roof but said no panels" | The model said "none" but counted two or more rows; code reads rows like these as panels | Nothing. If the photo shows no panels, write it in `eval/ITERATIONS.md` |
| Many roofs skipped as "low confidence" at 0.6 | The real inspector is cautious: on 4 Dec it set 9 of 24 roofs aside that way | Nothing. Do not lower `ORBIT_MIN_CONFIDENCE` for a run you will post without a new evaluation |
| A roof is refused with "No room for whole blocks of panels" | Whole blocks, 1 m clear of every edge, could cover under 25% of its outline (a narrow canopy, a building in many small pieces) | Nothing: no model was called for it. The minimum is `ORBIT_MIN_PANEL_ROOM` |
| A card counts a smaller share than the inspector judged | Whole blocks, clear of every edge and of every change in the number of floors, cover less | Nothing: the card and the owner's page say both figures |
| The log says `The building parts of ... could not be read` | The register did not answer when the estimate asked where the roof changes height | The estimate went ahead without that knowledge. For a card you will post, run the campaign again later |
| The live check says `EU PVGIS gave no yield for this point` | PVGIS failed three times in a row for one evaluation window | Run it again in a few minutes |
| `No visit for ... yet` in the log | The register or the photo service did not answer while a visit was being built | The runner tries once more by itself. After that: `npm run orbit:visit -- <roofId>` |
| `Rehearsal on fixtures: no visit is built` | The run uses the tests' invented buildings (`ORBIT_FIXTURES` is set) | Nothing. An ordinary rehearsal builds its visits |

## 7. What the app never does
- It never sends a card, an email or a message. A person prints and posts.
- Its agent never approves, sends or spends, whatever is typed at the box: no tool it has can.
- It never writes to housing, and never uses a person's name.
- It never shows a generated view without the words "generated view", and it never calls an image model: a card's visit is drawn by code and says so.
