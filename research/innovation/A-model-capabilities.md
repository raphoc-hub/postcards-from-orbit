# Innovation lens A: new abilities of frontier AI models (Aug–Nov 2026)

**Date of scan:** 29 Nov 2026
**Question:** What did the frontier labs ship between about August and November 2026 that makes something possible now that was impossible or impractical six months ago? Which combination would let the team build a *first-ever* company application by Fri 4 Dec 2026?

**Confidence labels used throughout**
- **Confirmed:** I read the primary page myself (official changelog, release notes, lab blog, model page, or an independent leaderboard).
- **Snippet:** the claim comes from a search-result summary of a primary page that I did not open in full.
- **Secondary / UNVERIFIED:** the claim comes from press, blogs or forums, or I could not find the primary source.

**Method:** about 35 web searches plus about 30 direct fetches. I started with the four official changelogs, which carry exact dates:
- Anthropic: https://platform.claude.com/docs/en/release-notes/overview
- OpenAI: https://developers.openai.com/api/docs/changelog
- Google: https://aistudio.google.com/docs/changelog
- Anthropic newsroom: https://www.anthropic.com/news

I then opened the launch posts for the most consequential items. Benchmark figures are vendor-reported unless marked otherwise. The one independent leaderboard I checked was Scale's Remote Labor Index.

**Not covered (budget):**
- Mistral: not searched.
- xAI: only secondary sources, which say no Grok 5 had been announced as of 13 Nov.
- DeepSeek and Qwen: only secondary sources.
- The second half of Anthropic's release-notes page (entries before July 2026).

---

## 0. The six-month delta in one table

| Area | Around May 2026 | Late November 2026 | Source label |
|---|---|---|---|
| Real freelance projects done end to end (Remote Labor Index, RLI) | Fable 5 at 15.8% (July update) | **Fable 5.2 at 41.25%**. The next best are Opus 5.5 (21.25%), GPT-6 Astra (20.83%) and Gemini 4 Carbon (20.00%). | Confirmed (Scale leaderboard) |
| METR 50% time horizon | ~12 h (Feb–Mar 2026 report) | **40 h for GPT-6 Astra (CI 13–2645 h) and 39 h for Opus 5.5 (CI 12–1253 h)**, doubling every 3.61 months | Confirmed (METR, 20 Nov) |
| Computer use (OSWorld 2.1, offline subset) | Haiku 4.5 at 15.7% | **Haiku 5.5 at 72.4%, priced at $0.10/$0.50 per MTok**. Sonnet 5.5 83.9%, Opus 5.5 87.2%, Fable 5.2 89.3%. | Confirmed (Anthropic) |
| Voice | Turn-based realtime models (GPT-Realtime-2.1, July) | **Full-duplex GPT-Live-1 at $0.05/min (10 Sep), outbound phone calls over SIP (2 Nov), standby at $0.02/min (19 Nov)** | Confirmed (OpenAI) |
| Decisions and classification | Ask a chat model and parse its text | **Decision models that return probabilities with zero output tokens**: OpenAI Decisions GA (22 Oct, up to 400 questions per request) and Gemini Decision 1 (11 Nov, up to 1,000 questions, 150–250 ms) | Confirmed |
| World models | Genie 3 as a research demo, with no API | **Genie 4 in the Gemini API (19 Nov)**: steerable 720p/24 fps worlds with native audio, about 1 minute per session | Confirmed (Google) |
| Orchestrating many agents | Subagents managed by hand | **Server-side multi-agent workflows** (Anthropic 9 Oct; OpenAI Agents API 10 Sep). Anthropic reports runs of more than 1,000 agents. | Confirmed |
| Agents that schedule themselves | Cron jobs the developer writes | **OpenAI Agents API automations (23 Oct)**: an agent schedules its own follow-ups, with optional time awareness (30 Oct) | Confirmed |

---

## 1. The consequential capabilities, item by item

### 1.1 Autonomy you can hand a real deliverable to: Claude Fable 5.2 / Mythos 5.2 (9 Nov 2026)

**What shipped**
- Fable 5.2 (`claude-fable-5-2`) and Mythos 5.2 are the same underlying model. Fable is open to all users; Mythos goes only to verified cyber and bio organisations.
- 1M-token context, 128k output, always-on adaptive thinking.
- Price: $8/$40 per MTok, or $16/$80 in fast mode, which is up to 2.5× faster.

