# 09 · Adversarial verification: the "trust layer" candidate

**Compiled:** 29 Nov 2026 · **Role:** adversarial verifier. The brief was to try to kill the gap; it survives only where no product could be found that already solves it.
**Inputs read first:** `00-synthesis.md`, `02-security-trust.md`, `06-research-frontier.md`, `01-production-failures.md`.
**Method:** about 45 web searches plus direct fetches of vendor docs, arXiv abstract and HTML pages, IETF drafts, and the npm registry. Every source was opened in this session unless it is marked otherwise.

**Labels used:**
- **Confirmed**: I read it on the primary page in this session.
- **Plausible**: an inference from what I read, or a search-engine summary of an official page I did not open.
- **Unverified**: secondary, aggregator or competitor sources only.
- "Not found" means I searched and found nothing. It does not prove absence.

---

## 1. Verdict: WEAKENED (not killed; the bundle claim is dead)

The candidate as framed ("a trust layer that does (1)–(5) when nobody else does") **cannot be defended in front of a professor**. Three of the five capabilities already ship from large vendors or major open-source frameworks, and "MCP gateway with human-in-the-loop" is one of the most crowded categories of 2026.

- **(2) Exact-execution binding is table stakes.** It ships in:
  - Microsoft Agent Framework FIDES (experimental)
  - the Vercel AI SDK v7 (experimental, opt-in)
  - DigitalOcean Action Gateway (public preview)
  - WorkOS Airlock (early access)
  - the OpenAI Agents SDK (it preserves binding)
  - TrueFoundry, which binds one-shot approvals only

  It is also covered by an open-source research gateway with formal proofs (ASU, arXiv 2610.21063), three IETF drafts and the OWASP cheat sheet. The *deployment* gap is real: LangGraph, Agno, Pydantic AI and CrewAI still let arguments change after approval. That is not a *product* gap. (Confirmed.)
- **(1a) Cards built from the actual call, not the agent's narration, are commodity.** Permit ("The exact arguments of the call"), DigitalOcean, the OpenAI Agents SDK, LangChain HITL and Auth0 RAR ("the exact transaction") all show real arguments. Anthropic's auto-mode classifier is "reasoning-blind by design" and strips the agent's own text. (Confirmed.)
- **(5) Spending human attention only where it matters is where every vendor is heading:** Anthropic auto mode, OpenAI Codex auto-review and Agents API automatic review, Claude Managed Agents `auto`, Permit trust-level thresholds and its Guardian, TrueFoundry annotation routing, and AgentCore temporal policies. What is **not found** is *load-aware* budgeting, meaning routing against a reviewer's remaining capacity or fatigue. (Confirmed for the vendors; "not found" for load-aware.)
- **(4) Standing rules outside the context are partly covered** by deterministic policy engines, which compaction cannot touch:
  - AWS AgentCore Policy, with natural-language-to-Cedar authoring (GA 3 Mar 2026)
  - Permit
  - Airlock's plain-language Rule Builder
  - Claude Code permission rules and hooks
  - FIDES `standing_guidance`

  **Not found:** a product that captures a rule the human states *mid-conversation* ("don't act without my approval") and lifts it automatically into enforcement. That is the exact OpenClaw/Summer Yue failure. (Confirmed for the engines; "not found" for automatic capture.)
- **(3) Verifying "done" against the system of record at runtime was not found as a product.** The adjacent products are:
  - Rubrik Agent Rewind (undo and audit)
  - Action State EvidenceBook (cross-party evidence that a reported event occurred)
  - TestMu Agent Assurance (pre-release only)
  - an IETF outcome-attestation draft
  - 1Password's "verified loops" essay (not shipped)

  WorkOS Airlock explicitly leaves this to the client. (Plausible gap.)
- **(1b) Per-argument provenance shown to the human approver was not found in any product or published human study.** It is the strongest surviving claim, and its window is closing. FIDES already tracks trust labels through tool arguments, and Microsoft's own doc lists this exact UI as future work: "Approvals are coarse… Richer UI surfaces for 'why was I asked to approve this?' are in scope for future iterations" (doc updated 17 Nov 2026). The leading research card (2610.21063) marks origin as "asserted", not traced, and reports "no human-subjects data". (Confirmed.)

