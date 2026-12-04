# How the topic was chosen: the agentic search (29 Nov 2026)

This file documents the multi-agent process used to pick the group project's topic. It is source material for the report's **"Use of the agent: plan, prompting, troubleshooting, skills, MCP"** criterion, whichever topic is finally built.

## The numbers
- **31 sub-agents** launched from one Claude Code session (Claude Opus 5.5), most of them in parallel. An attempted cross-model judge on Codex (GPT-6 Astra) was blocked by the session's permission policy because it would have sent the brief to an external service. The block was respected, and a second Claude judge with a different persona replaced it.
- **About 55 ideas** were generated and screened over about 8 hours. Each one was checked against prior art with live web search; outputs are in `research/`.
- **Every surviving finalist faced an adversarial kill-test**, and the last five were ranked by **two blind judges** who could not see each other's verdicts or the team's notes.

## The pipeline, stage by stage

| Stage | Agents | Method | Output |
|---|---|---|---|
| 1. Market-gap scan | 8 (one lens each: production failures, security, money map, practitioners, EU/Spain regulation, research frontier, agent economy, SME adoption) | Each lens wrote a sourced report with a dated claim and a URL for every fact | `01`–`08`, `00-synthesis.md` |
| 2. Gap stress test | 3 adversarial verifiers | "Try to kill it": hunt for competitors, re-verify numbers at the primary source, test the public APIs with curl | `09`–`11` (2 of 3 gaps weakened, 1 narrowed) |
| 3. Capability-first scan | 4 (model abilities, new rails, research with no product yet, frontier experiments) | Look for what became *possible* in the last few months, not for unmet demand | `innovation/A`–`D` |
| 4. Evaluation backbone | 1 | 30 real, documented AI-agent disasters turned into test scenarios, each with a code-checkable pass/fail check, validated against unsafe and safe example runs | `disaster-replay.{md,json}` and `disaster-replay-tools/validate.js` (30 of 30 behave as expected) |
| 5. Finalist kill-tests | 1 per finalist | Novelty, economics, ethics and law, and 4-day feasibility | `innovation/G`, `world/kill-living-title.md` |
| 6. Invention round | 3 inventors with different creative methods (inversion, new primitives, second-order effects of AI) | The requirements were updated mid-run as the client sharpened the brief | `world/inventor-*.md` |
| 7. Blind judging | 2 judges (investor lens, professor lens) | A neutral brief, randomised order, anonymised ids, and at least 3 prior-art searches per top-3 candidate | `world/judging/judge-{A,B}.json` |

## What went wrong, and how it was fixed (the troubleshooting log)
- **A shared search budget.** The 8 parallel lens agents exhausted a shared 200-search WebSearch budget mid-run. Fix: every "no product does this" claim was marked UNVERIFIED, and dedicated verifier agents were run in a later turn.
- **Verifiers that overturned their own lenses.** The CRA desk "gap" turned out to have 8+ existing products, and the freight counter-agent had 5 US competitors. Lesson: a single lens's "unresolved" claim is a hypothesis until an adversary has searched for competitors.
- **The wrong search strategy.** The client rejected market-gap ideas with "it already exists, not my point, innovation". We switched from demand-first to capability-first search.
- **Moving requirements.** New requirements (financially solid, biggest demand, complex orchestration, "bigger", "tech") arrived while agents were running. They were appended to a shared brief (`world/_brief.md`, Updates 1–4) and pushed to the running agents by message, so no run had to be restarted.
- **Citations that didn't hold up.** Some numbers did not survive re-checking. A "94% of agents cheat after a teammate's cheat is accepted" figure and its arXiv id could not be confirmed and were dropped. "Users approve 93–97% of prompts" was confirmed, along with the context that the testers were paid and knew they were being evaluated.
- **The fabrication risk the research itself measured.** DeepRoot (2026) reports that tool-using LLMs fabricated evidence on 87% of claims. Our countermeasure was the claim-by-claim labels (confirmed / plausible / unverified) required in every agent brief.

## The verdict
Both blind judges ranked **LIVING TITLE**, an adversarial multi-agent evidence court for informal home possession, first: 8/10 and 7/10 overall, and 9/10 for both wow and world impact. Its kill-test found that the agent-court combination is new, but the pieces exist separately and the bank-lending revenue model does not hold. The final topic decision rests with the team.
