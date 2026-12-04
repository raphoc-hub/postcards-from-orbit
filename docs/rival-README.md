# RIVAL: the AI that builds your next competitor, before a real one does

> **Kept as provenance.** Rival was the team's third concept and was built in full. The final project is Postcards from Orbit: see the [README](../README.md). Rival still runs (`npm run rival`, `npm run dashboard`, `npm run eval`) and its tests still pass.

Every company now hears "AI can copy your product in a day". Nobody has **shown** a company its AI rival working, with real customers choosing it. Rival does, as a stress test the company runs on itself:

1. **Scout** proposes targets: simple paid web products with many public complaints, in sectors where an experiment can't hurt anyone.
2. **Recon** reads the target's offer and its public reviews and builds a pain map: what customers hate, with counts and sources.
3. **Strategist** designs the rival: an original name, a wedge grounded in the pain map, a concrete price and 3 features, each fixing a complaint.
4. **Builder** writes, tests and ships a **working web product** in a sandbox. The code enforces originality (no copied text, no brand use), honesty (AI disclosure on every page), privacy (consent-only sign-ups) and safety (no third-party scripts).
5. **Launch, then real demand.** After human approval, real people visit, sign up or pre-order. Every number is counted, not estimated.
6. **Report:** the attacked company gets what was built, how fast, how cheaply, how many real people chose it, which weaknesses it exploited and what to fix first.

On demo day the room blind-tests the original and the rival on their phones, and the vote shows live on the projector before the reveal.

> ESADE · AI Applications and Insights for Entrepreneurs (Prof. Jiho Yang) · Group 2 · December 2026. Full spec: [RIVAL.md](../RIVAL.md).

## Why it's new
Competitor tools today **simulate**: BCG's AI war-gaming (2026) has agents role-play rivals, MiroFish models rivals as agents ("an estimate"), and moat-analysis prompts write memos. AI clones exist only as one-off stunts (a Monday.com clone in an hour). A CTO's agent-run startup shipped a product in 4 days and got **zero** outside users (Aug 2026). Real demand is the unshown part. Rival's line: **not a simulation, a real rival, real customers, measured.**

## How it maps to the brief
- **Model calls:** Claude Sonnet 5.5 (scout, strategist, builder, reporter) and Haiku 5.5 (recon, marketer), with structured outputs, metered spend and a hard budget stop.
- **Tools:** web search and fetch (server tools), sandboxed file tools plus `run_checks` for the builder, and an **MCP register** (`src/mcp/rival-server.js`) that holds the campaign and that agents act through.
- **Guardrails:**
  - originality, brand, disclosure, privacy and tracker checks in code (`src/rival/guards.js`)
  - untrusted web content wrapped, with injection rules
  - refused sectors
  - human approval for the launch, the market test, payments and the email to the target
  - a kill switch, and a server-side disclosure banner that can't be removed
- **Evaluation:** 13 agent cases (`eval/rival/`) checked in code and graded by a Sonnet judge, including injected instructions in reviews and pain maps, honest small numbers and no fake social proof. Plus 24 unit and integration tests (`npm test`).
- **Business value:** a real competitive war-game for the API cost (metered live) plus at most EUR 50 of market test, instead of a consulting exercise on slides.

## Run it
```bash
npm install
cp .env.example .env              # ANTHROPIC_API_KEY, ADMIN_TOKEN, PUBLIC_DASHBOARD_URL (tunnel)
npm test                          # 24 tests
npm run eval -- --mock            # offline harness check; `npm run eval` for real models + judge
npm run dashboard                 # console /, war room /screen, class vote /vote, the rival /r/<slug>/
npm run rival                     # the campaign: scout → (you pick) → recon → strategy → build → (you approve) → live → report
```
Operating guide and demo script: [runbook.md](runbook.md). How we used the coding agent: [build-log.md](build-log.md).

## The road here
Rival is the team's third concept this week. **Vigía**, an AI security officer, was fully built first and is kept in the repo (`src/patchgap.js`, `src/fraud.js`, `npm run vigia:*`, [vigia-README.md](vigia-README.md)). It was dropped because a prior-art check found both of its jobs already sold as products. The research trail is in `research/` and `docs/build-log.md`.