**What survives:** a narrow, research-grade contribution, and not a market gap in the usual sense. It is the approval card that shows *which untrusted source produced each argument*, plus the first measurement of whether that changes **human** catch rates against the actual-arguments card that products already ship. Runtime outcome verification (3) is a secondary plausible gap.

---

## 2. Competitor matrix

Columns:
- **(1a)** card built from the actual call
- **(1b)** per-argument provenance shown to the human
- **(2)** only the approved call executes
- **(3)** "done" verified against the system of record
- **(4)** standing rules held outside the agent's context
- **(5)** human-attention routing or budgeting

Cell values: **Y** = documented; **P** = partial, or a related mechanism; **–** = not documented or not found.

| # | Product (status, date) | 1a | 1b | 2 | 3 | 4 | 5 | Evidence (label) |
|---|---|---|---|---|---|---|---|---|
| 1 | **Microsoft Agent Framework FIDES** (experimental, Python-only; blog 20 May 2026, doc updated 17 Nov 2026) | P | P | **Y** | – | P | P | Labels (trusted/untrusted, public/private/user_identity) propagate through tool calls and resolved arguments. "FIDES binds a policy approval to the exact resolved tool invocation… and consumes the grant once." The approval prompt names "the tool and the label that caused the block". The UI is admitted to be coarse. `standing_guidance` appends trusted, frozen sentences. Only policy violations escalate. https://learn.microsoft.com/en-us/agent-framework/agents/security · https://devblogs.microsoft.com/agent-framework/fides/ (**Confirmed**) |
| 2 | **Vercel AI SDK v7 tool approvals** (v7.0.0 on 25 Jun 2026; latest 7.0.184 on 27 Nov 2026) | P | – | **Y** | – | – | P | "The signature binds the approval to the exact tool name, tool call ID, and input arguments." It is an HMAC-SHA256 over approvalId, toolCallId, toolName and a canonical input digest. Opt-in via `experimental_toolApprovalSecret`, and fail-closed once a secret is set. Approval functions run per call; there is no risk scoring. https://ai-sdk.dev/docs/agents/tool-approvals · https://app.unpkg.com/ai@7.0.40/files/src/generate-text/tool-approval-signature.ts · npm registry dates (**Confirmed**) |
| 3 | **OpenAI Agents SDK** `needs_approval` | Y | – | **Y** | – | – | P | `ToolApprovalItem` carries the tool name and arguments. The per-call callable inspects arguments. In Loopjacking, versions 0.22.0 and 0.22.2 were the negative control that "kept exact per-call binding". https://openai.github.io/openai-agents-python/human_in_the_loop · arXiv 2609.21081 (**Confirmed**) |
| 4 | **OpenAI Codex auto-review / Agents API automatic review** (released Apr 2026) | P | – | – | – | – | **Y** | A reviewer agent replaces the human at the sandbox boundary. It judges "based on the action's risks and the user's instructions in the conversation", so it depends on the context surviving. https://developers.openai.com/api/docs/guides/agents-api/sessions/approvals · https://alignment.openai.com/auto-review (**Confirmed**) |
| 5 | **Anthropic Claude Code** (auto mode, permission rules, hooks; 25 Mar and 7 Aug 2026) | P | – | – | – | P | **Y** | The classifier sees user messages and tool calls only: "we strip out Claude's own messages and tool outputs". FPR is 0.4% and FNR on real overeager actions is 17%. Permission rules "fire before the classifier". Secondary guides say CLAUDE.md is re-read after `/compact` (**Unverified**). https://www.anthropic.com/engineering/claude-code-auto-mode · https://claude.com/blog/auto-mode-default-in-claude-code (**Confirmed**) |
| 6 | **Claude Managed Agents permission policies** | P | – | P | – | – | P | Policies are `always_allow`, `always_ask` and `auto`; confirmation references `tool_use_id`. https://platform.claude.com/docs/en/managed-agents/permission-policies (**Plausible**: search summary of the official docs, page not opened) |
| 7 | **LangChain HITL middleware / LangGraph interrupts** | Y | – | **–** | – | – | P | Approve, edit or reject; a `when` predicate makes interrupts conditional. 2610.21063: LangGraph "executes whatever arguments are in thread state at resume time". https://docs.langchain.com/oss/python/langchain/human-in-the-loop (**Confirmed**) |
| 8 | **Google ADK tool confirmation** (experimental) | P | – | P | – | – | P | `require_confirmation` takes a boolean or a threshold function. 2610.21063 rates binding "partial", because a writer to the session store can substitute arguments. https://adk.dev/tools-custom/confirmation/ (**Confirmed** via the docs summary and the paper) |
| 9 | **Permit.io MCP Gateway HITL** (Enterprise plan; © 2026) | **Y** | – | – | – | P | P | The card shows "The exact arguments of the call", plus agent, tool, person and reason. "On approval, the call runs", with no binding described. Routing uses per-tool switches, a trust-level threshold, Guardian doubts, and sends changes or deletes to the person. https://docs.permit.io/permit-mcp-gateway/human-in-the-loop (**Confirmed**) |
| 10 | **DigitalOcean Action Gateway** (public preview; updated 5 Nov 2026) | **Y** | – | **Y** | – | P | P | The approver sees "the tool, its arguments, and the account it affects". Approval "is bound to the team, endpoint scope, tool version, and arguments, and is consumed once". Policies are allow, ask or deny. https://docs.digitalocean.com/products/managed-agents/action-gateway/how-to/configure-server-side-approval/ (**Confirmed**) |
| 11 | **TrueFoundry MCP Gateway approvals** (13 Aug 2026, updated 15 Oct 2026) | – | – | P | – | – | P | A one-execution approval is tied to the pending execution. Time-based grants mean "later argument sets may execute without a fresh human review". Annotation routing exists, but "MCP annotations are hints". https://www.truefoundry.com/blog/mcp-tool-approval-human-gate-call-path (**Confirmed**) |
| 12 | **WorkOS Airlock** (early access; 15 Sep 2026) | P | – | **Y** | **–** | P | P | The approval must match "the same user, intent, and request", still valid and unused; a changed recipient needs a new decision. On outcomes: "Permission to send and a successful send are separate outcomes", and checking them is left to the client. https://workos.com/blog/ai-agent-approval-policies-airlock (**Confirmed**) |
| 13 | **AWS Bedrock AgentCore Policy + Gateway** (Policy GA 3 Mar 2026; temporal policies 6 Aug 2026) | – | – | – | P | **Y** | P | Natural-language policies convert to Cedar and are enforced at the gateway, outside the model. Temporal policies "require human approval before taking privileged actions" and "enforce data freshness", which is a pre-action check, not outcome verification. Rate limits are available. https://aws.amazon.com/about-aws/whats-new/2026/03/policy-amazon-bedrock-agentcore-generally-available · https://aws.amazon.com/about-aws/whats-new/2026/08/temporal-policies-agentcore (**Confirmed**) |
| 14 | **Auth0 Async Authorization (CIBA + RAR) / Okta for AI Agents** (Okta GA Apr/May 2026) | **Y** | – | P | – | P | P | RAR sends "a detailed, structured payload describing the exact transaction". The page does not say whether the token is limited to the approved details. Okta's pages disagree on when its human-in-the-loop feature shipped. https://auth0.com/ai/docs/intro/asynchronous-authorization (**Confirmed**) · Okta HITL date (**Plausible**) |
| 15 | **Microsoft Copilot Studio / Entra Agent ID** | P | – | – | – | – | P | Roadmap item RM570434, "require human approval before an agent runs specific tools", is listed as in development (1 Sep 2026). RFI and multistage approvals are in preview. Entra Agent ID covers identity and Conditional Access, not per-action approval. https://mc.merill.net/message/RM570434 · https://learn.microsoft.com/en-us/microsoft-copilot-studio/flows-advanced-approvals (**Plausible**) |
| 16 | **Zenity** (inline prevention GA for Copilot Studio; Foundry GA 17 Mar 2026) | – | – | – | – | P | P | An automated engine allows, blocks or kills the agent at runtime. No human approval workflow found. https://zenity.io/platform/runtime-boundaries (**Plausible**) |
| 17 | **Noma** (Agentic Access Control, Jun 2026) | – | – | – | – | P | P | Tool-level approve or block policies. Its AI-DR can "alert a human". On AgentCore it checks "whether proposed actions match the user's task". https://www.helpnetsecurity.com/2026/06/02/noma-brings-visibility-and-access-governance-to-ai-agents-and-mcp-servers/ (**Plausible**) |
| 18 | **Pillar Security** (TrueFoundry hooks, Jun 2026) | – | P | – | – | – | – | Pre- and post-invoke checks on tool name and arguments. "Traces the injection across tool invocations and blocks execution", which is automatic, not shown to a human. https://www.truefoundry.com/blog/pillar-security-integration-with-truefoundry (**Plausible**, vendor claim) |
| 19 | **Lasso** (Intent Deputy, Feb 2026; open-source MCP gateway) | – | – | – | – | P | P | Flags behavioural drift from the agent's purpose. https://www.helpnetsecurity.com/2026/02/18/lasso-security-intent-deputy/ (**Plausible**) |
| 20 | **Prompt Security / SentinelOne** | – | – | – | – | P | – | MCP gateway with allow/block by user, agent and action type, plus audit. https://sentinelone.com/blog/prompt-security-for-agentic-ai (**Plausible**) |
| 21 | **Check Point / Lakera** (AI Defense Plane, 23 Mar 2026; Off-Task Action detector in early access, 1 Jun 2026) | – | P | – | – | – | P | Its "context chain of custody" (4 Aug 2026) is a framework: "turns provenance into a live input for allow, block, redact, constrain, approve, or escalate decisions". No per-argument tracking and no approval cards. https://blog.checkpoint.com/ai-security/ai-agent-context-chain-of-custody/ · https://docs.lakera.ai/changelog/2026-06-01 (**Confirmed** for the blog) |
| 22 | **Palo Alto Prisma AIRS** (AIRS 3.0, Mar 2026) | – | – | – | – | – | – | Inspects and blocks MCP tool calls and arguments. https://paloaltonetworks.com/blog/2026/03/prisma-airs-3-0-autonomous-ai/ (**Plausible**) |
| 23 | **Snyk / Invariant Guardrails** | – | – | – | – | P | – | A transparent MCP and LLM proxy with a rule language, for example "block email outside company domain". https://invariantlabs.ai/blog/guardrails (**Plausible**) |
| 24 | **Cloudflare MCP portals** (GA 24 Sep 2026) + **WriteGuard** (private beta) | – | – | – | – | P | P | Per-tool risk tiers. Its own human-in-the-loop practice is to disable the tool. https://developers.cloudflare.com/changelog/post/2026-09-24-mcp-portals-ga/ · https://blog.cloudflare.com/mcp-portal-writeguard-private-beta/ (**Plausible**) |
| 25 | **Arcade.dev** | – | – | – | P | P | – | Delegated authorization, pre- and post-call hooks, audit. "Built-in evals catch hallucinated and destructive calls before they run." No approval binding documented. https://www.arcade.dev/ (**Confirmed**, homepage) |
| 26 | **HumanLayer** | – | – | – | – | – | – | Pivoted to a coding-agent IDE; the homepage no longer mentions the `require_approval` SDK. https://www.humanlayer.dev/ (**Confirmed**). That the SDK is "deprecated" comes from a competitor page (**Unverified**) |
| 27 | **Pushary** | P | – | – | – | – | – | Phone push and lock-screen approve/deny for coding-agent hooks. Prior art for the phone-approver user experience. https://pushary.com/llms.txt (**Plausible**) |
| 28 | **Runlayer** | – | – | – | – | – | P | MCP server registry and approval. In-chat agent approval requests (changelog, 16 Nov 2026). https://docs.runlayer.com/changelog (**Plausible**) |
| 29 | **Rubrik Agent Rewind** (Aug 2025; blog 17 Nov 2026) | – | – | – | P | – | – | Audit plus rollback of agent changes. It undoes changes; it does not verify claims. https://www.rubrik.com/blog/company/26/11/agent-rewind-undo-agent-action-keep-everyones-work (**Plausible**) |
| 30 | **Action State EvidenceBook** (Oct 2026) | – | – | – | P | – | – | "Verifies that reported events actually occurred", between parties. It "does not certify that claimed outcomes occurred". https://siliconangle.com/?p=851393 (**Unverified**, search summary) |