**Scores, Fable 5.2 vs Fable 5.1 vs Opus 5.5 (vendor-reported)**

| Benchmark | Fable 5.2 | Fable 5.1 | Opus 5.5 |
|---|---|---|---|
| Remote Labor Index | 41.3% | 17.9% | 21.3% |
| AutomationBench (business workflows) | 51.4% | 31.4% | 42.5% |
| OSWorld 2.1 offline | 89.3% | 83.5% | 87.2% |
| Chartography (vision) | 73.4% | 44.8% | 64.4% |
| RoboDojo Sim | 64.9% | 27.6% | 39.4% |

**Independent check:** Scale's RLI leaderboard lists Fable 5.2 at **41.25%**, about double every other model. RLI measures whether "a reasonable client would accept" an AI's deliverable for real remote freelance projects. (Confirmed: https://labs.scale.com/leaderboard/rli)

**Long runs Anthropic reports**
- One engineer had it build a prototype operating system over **8 days, coordinating more than 1,000 subagents**.
- It formalised Fermat's Last Theorem in **30 h with about 1,000 agents**. The earlier formalisation took 11 days.
- A customer ran a 10–12 h security audit with about 170 reviewer agents.

**Science "first" (Anthropic research post, 17 Nov):**
- Fable 5.2 solved two open problems in black-hole physics. About 22 background agents ran for about **six weeks**, reading each other's progress posts.
- Every calculation step was derived twice by independent agents, and one result was formally verified in Lean.
- Anthropic hedges this as "one of the first times" the bootstrap gave an exact result in that regime.

**Sources (Confirmed):**
- https://www.anthropic.com/claude-fable-and-mythos-5-2
- https://www.anthropic.com/research/claude-black-hole-physics

**Newly possible for companies:** a company can now give an agent a whole freelance-scale job and expect roughly 2 in 5 results to be client-acceptable without edits. Six months ago the figure was about 1 in 6.

### 1.2 Frontier quality at mid-tier price: Claude Opus 5.5 (22 Sep), Sonnet 5.5 (28 Sep), Haiku 5.5 (7 Oct)

**Opus 5.5 (22 Sep)**
- About Fable 5.1 level on most work.
- $4/$20 per MTok, 1M context by default, thinking always on.
- Anthropic says it costs about 40% less to run than Opus 5 on typical workloads.

**Sonnet 5.5 (28 Sep):** 30%+ faster and up to 30% cheaper than Sonnet 5. Cache reads were cut to $0.10 per MTok on 7 Oct.

**Haiku 5.5 (7 Oct)**
- Price per MTok: **$0.10 input / $0.50 output** up to 100k tokens, and $0.50/$2.50 above that. Cache reads cost $0.01.
- Anthropic says it costs about 75% less to run than Haiku 4.5.
- It is the first Haiku with an effort setting.

| Benchmark | Haiku 5.5 | Haiku 4.5 |
|---|---|---|
| OSWorld 2.1 offline | 72.4% | 15.7% |
| GDPval-AA v2.1 (Elo) | 1620 | 735 |
| Terminal-Bench 4.0 | 39.2% | 0.0% |

HubSpot reports 92.8% on its CRM suite with Haiku 5.5.

**Sources (Confirmed):**
- https://www.anthropic.com/news/claude-haiku-5-5
- https://www.anthropic.com/claude-opus-5-5
- release notes

**Newly possible for companies:** running hundreds of parallel computer-use or browser agents is now cheap. A Haiku-class agent at roughly a tenth of last year's price clears a computer-use benchmark that Haiku 4.5 mostly failed. A company can point a swarm at dozens of web portals that have no API.

### 1.3 Computer and browser use became GA primitives in all three big APIs

**Anthropic**
- **19 Aug:** computer use went GA as `computer_toolset_20260801`, and the new **browser use toolset** `browser_toolset_20260801` launched. The browser toolset has 27 member tools (navigate, read_page, click, screenshot and others). Optional extras are javascript_exec, file_upload, read_console and read_network.
- **7 Oct:** the Python and TypeScript SDKs gained helper classes for both.
- Confirmed: release notes, https://platform.claude.com/docs/en/agents-and-tools/tool-use/browser-use-tool

**OpenAI**
- **29 Sep:** computer use arrived in the Agents API. It runs in **OpenAI-hosted browsers**.
- Each new website origin needs approval, and sign-in requests are passed to your app as events. Only the main agent can request sign-in; passkeys and QR codes are not supported.
- **GPT-6 Astra (3 Sep):** OSWorld 2.0 72.6% at about 40 min per task, against GPT-5.6 Sol's 65.7% at about 75 min. ScreenSpot-Pro 92.7%.
- Confirmed: changelog, https://openai.com/index/gpt-6-astra/, https://developers.openai.com/api/docs/guides/agents-api/tools/computer-use (snippet)

**Google:** the Computer Use tool went GA in the Interactions and GenerateContent APIs on **30 Oct**. Confirmed: changelog.

**Newly possible for companies:** a team can ship a computer-use agent on a supported, GA tool instead of a beta. On OpenAI the vendor runs the browser, and approvals and sign-ins come back to the app as events, which is a ready-made guardrail hook.

### 1.4 Interactive-environment learning at human efficiency: GPT-6 Astra on ARC-AGI-3 (Sep 2026)

**What happened**
- ARC Prize's own write-up says GPT-6 Astra "matched and surpassed human parity" on ARC-AGI-3 *action efficiency*.
- ARC-AGI-3 consists of novel interactive game environments the agent must explore and learn.
- Score depends on the harness: Provider Adapter harness 99.9% on the semi-private set; Standard harness 62.7% on the public demo, and later 70.3% for GPT-6.2.
- At ARC-AGI-3's launch, frontier AI scored 0.51%.
- ARC Prize explicitly does *not* call this AGI.

**Sources:**
- Snippet: https://arcprize.org/blog/astra, https://arcprize.org/results/openai-gpt-6-astra
- Confirmed: OpenAI's own table, https://openai.com/index/gpt-6-astra/

**Newly possible for companies:** an agent can now learn an unfamiliar interactive system (a new internal tool, a supplier portal, a game-like workflow) from scratch by exploring it. Lab tests say it does so about as efficiently as a person.

**Caveat:** the parity is on a benchmark, and the harness matters a lot.

### 1.5 Long horizons are measured, not just claimed: METR Q4 update (20 Nov 2026)

**Figures**
- 50% time horizon: **40 h for GPT-6 Astra and 39 h for Opus 5.5** on the pooled TH1.1 + TH2 suites. Confidence intervals are very wide.
- Doubling time: **3.61 months**, or 1.65 months on the verifiable TH2 subset alone.

**Caveats METR itself gives**
- Models "appear to have worse judgment than human experts" on tasks without clear feedback.
- AI judges are "overgenerous" when scoring stronger models' work: Opus 5.5 rated Astra's tasks about 0.2 points higher (out of 1) than the human scorer did.
- None of the TH2 tasks involve a human interacting during the run.

Confirmed: https://metr.org/blog/2026-11-20-q4-2026-capability-update/

**Newly possible for companies:** multi-day autonomous tasks are now within the measured 50% band. The weak points have moved to judgement and to verifying the result.

### 1.6 Full-duplex voice that can phone people: GPT-Live-1 (10 Sep GA) → outbound SIP (2 Nov) → GPT-Live-1.1 (19 Nov)

**What shipped**
- GPT-Live-1 can "listen and speak at the same time".
- It **delegates reasoning and tool calls to a backend text model**, such as GPT-6 Astra or a third-party model.
- It scores 30 points higher than GPT-Realtime-2.1 on Full Duplex Bench.
- Price: **$0.05 per minute** for the voice layer; the backend model is billed separately.

**Later additions**
- **16 Oct:** prompt-to-voice (custom voices from a text description, free to create) and nine new natural voices.
- **2 Nov:** **outbound SIP calling** for all organisations, so GPT-Live can dial phone numbers through a SIP provider.
- **15 Oct:** native Decisions integration, so GPT-Live can trigger Decisions calls from transcript deltas.
- **19 Nov:** GPT-Live-1.1 improves multilingual accuracy and adds **standby** for WebRTC sessions, billed at $0.02/min while inference is paused.

**Limit:** GPT-Live takes audio and text only, with no video input.

**Competitor:** Gemini 3.8 Live (15 Sep GA) takes audio plus 1 fps camera frames and supports async tool calls.

**Sources (Confirmed):**
- https://openai.com/index/introducing-gpt-live-1-in-the-api/
- https://developers.openai.com/api/docs/models/gpt-live-1.1
- changelogs

**Newly possible for companies:** an AI can now place real phone calls at about €0.05 a minute. It talks naturally over the other person, hands hard reasoning to a frontier model mid-call, and can sit silent and cheap on the line until needed. That reaches every counterparty who only works by phone.

### 1.7 Real-time talking avatars from one image: Gemini 3.8 Live with Live Avatar (24 Sep 2026)

**What shipped**
- Near-real-time video generation paired with Gemini's live dialogue model: lip-sync, expressions and turn-taking, across 97 languages with no visual drift.
- A custom avatar can be built from a single reference image, but only through enterprise allowlisting.
- Available in Gemini Enterprise. Output is watermarked with SynthID.

Confirmed: https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-3-8-live-with-live-avatar/

**Newly possible for companies:** a company can put a face on a live voice agent that calls tools in the background, in 97 languages, without building an avatar stack.

**Caveat:** interactive-avatar startups (Tavus, HeyGen and others) already sell this category. What is new is that it now comes from the model vendor itself.

### 1.8 Calibrated, near-free "decision" models: OpenAI Decisions API (beta 6 Oct, GA 22 Oct) and Gemini Decision 1 (11 Nov)

**OpenAI Decisions API (runs on `gpt-6-luna`)**
- Answer types:
  - **predicate:** a probability from 0 to 1.
  - **choice:** one of the supplied values, with probabilities.
  - **score:** a rubric-weighted average.
- Up to **400 questions per request**.
- Price: **$0.10/MTok input, $0.01 cached, no output charge**. OpenAI says it is up to 10× faster than calling Luna through Responses.
- Customer results:
  - Datadog scores the risk of agent-generated shell commands before they run, 40× faster at p95.
  - Sierra picks the next action in live conversations in under 280 ms p95.
  - Box routes low-confidence documents to human reviewers.
- Confirmed: https://openai.com/index/decisions-api/

**Gemini Decision 1 (`gemini-decision-1`)**
- Scores candidate answers in one forward pass and returns probabilities plus a 0–1 confidence.
- **Up to 1,000 questions** against one shared input.
- Input can be text, image, audio, video or PDF, up to 256K tokens.
- Latency: **150–250 ms end to end**, nearly flat from 1 to 100 questions.
- Price: $0.10/MTok input; output is free.
- Google claims the "lowest calibration error" on its own benchmark suite but publishes no ECE figure.
- Google Search uses it as a safety layer that detects adversarial behaviour in MCP tools.
- Confirmed: https://blog.google/innovation-and-ai/technology/developers-tools/gemini-decisions-api/

**Newly possible for companies:** every step an agent takes can now be checked against hundreds of yes/no policy questions in about 200 ms for fractions of a cent. Each check returns a probability, so a guardrail can become a measurable, threshold-tunable model rather than a prompt.

**Caveat:** calibration is vendor-claimed. A team must measure it on its own labelled data before trusting it.

### 1.9 Server-side swarms, self-scheduling agents and auto-approval (Sep–Nov 2026)

**Anthropic, Claude Managed Agents**
- **7 Aug:** session budgets (a `budget_reached` stop reason) and an Advisor entry in the multi-agent roster.
- **9 Oct:** **dynamic workflows** (`multiagent_20261001`). A workflow is "a program that runs many agents in phases and combines their results", run server-side.
  - Limits: up to 20 agents in a workflow's predefined list, one level of subagent delegation, at most 25 child threads per session.
  - The advisor setting lets a cheaper executor consult a stronger model mid-turn.
- **12 Nov:** self-hosted Managed Agents, available on request.
- Dreams (scheduled memory curation, research preview since May) gained support for Fable 5.2 on 9 Nov.
- Confirmed: release notes, https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration (snippet)

**OpenAI Agents API**
- **10 Sep:** public beta: a managed Codex harness with durable sessions, hosted sandboxes, subagents, tool search and programmatic tool calling. OpenAI says it keeps agents "running reliably for days".
- **3 Sep:** async tool calling and mid-turn steering, in the Responses API.
- **23 Oct:** **scheduled automations**, one-time or recurring. An `automations` tool lets the agent **schedule its own follow-ups**.
- **30 Oct:** `review: "auto_review"`, where a model approves or denies tool and permission requests. Also experimental time awareness and background compaction on by default.
- **17 Nov:** **background completion windows** of 2 h and 8 h, at 30% and 40% lower token rates.
- **20 Oct:** 12-hour prompt caching.
- Confirmed: changelog, https://openai.com/index/introducing-the-agents-api/

**Newly possible for companies:** a team can run a process that lasts weeks on a vendor's infrastructure without writing an orchestrator. The agent wakes itself, follows up, fans out to many subagents and stops at a budget. Batch-style 8-hour windows make bulk agent work 40% cheaper.

### 1.10 Video: agents that watch selectively, and video you edit by conversation

**Agentic video understanding (Gemini API, 1 Sep)**
- The model chooses to search the transcript, inspect frames in a time range, or listen to audio, instead of sampling the whole file.
- Google reports up to 88% fewer tokens, 66% lower cost and 7% higher accuracy on its own benchmarks.
- Switched on with processing set to "agentic", at no extra fee.
- Snippet: https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-agentic-video-in-gemini/

**Multimodal function responses (5 Nov)** and **Office/OpenDocument input with slicing (5 and 18 Nov):** tools can now *return* audio, video and Office files to the model. Confirmed: changelog.

**Gemini Omni 1.2 Flash (5 Nov)**
- Native 15-second video generation with multi-turn conversational editing.
- **$0.07 per second at 720p**, 30% below Omni 1.1.
- Google admits weaknesses in "fast sports action … complex physics".
- Snippet: https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-omni-1-2-flash/

**OpenAI GPT-Image-2.6 (4 Nov):** SVG and animated-GIF output, plus markup-guided editing. Confirmed: changelog.

**Newly possible for companies:** hours of company video (site walk-throughs, calls, CCTV) become cheap for an agent to search for evidence. Short marketing or training clips can be produced and revised by chat at a few euros each.

### 1.11 Interactive world models through an API: Genie 4 (announced 27 Oct; Gemini API 19 Nov)

**What shipped**
- Continuous **720p, 24 fps** worlds with **synchronised native audio**: ambience, sound effects and dialogue.
- Starts from a text prompt and/or a reference image.
- Navigated live by keyboard; text prompts change weather, lighting, objects or events mid-session.
- Gemini reasoning keeps the world state coherent.
- DeepMind calls it "our first real-time world model to generate audio natively".

**Limits (DeepMind's own words)**
- "around a minute of continuous interaction".
- "unable to simulate real-world locations with perfect accuracy".
- Legible text appears only when it is in the prompt.
- Object permanence drifts.

**Price and access**
- Price is not on the official pages. Secondary sources say about $0.10 per second, or roughly $6 per minute (UNVERIFIED).
- Access status conflicts. Google's developer post (19 Nov) says it is available in the Gemini API and AI Studio. DataCamp and TechTarget describe gated, limited access.

**Sources:**
- Confirmed: https://blog.google/innovation-and-ai/technology/developers-tools/genie-4-in-gemini-api/, https://deepmind.google/blog/genie-4-a-new-generation-of-world-simulation/, https://deepmind.google/models/genie/
- Secondary on price: https://www.ideabro.ai/article/google-s-genie-4-world-model-is-now-an-api-at-6-a-minute-build-for-short-scenes

**Newly possible for companies:** for the first time, any developer can generate a short, *playable* simulation with sound from a photo, through an API, and steer events in it live. That opens scenario drills, pre-visualisation and agent-training scenes that once needed a game studio.

### 1.12 Other notable releases

**OpenAI**
- GPT-6.2 Astra and Sol (17 Nov).
- GPT-6.1 Terra (26 Oct): fast, with "precise computer use".
- GPT-6 Rosalind (30 Oct): life sciences, trusted access.
- GPT-6 Cyber (5 Nov).
- Healthcare configurations of GPT-6.x (24 Nov): web search over a dedicated medical source index.

**Google**
- Gemini 4 family: Argon 13 Oct, Carbon 28 Oct (API GA 10 Nov), Hydrogen 12 Nov, Neon 18 Nov.
- Carbon: Google says it runs "for days" on agentic tasks, with **0.0% attack success** on Gray Swan's indirect-prompt-injection benchmark and 26% less overreach. Introductory price $2/$10.
- Neon: 56.3% on AutomationBench and leads Vending-Bench 2.
- **Tool retrieval (19 Nov):** loads tool schemas on demand.

**Anthropic**
- Inference hooks out of beta for Enterprise (20 Oct): prompt and `tool_call` allow/deny verdicts from your own security server before inference or before a tool runs.
- Compaction on demand (14 Sep).
- Server-side message threads (2 Nov).
- Request size raised to 128 MB (28 Oct).
- **Linked billing** (17 Nov): your app's users pay for its Claude usage through their own organisation.

**Meta:** Muse Wonder (12 Oct), its first frontier models. They offer "Active Memory" across conversations and "Active Focus" persistence. The API is OpenAI-compatible, priced at $4/$20. Meta publishes no benchmarks in its post. Confirmed: https://about.fb.com/news/2026/10/introducing-muse-wonder-models/

**Open weights**
- DeepSeek V4.1 Flash, under the MIT licence with 1M context, scores **9.58% on RLI**. That beats GPT-5.5 Codex (6.25%) and makes it the best open model on that board (Confirmed: Scale leaderboard).
- Qwen3.8 open weights were reported (Secondary).

---

## 2. What the combination means

1. **Execution is cheap; judgement and verification are now the bottleneck.**
   - Computer use is GA at Haiku prices, multi-day horizons are measured, and swarms of 1,000 agents run server-side.
   - Yet METR and RLI both report that **AI judges overrate AI work**, and that models judge worse than experts where feedback is unclear.
   - The newest primitives, decision models with probabilities, are the first tool aimed straight at that gap. Nobody has published whether they are calibrated on business tasks.
2. **The non-digital world is now reachable.**
   - Outbound full-duplex phone calls (2 Nov) reach counterparties who only use the phone.
   - Agentic video and multimodal tool returns (1 Sep, 5 Nov) bring video evidence into an agent's loop.
   - World models (19 Nov) make *physical* scenarios playable.
3. **Freshness is the only defensible "first".** Every application *category* the earlier scan looked at already had products. A capability that is 10–30 days old cannot yet have a mature product built on it. Our honest claim should be: "the first published build-plus-evaluation of capability X applied to company task Y".

---

## 3. Top 3 ideas for a first-ever company application

The team's brief: a web app, a model called through an API, tools (search, public APIs, MCP), guardrails, and an evaluation.

### Idea 1: "Rehearsal Room", a playable drill of the company's own site (Genie 4 + live voice + calibrated scoring)

**The task:** frontline staff training on rare, high-stakes moments, such as a guest collapsing in a hotel lobby, an evacuation in a store, or an aggressive customer at a counter. The company today relies on paper SOPs and an occasional physical drill.

**The agent's loop**
1. Reads the company's SOP and incident log (uploaded files).
2. Searches the applicable rules: emergency-plan norms, first-aid guidance.
3. Writes a 60-second scenario script with branching events.
4. Calls **Genie 4** with a photo of the real premises and steers events live ("smoke appears by the lift").
5. Runs a **GPT-Live-1.1 or Gemini 3.8 Live** character the trainee must talk to.
6. Scores the trainee's actions and words with **Decision 1 / Decisions API** rubric questions, each returning a probability.
7. Writes a debrief that cites the SOP.

**Guardrails**
- A spend cap per session (Genie runs at about $6/min, UNVERIFIED).
- SynthID watermarking is visible, with a banner saying the replica "is not an accurate replica".
- No real people's likeness.
- Scenario content is filtered before generation.
- A human trainer approves any score that lands near a pass/fail threshold.

**Evaluation**
- Scenario fidelity to the SOP, checked against a rubric.
- Calibration of the automatic scorer against two human raters (a reliability diagram and ECE).
- A small A/B test with classmates: SOP reading alone vs SOP plus drill, measured by a retention quiz.

**Why we believe nobody has built it (UNVERIFIED)**
- Genie 4's developer access is 10 days old, and Genie 3 never had a public API.
- Existing immersive training (VR vendors such as Strivr or Mursion) uses scenes built in advance.
- AI role-play coaches (Second Nature, Yoodli, Hyperbound) use avatars or voice only.
- Our one search for enterprise training on Genie 4 found only analysts calling it "aspirational".

**Kill risks to test on Monday morning**
- Whether a Barcelona account can get API access at all, given the conflicting reports.
- The 1-minute session cap.
- Cost.
- World drift.

### Idea 2: a supplier-side phone negotiator with a calibrated "floor guard" (GPT-Live outbound SIP + Decisions in-call triggers + self-scheduling)

**The task:** a small supplier (the survivor from file `00`) negotiates price or payment terms by phone with buyers' procurement staff or buyers' bots.

**How it works**
- **GPT-Live-1.1** holds the full-duplex call. It is placed or received via outbound SIP, live since 2 Nov.
- It delegates reasoning to a backend model (GPT-6.2 Sol or Claude), which computes the true cost floor from live public data such as energy prices and FX.
- Native **Decisions triggers on transcript deltas** (available since 15 Oct) score every turn with predicate questions in under 300 ms. Examples:
  - "Does the agent's next offer fall below the floor?"
  - "Is the counterparty asserting an unverifiable claim, such as 'your competitor quoted X'?"
  - "Is this a commitment rather than an exploration?"
- Above the threshold, the agent says it must confirm with the owner and pushes a one-tap approval card that shows where each figure came from.
- **Agents API automations** schedule its own follow-up call or email for three days later.

**Evaluation:** AI-vs-AI calls against a scripted buyer bot that uses manipulation tactics. Measures:
- Margin retained.
- Floor violations (target: 0).
- Guard calibration.
- Latency the caller can hear.

**Why we believe it is first (UNVERIFIED)**
- The phone negotiators we found are all buyer-side and at hackathon stage (Sourcy, ProcurePilot, Procuroid), or are generic voice vendors' pages.
- Voice guardrails exist in cascaded speech-to-text → LLM → text-to-speech stacks: ElevenLabs Guardrails 2.0 blocks a reply before it is spoken, and LiveKit's observer pattern injects hints. We found no *calibrated-probability* gate inside a full-duplex model, and no supplier-side voice agent.

**Kill risks**
- Phone negotiation is less common than email in large-buyer procurement.
- Spain's consumer and telecom rules on automated calls need checking.
- Delegation latency.

### Idea 3: a "ship-or-escalate" desk, autonomous deliverables gated by a calibrated client-acceptance predictor (Fable 5.2 swarm + Decision models)

**The task:** a small agency or a company's internal service desk has a backlog of freelance-type briefs, such as a market-sizing memo, a product sheet in three languages, or a data clean-up.

**How it works**
1. **Fable 5.2** does the job through **Managed Agents dynamic workflows**, borrowing Anthropic's physics verification protocol: every figure is derived twice by independent agents and disagreements are flagged.
2. A **Decision 1 or Decisions API** call asks up to 1,000 per-criterion rubric questions in a single pass. The rubric is written in the style of UpBench.
3. The desk outputs **P(client accepts)**. It ships the deliverable only above a threshold, and otherwise escalates it to a human with the criteria that failed.

**Evaluation**
- Classmates act as clients and give accept/reject verdicts, following RLI's acceptance protocol.
- Measure calibration with ECE and a reliability diagram.
- Measure the "automation rate at 95% precision", meaning the share of jobs shipped with no human touch while 95% of shipped work is accepted.
- Compare the gate with a plain LLM-as-judge, which RLI and METR found to be overgenerous.

**Why we believe it is first (UNVERIFIED)**
- RLI's own LLM judge "badly overstated" how far ahead top models were.
- METR measured Opus 5.5 overrating Astra's work by 0.2.
- Our search found no calibrated acceptance predictor.
- Decision models with probability outputs only became GA on 22 Oct and 11 Nov.

**Kill risks**
- Acceptance labels from about 30 classmates make a small sample.
- Fable 5.2 cost at $8/$40.
- It is closer to an evaluation method than to a vertical product, so the pitch must name a concrete company and its backlog.

### Runners-up (weaker on "first")

| Runner-up | Capabilities used | Why it is weaker on "first" |
|---|---|---|
| A swarm of Haiku-5.5 computer-use agents with a Fable advisor for portals with no API (tenders, permits, supplier certificates) | Haiku 5.5, advisor setting | The economics are new, but tender scrapers and robotic process automation (RPA) already exist |
| A video evidence finder for damage claims using agentic video | Agentic video understanding | Natural-language CCTV search exists (Twelve Labs, Spot AI) |
| A multilingual live-avatar front desk | Live Avatar | Tavus, HeyGen and D-ID already sell it |

---

## 4. Discrepancies and cautions

- **Gemini 4 Carbon:** the blog post (28 Oct) describes access only for cyber defenders, while the changelog lists GA on 10 Nov. Google's own pages give different RiemannBench scores (snippet).
- **GPT-6 Astra:** OpenAI's post gives 98% on FrontierMath Tier 4 in the text and 97.6% in the table. Its ARC-AGI-3 score depends on the harness.
- **Genie 4:** Google says it is available in the API, while DataCamp and TechTarget report gated access. Verify by calling the API.
- **Decision models:** "calibrated" is a vendor claim. OpenAI's post makes *no* calibration claim, and Google's gives no ECE figure.
- **All benchmark figures are vendor-reported** except the Scale RLI leaderboard and METR.

## 5. Source list (primary unless marked)

- Anthropic release notes: https://platform.claude.com/docs/en/release-notes/overview
- Anthropic newsroom: https://www.anthropic.com/news
- Fable 5.2: https://www.anthropic.com/claude-fable-and-mythos-5-2
- Black-hole physics: https://www.anthropic.com/research/claude-black-hole-physics
- Haiku 5.5: https://www.anthropic.com/news/claude-haiku-5-5
- Opus 5.5: https://www.anthropic.com/claude-opus-5-5
- Browser use tool: https://platform.claude.com/docs/en/agents-and-tools/tool-use/browser-use-tool
- Managed Agents updates (May): https://claude.com/resources/articles/new-in-claude-managed-agents
- Inference hooks (snippet): https://platform.claude.com/docs/en/manage-claude/inference-hooks
- OpenAI changelog: https://developers.openai.com/api/docs/changelog
- GPT-6 Astra: https://openai.com/index/gpt-6-astra/
- GPT-Live-1: https://openai.com/index/introducing-gpt-live-1-in-the-api/
- GPT-Live-1.1: https://developers.openai.com/api/docs/models/gpt-live-1.1
- Decisions API: https://openai.com/index/decisions-api/
- Agents API: https://openai.com/index/introducing-the-agents-api/
- Agents API computer use (snippet): https://developers.openai.com/api/docs/guides/agents-api/tools/computer-use
- Google changelog: https://aistudio.google.com/docs/changelog
- Genie 4 in the API: https://blog.google/innovation-and-ai/technology/developers-tools/genie-4-in-gemini-api/
- Genie 4 blog: https://deepmind.google/blog/genie-4-a-new-generation-of-world-simulation/
- Genie model page: https://deepmind.google/models/genie/
- Gemini Decisions API: https://blog.google/innovation-and-ai/technology/developers-tools/gemini-decisions-api/
- Live Avatar: https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-3-8-live-with-live-avatar/
- Gemini 4 Carbon: https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-carbon/
- Agentic video (snippet): https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-agentic-video-in-gemini/
- Omni 1.2 (snippet): https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-omni-1-2-flash/
- METR Q4 2026: https://metr.org/blog/2026-11-20-q4-2026-capability-update/
- Scale RLI leaderboard: https://labs.scale.com/leaderboard/rli
- ARC Prize on Astra (snippet): https://arcprize.org/blog/astra
- Meta Muse Wonder: https://about.fb.com/news/2026/10/introducing-muse-wonder-models/
- Prior art, secondary:
  - Voice guardrails: https://elevenlabs.io/blog/guardrails, https://livekit.com/blog/observer-pattern-voice-agent-guardrails
  - Hackathon phone negotiators: https://devpost.com/software/sourcy, https://devpost.com/software/procuroid
  - Genie 4 price: https://www.ideabro.ai/article/google-s-genie-4-world-model-is-now-an-api-at-6-a-minute-build-for-short-scenes
