# Market-gap scan: synthesis (29 Nov 2026)

Eight research agents scanned the market through independent lenses (files `01`–`08` in this folder). All eight ran out of a shared 200-search web budget partway through. After that they fetched only pages they had already found, so every "no product does this" claim below is **unverified until the stress test in `09`–`11`**.

## Pattern 1: the oversight layer around agents is broken (5 of 8 lenses: 01, 02, 04, 06, 07)

Every safety guideline for agents, including this course brief, falls back on "a human approves" and "check the result". The 2026 evidence says both are mostly theatre:

| Failure | Evidence (source file) |
|---|---|
| Humans rubber-stamp approvals | Users accept 93–97% of permission prompts. Humans caught 13.6% of dangerous commands (Anthropic, Mar/Aug 2026) (02, 06) |
| What is approved is not what runs | 0 of 10 agent runtimes keep a verifiable approval record. 4 of 8 changed the action after approval. "Approve A, execute B" was reproduced in LangGraph, Agno and OpenClaw (preprints, Sep/Oct 2026) (02) |
| "Done" is a claim, not a fact | "False outcome reported" in 290 of 2,304 runs, across all 19 models (Eon, Oct 2026). Priceline's bot confirmed a refund that never happened (01) |
| Rules given early are silently lost | After context compaction, survival of early-stated rules fell from 82–87% to 22–32% (NeurIPS 2026 workshop). Real case: an inbox bulk-trashed after a "don't act without approval" rule was compacted away (06) |
| Agents don't know when not to act | Best of 17 models gets both halves of an act/abstain pair right 59.5% of the time (AgentAbstain, 2026) (06) |
| Judges can't check agents either | An AI judge overstated scores 2.5–3× (CAIS). One planted "pre-screened" note flipped up to 40% of judge verdicts (2026 preprint) (06) |
| Practitioners | The top complaint across trades is "I still have to re-check everything it produces" (04) |
| Business cost | 95% of I&O leaders had an AI-agent incident in 12 months, and only 15% have circuit breakers (Gartner, Nov 2026). 50% of enterprises shipped an agent that passed internal evals and still failed customers (VB Pulse, Jul 2026) (01, 06) |

## Pattern 2: an AI arms race where only one side is armed (3 of 8 lenses: 03, 07, 08)

The big side of each business relationship negotiates and audits with AI agents; the small side answers by hand:

| Relationship | Big side, armed | Small side, unarmed | Evidence |
|---|---|---|---|
| Retail procurement | Walmart (Pactum), software buyers (Vertice, which reports 18% average savings) | Suppliers answer by email or phone, or with LLMs that give away margin | In simulations, weaker seller agents earned about 9.5% less on average, up to 14% (arXiv 2506.00073). Every product found works for the buyer (07) |
| Freight | HappyRobot carrier-negotiation agents at DHL, Kuehne+Nagel and Werner | 98,670 Spanish road hauliers, 58% with one truck, working by phone and WhatsApp. €18.0bn market. 24.3% of road-freight km run empty | (08) |
| Construction compliance | Contractors' portals (Nalanda: 1,100 contractors, 80k+ suppliers; free for contractors, the subcontractor pays) | 389k Spanish construction firms keep documents current by hand, and their invoice payment depends on it | (08) |

## Pattern 3: obligations already in force that no tool fully serves (03, 04, 05)

- **EU Cyber Resilience Act**: a 24h early warning for actively exploited vulnerabilities in products already shipped, live since **11 Sep 2026**. The ENISA platform has no API and is English-only. Fines reach €15M or 2.5% of turnover. Attacker-written advisories make prompt injection a native threat (05).
- **US IEEPA tariff refunds**: about $166B owed to 330k+ importers, with early rejection rates near 40% and fees up to 30% of the refund (03, 04).
- **EUDR**: due-diligence statements from **30 Dec 2026**. The traceability SaaS market is crowded; the gap is in judgement and documentation (04, 05).
- **CBAM**: the first declarations come in 2027 (03, 05).
- **Spain Ley 10/2025**: customer-service rules (a human reachable, an audit), from about 28 Dec 2026 (05).
- **Legal citation misrepresentation**: Charlotin's database lists 2,390 cases, of which 1,016 involve misrepresented sources and 622 false quotes. Existence-checking APIs cannot catch those (01, 04).

Timing corrections: Spain's snap election (29 Nov 2026) means pending bills lapse. Verifactu is postponed to 2028, and the AI Act high-risk duties to 2027–28 (05).

## Candidate projects for the stress test

1. **Trust layer** (Pattern 1): a proxy between any company agent and its tools. It builds approval cards from the *actual* tool call with provenance (which untrusted input caused each argument), executes only the exact approved call, verifies "done" against the system of record, pins the human's standing rules outside the agent's memory, and budgets human attention. Live demo: the class acts as approvers, and their catch rate is measured with and without the layer.
2. **Counter-agent for the small side** (Pattern 2): an agent negotiating for a one-truck haulier or a small supplier against big-company AI. It computes the true cost from live public data, holds a hard floor, treats the counterparty's text as untrusted input, and escalates concessions to the owner for one-tap approval. Live demo: AI vs AI, with the big side's bot attempting manipulation.
3. **CRA 24h desk** (Pattern 3): it triages exploited vulnerabilities against a product register and SBOMs using EUVD, CISA KEV and OSV, decides report / monitor / not affected / escalate, and pre-fills the early warning with a 24h clock behind human approval.

## Stress test results (29 Nov 2026, files 09–11)

| Candidate | Verdict | Why |
|---|---|---|
| Trust layer (09) | **WEAKENED** | Microsoft (FIDES), OpenAI, Vercel AI SDK v7, DigitalOcean Action Gateway, WorkOS Airlock and Permit.io already ship real-argument approval cards and exact-execution binding. "MCP gateway with approval" is one of 2026's most crowded categories. Surviving narrow claim: no product shows the approver *which untrusted source produced each argument*, and no human-subjects data exists for approval cards. |
| Counter-agent (10) | **Freight KILLED, supplier side SURVIVES** | US carrier-side negotiators exist (Hey Bubba, TruckSmarter, Numeo, Datatruck, SmartHop), and in the EU Trans.eu gives carriers a free AI Negotiation Assistant. Supplier side: three independent landscapes (17 Nov, 11 Nov, 3 Sep 2026) found only buy-side procurement agents. Gartner told B2B sellers (1 Sep 2026) to launch their own negotiating agent, so the window is open but closing. |
| CRA 24h desk (11) | **WEAKENED** | At least 8 offerings already prepare Article 14 filings (Cybeats, Attestra, Finite State, CRA Evidence, Patchstack, cra-scope, art14, plus the T-24 hackathon project). Only a quality gap remains (an evaluated reportability agent). |

**Survivor: a seller-side negotiation agent for small suppliers facing a buyer's AI.** It absorbs the trust layer's surviving claim as its guardrail: provenance-labelled approval cards for the owner.

Evidence corrections to carry into the deck:
- 9.5% / 14% comes from a *consumer-market* simulation with 2024–25 models, not B2B.
- HappyRobot's DHL/K+N work is operations, not rate negotiation.
- Eon: "when the write failed, ~1 run in 8 still claimed success", not "12.6% of runs lie".
- The 0.30 → 0.98 approver catch rate used LLM approvers only.
- Walmart/Pactum: ~3% average savings; payment terms extended "across thousands of suppliers" (Modern Retail, Jun 2026).