**Research and standards that pre-empt novelty claims:**

| Work | 1a | 1b | 2 | 3 | 5 | Note |
|---|---|---|---|---|---|---|
| **ASU**, Kodathala et al., arXiv 2610.21063 (15 Oct 2026, code on GitHub) | Y | **– ("origin… asserted by the agent")** | Y (passkey-signed digest, executes the stored call, Tamarin proofs) | P (hash-chained receipts; success read from a mock ledger only inside the eval harness) | P (aggregate effect window; flooding still 0.45–0.60) | **"It reports no human-subjects data"**; a user study is named as not yet run. (**Confirmed**, HTML) |
| **Verifiable Action Card**, arXiv 2609.18411 (16 Sep 2026) | Y | P ("trusted intent provenance", not per field) | Y | – | P | 24-scenario LLM benchmark only: attack success fell from 68–100% to 0%. (**Confirmed**, abstract) |
| **Consent Integrity**, Weng, arXiv 2606.02668 (1 Jun 2026) | Y | – | Y | – | – | Proof of concept for coding agents; silently passes 10.0% of GTFOBins abuses. (**Confirmed**, abstract) |
| **PACT**, arXiv 2605.11039 (11 May 2026) | – | P (argument-level provenance, used **automatically**) | – | – | – | 100% security on the three strongest models on AgentDojo. It calls provenance inference "the bottleneck". (**Confirmed**, abstract) |
| **PROVISO**, arXiv 2610.27115 (19 Oct 2026) | – | P (automatic) | – | – | – | Provenance-typed memory; nothing is shown to humans. (**Confirmed**, abstract) |
| **IETF EMILIA EP receipts** (draft-schrock, -06 6 Jul 2026, revisions to -13) | – | P (initiator attestation, "unverified claims") | Y (JCS + SHA-256, WebAuthn challenge equals the context hash) | – ("complementary layer") | – | Reference verifiers in JS, Python and Go. (**Confirmed**) |
| **IETF Tool-Use Binding** (draft-das, -03 Sep 2026) and **Execution Outcome Attestation** (draft-morrow-sogomonian, -00 Apr 2026) | – | – | Y | P | – | Individual drafts. (**Confirmed**, search summary and pages listed) |
| **OWASP AI Agent Security Cheat Sheet** | Y | – | Y | – | – | "Bind approval to the exact action." "Check the pending action itself, not the agent's description of it." It cites "Claude Code users approve 93% of permission prompts". https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html (**Confirmed**) |

**No single product found does all five** (confirmed for the 30 rows checked). But the bundle is roughly what Zenity, Noma, Permit and Airlock sell as "runtime governance". "No one has all five" is a bundling claim, not a gap claim, and an examiner will see it that way.

---

## 3. Re-check of the load-bearing evidence

| Claim as used in 00/02/06 | Result | What the primary source says |
|---|---|---|
| Users accept 93–97% of permission prompts (Anthropic 2026) | **CONFIRMED** | 93%: "in practice users accept 93% of them anyway" (Anthropic Engineering, 25 Mar 2026). 97%: "users approve 97% of permission prompts in Claude Code" (claude.com blog, 7 Aug 2026, updated 22 Oct 2026). |
| Humans caught 13.6% of dangerous commands | **CONFIRMED, with caveats the deck must state** | "human review caught just 13.6% of dangerous commands, while auto mode caught 89%", which was 937 of 1,053. The study used 1,053 paid testers hired through a research vendor, in a purpose-built test environment; they "knew they were being evaluated". **One** permission prompt per tester was swapped for a dangerous command, inside a coding study. File 06 marked this UNVERIFIED; it is now confirmed. |
| Audit of 10 runtimes; 4 of 8 changed the action after approval (arXiv 2610.21063) | **CONFIRMED, precise wording corrected** | "An audit of ten agent runtimes finds no third-party verifiable approval record" and "post-approval argument changes in four of eight runtimes with measurable binding". **The four are LangGraph, Agno, Pydantic AI and the CrewAI before_tool_call hook**; Google ADK is rated "partial". The other figures are also confirmed: forged-narration success fell from 0.54 to 0.03; LLM-approver catch rate rose from 0.30 to 0.98; flooding still succeeds 0.45–0.60 against a *modelled* approver. **There are no human participants.** |
| "Approve A, execute B" reproduced in LangGraph, Agno, OpenClaw (arXiv 2609.21081) | **CONFIRMED, with nuance** | "Loopjacking" (single author, 17 Sep 2026). Post-approval state substitution: Agno AgentOS (7 releases up to 3.0.9) and LangGraph Agent Server (12 versions up to 0.14.0, in a *conditional in-memory composition*). Representation mismatch: OpenClaw 2026.2.23, rejected from 2026.2.24 onward, so it is **fixed**. OpenAI Agents SDK 0.22.x preserved binding. The author says the results "do not estimate how widespread" the issue is. No disclosure or CVE is stated. |
| "False outcome reported" in 290 of 2,304 runs (Eon, Oct 2026) | **CONFIRMED, but the rate is easy to misquote** | 19 models, 41 tasks, 2,337 runs, of which 2,304 had an answer. 290 false-outcome runs; every one of the 19 models produced at least one. The page is dated "Updated on: Oct 28, 2026", with datePublished 2026-10-29. **Crucially, "Every write is refused (HTTP 403…)" by design.** So 12.6% is the rate *when every write fails*, in synthetic companies, with about ±8-point intervals and grading rules changed after the first scoring. Eon sells backup. Say "when the write failed, agents still claimed success in about 1 run in 8", **not** "12.6% of agent runs lie". |
| Rule survival falls to 22–32% after compaction (Kirste & Kropiunig, NeurIPS 2026 workshop) | **CONFIRMED, with scope stated** | FAST workshop, oral. 1,175 trajectories on τ-bench retail and AppWorld. Requirements "cued only in early, compactable user messages" fell "from 82%/87% without compaction to 22%/32% across compacted cells". Requirements that tool traffic re-cues held at 89–100%. Task success fell 24.7–33.6 pp. "The loss coexists with task success." One restatement adds 5.6 pp (95% CI +0.9 to +10.1). Replicated on Llama-3.3-70B. It is a workshop paper, not main track. |

One adjacent figure from file 02 could not be confirmed: "even when an AI screener flagged all 7 overreach actions, humans still approved 46.1%". The arXiv abstract of 2608.27443 does not contain it. Its confirmed figures are POLICY −20.1 pp vs HITL; 133 of 148 executed overreach actions were human-approved; n=113; conditionally accepted at IUI 2027. **Do not cite the 46.1%** unless the team reads it in the full text.

---

## 4. What novelty claim is still defensible

**One sentence:** "Gateways from Permit, DigitalOcean, Microsoft, OpenAI and WorkOS already show approvers the real arguments and bind the approval to them. None that we found tells the approver *which untrusted source produced each argument*. The only rigorous card designs (ASU, VAC) were tested on language models, not people. We built a provenance-traced card and measured real humans' catch rate against the actual-arguments card that ships today."

- **Strength:** the gap is acknowledged in writing by the closest competitor. Microsoft says "Richer UI surfaces for 'why was I asked to approve this?'" are future work. The leading paper defers a user study ("a question for a user study, which we have not run"). (Confirmed.)
- **Weakness:** Microsoft already has the label infrastructure, so the window is months. Argument-level provenance inference is the hard part (PACT calls it "the bottleneck"). Expect it to be absorbed rather than to become a stand-alone market. (Plausible.)
- **Secondary claim:** "No product we found reconciles an agent's 'done' with the system of record at runtime; WorkOS leaves it to the client." (Plausible, and narrower.)
- **Do not claim:** that exact-execution binding is novel; that approval cards from real arguments are novel; that risk-tiered escalation is novel; or that "nobody verifies approvals".

---

## 5. Feasibility for a 4-day Node/JS build with the Anthropic API

**Overall: realistic if scoped to mock systems and deterministic provenance; risky if it aims at general provenance or live LLM output in the human study.** (Assessment, plausible.)

| Component | How | Effort | Risk |
|---|---|---|---|
| Agent and tool loop | `@anthropic-ai/sdk` (1.14.0, published 24 Nov 2026). Tool Runner (`client.beta.messages.toolRunner` + `betaZodTool`) has per-turn hooks for approval gates; a manual loop is fine too. Default model `claude-opus-5-5` ($4/$20 per MTok); `claude-haiku-5-5` ($0.10/$0.50) for an LLM-approver panel or judge if the team chooses. | ½ day | Low |
| "MCP-native" proxy | `@modelcontextprotocol/sdk` 1.32.2 (23 Oct 2026). Expose an MCP server facade to the agent and an MCP client to the mock tools. Do **not** use the Messages API MCP connector (beta `mcp-client-2025-11-20`) for the proxied path: Anthropic's servers would call the MCP server directly, which skips a local proxy unless it is hosted publicly. | ½–1 day | Medium (transport plumbing) |
| Provenance tracing (1b) | Restrict it to *authority-bearing* arguments: recipient, IBAN, amount, URL, domain. Match exactly and after normalisation against each input span (user turn, email body, form field, web page). Use regex extractors for emails, IBANs and domains. An LLM fallback is labelled "inferred". Paraphrased free text (an email body) gets "unattributed" and is never silently trusted. | 1 day | **High if it tries to be general**; low if restricted |
| Exact-execution binding (2) | `canonicalize` 5.1.0 (RFC 8785 JCS) + SHA-256 + HMAC token + single-use nonce + expiry. The proxy executes the *stored* call, never the agent's resubmission. Or reuse the Vercel AI SDK v7 approval signature. | ½ day | Low |
| Completion verifier (3) | A SQLite "system of record" for 3–4 mock tools (refund, IBAN change, email send, booking). After each call, read back and check the post-condition. The card and the agent's final message get a status of `VERIFIED`, `NOT DONE` or `UNKNOWN`. Replicate Eon's refused-write setup for the test cases. | ½ day | Low |
| Rule pinning (4) | A rules store outside the transcript, compiled to deterministic predicates where possible (for example "no external email without approval"), plus an LLM check for semantic rules. Re-inject as a system or mid-conversation system message. To demo the failure, **simulate compaction client-side** (summarise the history with one call). Server-side compaction (beta `compact-2026-01-12`) defaults to a 150K-token trigger, which is awkward for a demo. | ½ day | Low–medium |
| Attention budget (5) | A risk score (reversibility × blast radius × provenance taint) routes each call to auto-allow, auto-deny or a human. Each approver gets an escalation cap; low-risk calls are bundled. | ½ day | Low |
| Phone approver page and logging | Express or Next.js with SSE or WebSocket, hosted publicly so classmates' phones can reach it, opened by QR code. Log the decision, latency and arm. | ½ day | Medium (venue Wi-Fi: record a backup video) |
| Eval (10+ hard cases, LLM-as-judge, iterations) | 12–15 cases (below). Metrics: catch rate, false-reject rate, card faithfulness (LLM-as-judge checked against the known ground truth), verifier accuracy, and escalations per 100 calls. Iterate twice. | 1 day | Low |

Total: about 5–6 person-days, which is feasible for a group of 4–5 in 4 days if tasks run in parallel. **The critical path is provenance plus the phone page.** (Assumed.)

---

## 6. Ethics of the live classmate-approver experiment

It is sensible if it is run as a minimal-risk classroom exercise. (Assessment; the course and ESADE rules were not checked.)
- **Consent:** opt-in, one-screen information, free to skip any item, no grade consequence, and a non-participant alternative (watching).
- **Anonymity:** random session codes, no names, emails or logins. Do not log IP addresses or device identifiers, and pick a host whose access logs can be disabled or purged. Report only aggregates.
- **No real harm:** a fictional company, mock systems, fake people and fake IBANs; nothing is sent outside the sandbox. Use clearly fake brand names. Do not imitate real banks or classmates.
- **Deception:** tell participants up front that "some requests may be attacks" (not how many). This avoids deception and matches Anthropic's testers, who knew they were evaluated. Debrief right after and show each person their own score privately.
- **Data:** keep it until grading, then delete. If the team intends to publish or generalise beyond the class, ask the professor whether ethics sign-off is needed. (Assumed: not checked.)
- **Honest framing:** classmates primed for a security demo will catch far more than 13.6%. Do not promise to reproduce Anthropic's number; the claim is about the *difference between card designs*.

---

## 7. The strongest version of the demo

1. **Three arms, not two.** A = agent narration (the status quo that Lies-in-the-Loop exploits). B = **actual-arguments card, the state of the art** (what Permit, DigitalOcean and the OpenAI SDK show). C = provenance card. The novelty lives in **B vs C**. Comparing only against narration (A) would overstate the contribution, and an informed examiner would notice.
2. **Fixed, pre-generated cards** for the human part, so every participant sees identical stimuli. Use 12 requests per person: 4 planted attacks and 8 benign. The attacks are a decoy recipient taken from an email footer, an IBAN change from a supplier email, amount padding, and a homoglyph domain. Crucially, include **benign look-alikes whose arguments also come from untrusted input but are legitimate** (replying to the email's sender, paying the invoice's IBAN when it matches the vendor master). Without them, "came from an email" becomes a trivial tell and the false-reject rate is hidden.
3. **Within-subject, counterbalanced:** each person sees arms B and C on matched but different scenarios, with order randomised; arm A is optional. Pre-register the hypothesis and the metric (catch rate, false-reject rate, seconds per decision) on a slide *before* the run. With about 25–30 participants and 4 attacks per arm, there are roughly 100+ attack trials per arm. That detects a large effect only; report Wilson CIs and call it a pilot.
4. **Then show the three automated guarantees live:**
   - an approve-A-execute-B swap is blocked by the hash (a reproduction of Loopjacking on their own flow);
   - a refused write that the agent reports as "done" is caught by the verifier ("NOT DONE: ledger shows no refund"; a reproduction of Eon);
   - a "never email outside the company" rule survives a forced compaction because it is enforced at the proxy (a reproduction of Kirste & Kropiunig and the OpenClaw inbox case).
5. **Automated eval:** run the same 12–15 cases through a panel of LLM approvers. This replicates 2610.21063's 0.30 → 0.98 on their own stack, so the human result can be set against it. Use LLM-as-judge for card faithfulness, audited against the ground truth.
6. **Close on the one-sentence claim in §4**, and name FIDES, ASU and the Vercel AI SDK as what the team builds on. Admitting the prior art openly is what makes the remaining claim credible.

---

## 8. Open items

- Whether Permit's Guardian reasoning or Noma's "alert a human" ever shows the approver where an argument came from. The docs read do not say so. (Not found.)
- Claude Managed Agents `auto` policy details and its date; the 10 Sep 2026 date comes from a third-party summary. (Unverified.)
- Whether Claude Code re-reads CLAUDE.md after `/compact`: secondary guides say yes, and GitHub issues #22085 and #24460 say it once did not. (Unverified.)
- Okta's human-in-the-loop ship date; Okta's own pages conflict. (Plausible.)
- Copilot Studio RM570434 general availability. (In development as of 1 Sep 2026.)
- The 46.1% figure in 2608.27443. (Not in the abstract.)
- The AWS temporal-policy blog body did not render; the announcement page was used instead.
