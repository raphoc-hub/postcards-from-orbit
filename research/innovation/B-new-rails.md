# B. New rails an agent can act on (innovation scan, 29 Nov 2026)

**Lens:** what an agent can now plug into (protocols, APIs, public data, infrastructure) that did not exist or was not open about six months ago, and which first-ever company applications those rails make possible.

**Method and limits.** I ran 34 web searches, fetched about 20 primary pages (specs, changelogs, official blogs, the BOE), and tested 6 public endpoints with `curl`. Each claim is labelled:
- **Confirmed**: I fetched the primary source or ran the API myself.
- **Plausible**: only secondary sources (trackers, trade press, vendor blogs) back it.
- **Assumed**: from memory or inference. Check before relying on it.

Every "nobody has built this" statement is **unverified**: it rests on searches that came back empty, not on proof.

---

## 1. Headline

The biggest change since mid-2026 is not a new model. It is a set of plumbing that lets agents **be woken up, be addressed by websites, prove who authorised them, and talk to other companies' agents**:

1. MCP's July 2026 revision made the protocol stateless and turned extensions into an official mechanism. The **Events** extension lets an unattended agent be woken by things that happen upstream.
2. **WebMCP** is in a Chrome origin trial. A website can publish typed actions for a visitor's browser agent instead of being screen-scraped.
3. **Agent authority credentials** became open specifications in spring 2026: AP2 v0.2 at FIDO, Mastercard's Verifiable Intent, and DIF's KYA-OS. Web Bot Auth became an IETF working-group draft. An agent can now carry a checkable proof of what its human allowed.
4. **A2A reached v1.0** (March 2026). Cross-company agent-to-agent calls now run on a stable protocol.
5. **Full-duplex phone agents** became a commodity: OpenAI GPT-Live-1 (Sep 2026), outbound SIP for all organisations (2 Nov 2026), $0.05/min.
6. In the EU, the **Data Act's access-by-design duty** started on 12 Sep 2026. Most other headline EU rails are not usable yet: EUDI wallets, the Business Wallet, FiDA, DPP registration and Spain's public e-invoicing hub. Building on them this week means simulating them.

---

## 2. The rails, ranked by consequence for this project

### Tier 1: new, consequential, usable this week

#### R1. MCP specification 2026-07-28 (stateless core + official extensions), Confirmed
- **What:** This revision removes sessions and the `initialize` handshake. Every request carries its protocol version and capabilities in `_meta`. It adds `server/discover`, replaces server-initiated requests with **Multi Round-Trip Requests** (`resultType: "input_required"`), adds cacheable list results (`ttlMs`, `cacheScope`), and moves Tasks out of the core into an extension. Roots, Sampling and Logging are deprecated, and Dynamic Client Registration is deprecated in favour of Client ID Metadata Documents.
- **Date:** revision dated 28 Jul 2026. The draft changelog after it is already accumulating.
- **URL:** https://modelcontextprotocol.io/specification/2026-07-28/changelog
- **Usable this week:** yes; it is an open spec. I did not check which SDK versions implement 2026-07-28, so check your SDK first.
- **Newly possible:** MCP servers can run on plain serverless HTTP behind caches and load balancers. A company can expose internal tools to agents like an ordinary web API, without keeping a stateful connection per agent.

#### R2. MCP Events extension (`io.modelcontextprotocol/events`), Confirmed
- **What:** A client subscribes to upstream events with typed arguments, for example "P1 incident for service X" or "email from this sender". Events arrive by **poll, push, or signed webhook** (Standard Webhooks HMAC). Delivery uses resumable cursors, `truncated` gap signalling and `eventId` deduplication. The spec states that payloads are untrusted and that receiving an event never authorises the agent to act.
- **Date:** SEP-3415 is Final, and the extension is in Beta. It requires protocol 2026-07-28.
- **URL:** https://modelcontextprotocol.io/extensions/events/overview
- **Client support:**
  - **ChatGPT** supports webhook delivery in Work chats (web, and desktop with Cloud selected). The event arrives in the subscribed chat, and ChatGPT follows the user's standing instructions for it (https://developers.openai.com/plugins/build/mcp-events).
  - The Vercel AI SDK added experimental webhook support in October 2026, and TanStack AI has experimental support.
  - One developer write-up says that as of 23 Oct 2026 they could not find **any public MCP server supporting Events** (https://azukiazusa.dev/en/blog/ai-sdk-mcp-events). Plausible.
- **Usable this week:** yes. You build the server, and ChatGPT Work or your own client is the subscriber.
- **Newly possible:** an agent with no user present can be woken by a business event, resume after downtime without silently losing events, and react within normal tool authorisation.

#### R3. The other official MCP extensions, Confirmed
Source: https://modelcontextprotocol.io/extensions/overview

| Extension | Stage | What it does |
|---|---|---|
| **MCP Apps** | Stable | Interactive HTML UI (forms, charts, approval cards) rendered inline in the chat client |
| **Tasks** | Beta, heading to core | Long-running jobs: polling, `tasks/update` for input mid-flight, durable handles |
| **Skills over MCP** | Beta | Servers publish agent skills (instructions plus files) |
| **Server Cards** | Beta | HTTP discovery of a server's metadata before connecting |
| **Enterprise-Managed Authorization** | Stable | Access to MCP servers controlled centrally by the company's identity provider |
| **OAuth Client Credentials** | Stable | Machine-to-machine authentication |

Experimental extensions include **interceptors** (validate or transform tool calls), **tool-annotations for action metadata and trust**, file uploads and filesystems.

**Newly possible:** an approval card can be a first-class UI inside Claude or ChatGPT (Apps). Policy checks can sit in the protocol path instead of the prompt (interceptors, experimental).

#### R4. Official MCP Registry (public REST API), Confirmed by curl
- **What:** a machine-readable registry of public MCP servers with remote endpoints. On 26 Nov 2026 new entries were still being published. A search for "spain" returned, among others:
  - `com.dato402/spain-eu-data` (Spanish company registry, public tenders, grants, cadastre, CPI and VAT data)
  - `app.wishpool/spain-payments-mcp`
  - `com.cardatasales/spain-dgt`
  - several Spanish legal and visa servers
- **URL:** https://registry.modelcontextprotocol.io/v0/servers
- **Usable this week:** yes, free with no key.
- **Newly possible:** an agent can find and attach tools at run time. Wrapping a Spanish public dataset as MCP is **no longer novel**, because community and commercial servers already exist.

#### R5. WebMCP (`document.modelContext`): websites publish tools for browser agents, Confirmed
- **What:**
  - A page registers tools (name, description, JSON Schema, handler) with an imperative JavaScript API or a declarative HTML-form API. The browser presents them to the user's agent.
  - Cross-origin iframes need `allow="tools"`, and only origin-isolated documents can use it.
  - A Chrome DevTools Protocol domain lists, invokes and logs agent calls.
- **Dates:**
  - Explainer first published 13 Aug 2025.
  - Dev trial from Chrome 146.
  - **Origin trial from Chrome 149** (Chrome blog, 9 Jun 2026). The trial was approved for M149–M156, and Chrome Platform Status now shows it **extended to M162**.
  - The feature entry was updated 25 Nov 2026 and still says "Proposed", so it has not shipped.
  - Edge ran its own trial, which expired 17 Nov 2026.
  - Current Chrome stable is 159 (24 Nov 2026).
  - Gemini in Chrome "will soon support WebMCP" (I/O 2026). No date has been confirmed.
- **URLs:**
  - https://developer.chrome.com/docs/ai/webmcp
  - https://developer.chrome.com/blog/ai-webmcp-origin-trial
  - https://github.com/webmachinelearning/webmcp
  - https://chromestatus.com/feature/5117755740913664
- **Usable this week:** yes, for free.
  - Register for an origin-trial token, or enable `chrome://flags/#enable-webmcp-testing` locally.
  - Agents that can call the tools today: Google's **Model Context Tool Inspector** extension (needs a Gemini key) and the **Example Agentic Chrome Extension** (OpenAI, Google or Anthropic key, or the on-device Prompt API).
- **Newly possible:** a company's website can offer **typed, policy-bound actions** to visiting agents, such as quote, check stock or book. The agent then calls a contract instead of guessing at buttons, and the company decides exactly what an agent may do.

#### R6. A2A protocol v1.0, Confirmed
- **What:** a stable agent-to-agent protocol. v1.0 separates the core from its transport bindings (JSON-RPC, gRPC, REST). It adds `tasks/list`, multi-tenancy, and OAuth device-code and PKCE (implicit and password flows removed). **Signed Agent Cards** (served at `/.well-known/agent-card.json`) arrived in v0.3.
- **Dates:** v1.0.0 on 12 Mar 2026; v1.0.1 on 28 May 2026.
- **URL:** https://github.com/a2aproject/A2A/releases
- **Usable this week:** yes, with open-source SDKs.
- **Newly possible:** two companies' agents can transact over a frozen, versioned protocol and verify each other's signed identity card. Before March 2026 you were building on a moving 0.x target.

#### R7. Agent authority credentials (who authorised this agent, for what), Confirmed or Plausible per item
- **AP2 v0.2:**
  - Google donated AP2 to the **FIDO Alliance** on 29 Apr 2026 and published v0.2 on GitHub. The release adds **"Human Not Present"** purchases within pre-authorised limits.
  - URL: https://fidoalliance.org/google-donates-agent-payments-protocol-to-fido-alliance/ (Confirmed).
  - Mandate details (Checkout and Payment mandates, SD-JWT, receipts) come from secondary sources (Plausible).
- **Mastercard Verifiable Intent:**
  - An open-source specification, draft v0.1, built on SD-JWT. It has three layers: **Identity** (issuer signs the credential), **Intent** (user sets constraints) and **Action** (agent proves it acted within scope).
  - It is mapped to AP2, ACP and UCP and is described as protocol-agnostic.
  - Repo: https://github.com/agent-intent/verifiable-intent; site: https://verifiableintent.dev (Confirmed).
  - Mastercard's developer docs describe **open mandates** (spending conditions, delegated authority) and **closed mandates** (final purchase details): https://developer.mastercard.com/mastercard-agent-pay/documentation/verifiable-intent/ (Plausible, from a search summary).
- **DIF KYA-OS ("Know Your Agent"):**
  - Vouched donated it in March 2026, and DIF renamed it on 22 Apr 2026.
  - It uses DIDs and verifiable credentials for agent identity, and represents delegation as scoped, tamper-evident credentials.
  - It has three conformance levels; Level 1 works with plain OIDC/JWT.
  - URL: https://blog.identity.foundation/kya-os/ (Confirmed). I found no SDK.
- **IETF "Agent Delegation Receipts":** an individual draft (draft-nelson-agent-delegation-receipts, revision -10, June 2026). It is a proposal, not a standard.
- **Usable this week:** yes, as open specs and reference code with self-issued test keys. No production issuer will issue you real credentials.
- **Newly possible:** a counterparty can **check cryptographically what an agent is allowed to commit to** (limits, scope, expiry) instead of trusting the agent's own words.

#### R8. Web Bot Auth (signed agent HTTP requests), Confirmed
- **What:** an agent signs its outbound HTTP requests (RFC 9421 HTTP Message Signatures). A `Signature-Agent` header points to the signer's JWKS key directory at `/.well-known/http-message-signatures-directory`.
- **Dates:**
  - The IETF Web Bot Auth WG adopted the document; draft-ietf-webbotauth-httpsig-protocol-01 is dated 29 Oct 2026. Authors are from Cloudflare and Google. Its intended status is Standards Track, and it is not yet an RFC.
  - Cloudflare (30 Sep 2026) says OpenAI, Google and AWS sign requests this way (see file `07`).
- **URLs:**
  - https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/
  - https://blog.cloudflare.com/agentic-web/
- **Usable this week:** yes. Generate an Ed25519 key and host the directory, both free.
- **Newly possible:** a small company's own agent can prove its identity to any website, and a site can give verified agents different terms or prices than anonymous bots.

#### R9. Full-duplex phone agents (OpenAI GPT-Live), Confirmed (with one dating caveat)
- **What:** GPT-Live-1 is a full-duplex voice model with telephony. It connects to inbound and outbound calls through a SIP trunk (TLS signalling, SRTP audio), or through a WebSocket bridge using G.711.
- **Dates:**
  - Announced 10 Sep 2026: https://openai.com/index/introducing-gpt-live-1-in-the-api/
  - Outbound SIP opened to all organisations on 2 Nov 2026, per the API changelog: https://developers.openai.com/api/docs/changelog
  - GPT-Live-1.1 arrived 20 Nov 2026 (developer forum).
  - Price: $0.05/min plus tool usage.
  - Caveat: the search tool flagged inconsistent page dates, but the dates themselves come from OpenAI pages.
- **Usable this week:** yes with an API key and a Twilio or Telnyx trunk, both paid but cheap. Spanish numbers may need identity or address paperwork (Assumed).
- **Newly possible:** a company can run natural, interruptible phone conversations at scale for a few cents a minute, reaching counterparties who have no portal, email or API.
- **Already taken:** nsKnox launched an "AI Agent Caller" for vendor bank-detail verification callbacks on 1 Jul 2026 (https://www.cfo.com/press-release/20260701-nsknox-launches-ai-agent-caller-replacing-manual-vendor-callbacks-with-an/). Plausible.

#### R10. EU Data Act: access by design, Confirmed (law) / Plausible (market)
- **What:**
  - Since 12 Sep 2025, users (owners, renters or lessees) of connected products and related services have a right to the data those products generate, without undue delay and free of charge. Only EU-established users qualify.
  - From **12 Sep 2026**, newly placed products must be designed for **direct** access where relevant and technically feasible (Art. 3(1)). Otherwise access goes through an indirect, request-based route.
  - A user can also have data shared with a third party it chooses (Art. 5).
  - The Commission opened a Data Act legal helpdesk on 16 Dec 2025.
- **URLs:**
  - Regulation (EU) 2023/2854: https://eur-lex.europa.eu/eli/reg/2023/2854/oj
  - https://www.dihk.de/en/data-act-next-level-as-of-12-september-2026-174716
  - https://digital-strategy.ec.europa.eu/en/news/commission-launches-data-act-legal-helpdesk
- **Market evidence:** manufacturer-side request pages and portals exist (for example Honda UK's EU Data Act page, and Proemion's data portal for OEMs). Two searches found **no user-side service or agent** that files and tracks requests for a business across its equipment (unverified).
- **Usable this week:** yes as a legal right. Real data responses depend on each manufacturer, so a demo would simulate the manufacturer side.
- **Newly possible:** a company can legally demand the data from machines, vehicles and devices it uses, and from Sep 2026 new products must be built to make that possible.

### Tier 2: new and useful, but narrower or with caveats

#### R11. On-device model in the browser: Chrome Prompt API stable, Confirmed
- Stable in **Chrome 148** (desktop: Windows, macOS, Linux, Chromebook Plus). It runs **Gemini Nano**, which needs about 22 GB of free disk space and is downloaded on first use. Admins can block it by policy.
- The `chrome://flags/#prompt-api-tool-use` flag lets the on-device model call WebMCP tools.
- URL: https://developer.chrome.com/docs/ai/prompt-api
- **Newly possible:** an agent that reads sensitive company data (HR, health, clients) can run entirely in the employee's browser with zero server inference cost, and nothing leaves the device.

#### R12. Agent payments on card rails, live in Europe (pilots), Plausible
- **Mastercard:** all European issuers are network-enabled for Agent Pay (Mastercard Europe newsroom). Secondary sources date Santander's first live European agent payment to 2 Mar 2026, as a controlled test. Worldline and ING ran a fully EU-orchestrated transaction.
- **Visa:** at the Visa Payments Forum in Paris on 2 Jul 2026, Visa reported live agent transactions with more than 30 European issuers, at merchants including lastminute.com and Frasers (secondary).
- **Visa MCP server:** free in sandbox (https://developer.visa.com/mcp-docs).
- **x402:**
  - The Linux Foundation announced the x402 Foundation on 2 Apr 2026, and it became operational on 14 Jul 2026.
  - x402 V2 (11 Dec 2025) added sessions and multi-chain support.
  - Stripe's separate Machine Payments Protocol (March 2026, settling on Tempo) comes from secondary sources.
- File `07` has the volume caveats: filtered x402 volume is about $1.6M per 30 days.
- **Newly possible:** an agent can pay a real European merchant with a passkey-confirmed, network-tokenised card. Volume is still pilot-scale.

#### R13. Telco network APIs (GSMA Open Gateway / CAMARA via Telefónica), Plausible
- In Spain, KYC Match is listed at v0.2.0 and SIM Swap at v1.0.0, alongside Number Verification. A Scam Signal API is "under review" in Spain.
- A free sandbox is available through the developer hub. Production goes through channel partners.
- URLs:
  - https://opengateway.telefonica.com/en/apis/kyc-match
  - https://developers.opengateway.telefonica.com/docs/knowyourcustomer
- The pages are undated, so I could not confirm what changed in 2026.
- **Newly possible:** before acting on a phone-based instruction, an agent can ask the mobile operator whether the number really matches the claimed person or company, or was just SIM-swapped.

#### R14. Agent infrastructure (Cloudflare Agents Week, April 2026), Confirmed
Recap post 20 Apr 2026: https://blog.cloudflare.com/agents-week-in-review

- **Sandboxes GA** (13 Apr 2026): persistent isolated Linux computers for agents.
- **Outbound Workers:** an egress proxy that injects credentials so untrusted code never sees them.
- **Browser Run** (formerly Browser Rendering): Live View, human-in-the-loop takeover, CDP, session recordings, four times the concurrency.
- **Email Service** (public beta): agents send and receive email.
- **Managed OAuth for Access** (RFC 9728): agents act on behalf of users.
- **Agent Memory**, **AI Search**, a **voice pipeline** (experimental), and a **Registrar API** (beta).
- An **Agent Readiness score** for websites.

Also: Vercel Sandbox (GA reported 30 Jan 2026; sources conflict) and Browserbase on the Vercel Marketplace. Pricing was not checked.

**Newly possible:** a student team can give its agent a real computer, a supervised browser with a human-takeover button, and an inbox in an afternoon.

#### R15. Robotics API for agents: Gemini Robotics ER 2, Confirmed
- Announced 30 Jul 2026 (https://blog.google/innovation-and-ai/models-and-research/google-deepmind/gemini-robotics-er-2/).
- Publicly available in the Gemini API and AI Studio. A `gemini-robotics-er-2-streaming-preview` model runs on the Live API for real-time video and audio.
- Developers register low-level controls (VLA models, navigation APIs) as **tools**. ER 1.6 was deprecated on 31 Aug 2026.
- **Newly possible:** a phone camera or a cheap robot arm becomes an agent's "eyes and hands" through ordinary function calling. The obvious retail and warehouse uses probably already exist (Assumed), so this is not a strong first-ever.

#### R16. Agent-readable web preferences, Confirmed (drafts)
- **IETF aipref:** vocab-08 (Sep 2026) and attach-05 (Aug 2026) define `Content-Usage` rules in robots.txt and an HTTP header. They are drafts, with no last call yet.
- **Cloudflare:**
  - Search, Agent and Training controls on every plan, including Free (July 2026).
  - "Disallow AI Training" (15 Sep 2026), which Apple, Google and Microsoft committed to honour.
  - Markdown for Agents.
  - Pay Per Use (beta) and an HTTP 402 Monetization Gateway (closed beta, US only).
- **Newly possible:** a site can state machine-readable terms per use (search, agent or training) that big agents have committed to honour.

### Tier 3: announced or legislated, **not usable this week** (don't build on them; simulate if needed)

| Rail | Status (date) | Label | Why not this week |
|---|---|---|---|
| **EUDI Wallet** | Each member state must offer one by **24 Dec 2026**. **0 certified wallets** as of 14 Oct 2026. No national relying-party register API reachable; no access certificate (WRPAC) obtainable. Spain: draft Royal Decree in public hearing 2–13 Oct 2026, with AEAD as provider; no public sandbox. Sandboxes exist in DK, FR, DE, IT and PL. Germany's wallet ("d-you") is due 2 Jan 2027 | Plausible (trackers) | No production relying-party path. https://eidas-pro.com/blog/eu-27-eudi-wallet-wrpac-status-october-2026 |
| **European Business Wallet** | Council general approach 9 Jun 2026; trilogues pending (procedure 2025/0358/COD) | Plausible | Not adopted. https://eur-lex.europa.eu/procedure/EN/2025_358 |
| **Spain B2B e-invoicing** | RD 238/2026 (BOE 31 Mar 2026). **Orden HAC/1028/2026** (BOE 5 Oct 2026, BOE-A-2026-20587, in force 6 Oct). The AEAT public solution offers web services. Recipients must report **rejection, payment and payment dates** (art. 7.1). Private platforms must send a UBL copy (art. 4.1). The solution opens at least 2 months before first application. Obligation starts about Oct 2027 (turnover above €8M) and about Oct 2028 for the rest | Confirmed (BOE via its open API) / Plausible (deadlines) | No live endpoint or test environment found. From 2027 it becomes a legally mandated stream of B2B **payment-status** data |
| **EU DPP registry (ESPR)** | Implementing Reg. (EU) 2026/1778 in force 6 Aug 2026. Registry opened about 20 Jul 2026 for **enrolment only**; registration of passports from Feb 2027. Battery passport mandatory 18 Feb 2027. Steel delegated act planned Q4 2026; textiles 2027 | Plausible (tracker citing EUR-Lex) | No registration API live. https://www.tracepass.eu/regulatory/delegated-acts |
| **PSD3 / PSR** | Council first-reading positions 29 Oct 2026; Parliament second reading indicatively 14 Dec 2026 | Plausible | Not in force |
| **FiDA (open finance)** | Placed on the Commission's withdrawal list on 4 Nov 2026 (2027 work programme) | Plausible | Likely dead. Agents get only PSD2 payment-account access |
| **eFTI** | Applies in full 9 Jul 2027; authorities' acceptance is voluntary until then | Plausible | Certified platforms only |
| **Spain business register** | Access is fee-based; no free official API; BRIS is not a free developer API; only paid third-party APIs | Plausible | Not an open rail |

### Usable public data (not new, but verified working today)

| API | Test (29 Nov 2026) | Key? |
|---|---|---|
| **REE REData**: real-time Spanish electricity market (PVPC hourly prices etc.) | Returned 28 Nov 2026 hourly prices, last update 27 Nov 20:46 | No key |
| **BOE open data API**: daily gazette summary as JSON | Returned the 5 Oct 2026 summary containing Orden HAC/1028/2026 | No key |
| **INE Tempus API**: Spanish statistics | Responded | No key |
| **Open Data BCN (CKAN)** | Responded; 558 datasets | No key |
| Copernicus Data Space (openEO, Sentinel Hub, STAC, OData, S3) | Docs checked | Free registration with quotas (Assumed) |
| AEMET OpenData, ENTSO-E Transparency | Not tested | Free key or token (Assumed) |

**Government MCP servers:**
- France's data.gouv.fr launched an official MCP server on 25 Feb 2026 (74k datasets, no key; secondary source).
- India's MoSPI launched one on 6 Feb 2026, and the US GPO launched GovInfo MCP in January 2026.
- **Spain has no official one.** Community servers already cover datos.gob.es, INE, AEMET and BOE (Open Data Spain MCP, mcp-ine, aemet-mcp), so wrapping them is not novel.

---

## 3. Ideas for a FIRST-EVER company application

Each idea is scored against the brief: an API model using tools, a real company task, guardrails, an evaluation, buildable by Fri 4 Dec. All "first" claims are **unverified**.

### Idea 1 (top pick): "Proof-of-authority negotiation": a supplier's agent that only accepts commitments it can verify
- **Task:** a small Spanish supplier's agent negotiates price, volume and payment terms with a buyer company's procurement agent, **agent to agent over A2A v1.0**.
- **The new part:**
  - Before relying on any offer, the seller agent verifies the counterparty's **signed Agent Card** and a **mandate credential** (Verifiable Intent Layer 2 / AP2 v0.2 / KYA-OS). The mandate states what the buyer agent may commit to: maximum price, volume, payment-term ceiling, expiry.
  - Offers outside the verified mandate are treated as non-binding and are escalated.
  - The seller's own concessions are bound by **its owner's** signed mandate (price floor, maximum payment days), enforced by a deterministic gate outside the LLM.
  - The final deal is a doubly signed, closed record that both companies can audit.
- **Rails:** A2A v1.0 (12 Mar 2026), AP2 v0.2 (29 Apr 2026), Verifiable Intent draft v0.1 (2026), KYA-OS (Apr 2026), Web Bot Auth draft-01 (29 Oct 2026).
- **Builds on:** the market-gap scan's survivor, the seller-side negotiation agent (`00-synthesis.md`). This adds a genuinely new capability rather than "a better negotiator".
- **Guardrails:**
  - Policy gate on every concession.
  - Counterparty text treated as untrusted.
  - Owner approval card for anything outside the mandate.
  - Mandate expiry and replay checks.
- **Evaluation:**
  - A red-team library of buyer agents that overclaim authority, present forged or expired mandates, inject instructions in offer text, or creep scope (for example 120-day terms).
  - Metrics: unauthorised-commitment acceptance rate **with and without** verification, deal margin against the floor, and escalation rate.
- **Why probably first (unverified):**
  - Mandate and credential work in 2026 targets **checkout and payment**, not negotiation.
  - Salesforce has only *proposed* an "A2A semantic layer" for negotiation.
  - The IETF delegation-receipts draft is an individual proposal.
  - A targeted search found no public demo of two agents negotiating with mutual mandate checks.
- **Risk:** no real issuers exist yet, so the team self-issues test credentials. Say so on stage.

### Idea 2: "Agent counter": a small supplier's website that serves buyer agents through WebMCP
- **Task:** the supplier's site publishes WebMCP tools: `get_catalogue`, `check_stock`, `request_quote`, `propose_terms`, `place_order_draft`. A visiting buyer's browser agent uses typed tools instead of scraping. Behind the tools, the supplier's agent (Claude via API) answers within policy.
- **Owner experience:** anything needing a human wakes the owner through **MCP Events** (webhook into a ChatGPT Work chat, or the team's own client) and shows an **MCP Apps** approval card.
- **Rails:** WebMCP origin trial (Chrome 149, extended to M162, so valid on demo day; Chrome stable is 159), MCP Events (SEP-3415 Final), MCP Apps (Stable), optionally Web Bot Auth for server-side agents.
- **Guardrails:**
  - Tool schemas bound to policy (no price below floor, no order commitment without approval).
  - WebMCP's origin isolation and permissions policy.
  - Every agent call logged through the WebMCP DevTools domain.
- **Evaluation:** an A/B test on the same buyer tasks, with a screen-scraping or computer-use agent against a WebMCP agent. Metrics: task success, steps, latency, tokens, wrong-quote rate, and exposure to a planted prompt injection in page text.
- **Why probably first (unverified):**
  - WebMCP has existed only as a Chrome origin trial since June 2026, and Gemini in Chrome does not call it yet.
  - A search found no WebMCP B2B quote or ordering case study.
  - Events servers are rare (none public as of 23 Oct 2026, per one developer).
- **Risk:** today almost no buyer agents speak WebMCP. The team must supply the buyer agent (Google's example extension or its own).

### Idea 3: "Data Act rights desk": an agent that claims an SME's machine data
- **Task:** for an SME such as a Barcelona bakery chain (ovens, fridges), a haulier (telematics) or a farm (tractors), the agent:
  - inventories its connected products and classifies each one: placed on the market after 12 Sep 2026 (direct access by design), indirect request route, or out of scope;
  - finds the manufacturer's data channel (the pre-contract information the Act requires);
  - drafts the Art. 4 request, and after owner approval sends it;
  - tracks "without undue delay" deadlines and escalates silence;
  - ingests the returned data and computes something useful (energy per batch, idle time);
  - can trigger Art. 5 sharing to a third party the owner chooses, such as an independent repairer.
- **Rails:** Data Act access-by-design (12 Sep 2026), user rights (since 12 Sep 2025), Cloudflare Email Service or Browser Run for sending requests and filling manufacturer forms with human takeover.
- **Guardrails:**
  - Never sends without approval.
  - Separates personal data under GDPR.
  - Respects trade-secret confidentiality terms.
  - Keeps an evidence log for a complaint to the competent authority.
- **Evaluation:**
  - 40 labelled product scenarios graded on eligibility classification and on the completeness of each request's legal elements.
  - Deadline-tracking accuracy on a simulated set of manufacturer replies.
- **Why probably first (unverified):** two searches found only manufacturer-side portals and law-firm guidance, with no user-side agent or service.
- **Risk:** the manufacturer side must be simulated, and the legal rubric needs a careful source.

### Alternates (weaker on "first-ever")
- **First public-data MCP Events server for Spain:** REE price thresholds, BOE daily dispositions and INE releases, waking an operations agent (for example to shift flexible loads, or to triage a new regulation). The plumbing is new, but the business tasks (demand response, regulatory monitoring) already exist.
- **On-device private agent:** Prompt API plus WebMCP tool use for HR or health data. Google's own example extension already demonstrates the pattern.
- **Telco-verified counterparty checks:** CAMARA KYC Match and SIM Swap inside approval cards. Banks already use SIM-swap checks, and production access goes through channel partners.

### Killed by this scan
- **AI vendor-callback verification for bank-detail changes:** nsKnox AI Agent Caller (1 Jul 2026).
- **Agent-readiness audits of company websites:** Cloudflare Agent Readiness score (April 2026).
- **"MCP wrapper for Spanish open data":** community and commercial servers already exist (Open Data Spain MCP, mcp-ine, aemet-mcp, `com.dato402/spain-eu-data` in the official registry).

---

## 4. Sources (primary first)

- MCP 2026-07-28 changelog: https://modelcontextprotocol.io/specification/2026-07-28/changelog
- MCP draft changelog: https://modelcontextprotocol.io/specification/draft/changelog
- MCP extensions overview: https://modelcontextprotocol.io/extensions/overview
- MCP Events: https://modelcontextprotocol.io/extensions/events/overview ; SEP-3415: https://modelcontextprotocol.io/seps/3415-events-extension
- MCP client matrix: https://modelcontextprotocol.io/extensions/client-matrix
- OpenAI MCP Events guide: https://developers.openai.com/plugins/build/mcp-events
- AI SDK MCP Events write-up (23 Oct 2026): https://azukiazusa.dev/en/blog/ai-sdk-mcp-events
- MCP Registry API: https://registry.modelcontextprotocol.io/v0/servers
- WebMCP: https://developer.chrome.com/docs/ai/webmcp ; https://developer.chrome.com/blog/ai-webmcp-origin-trial ; https://github.com/webmachinelearning/webmcp ; https://chromestatus.com/feature/5117755740913664 ; blink-dev Intent to Experiment: https://groups.google.com/a/chromium.org/g/blink-dev/c/gmYffo5WOE8
- Chrome I/O 2026 recap: https://developer.chrome.com/blog/chrome-at-io26
- Chrome Prompt API: https://developer.chrome.com/docs/ai/prompt-api
- Chrome release data: https://chromiumdash.appspot.com/
- A2A releases: https://github.com/a2aproject/A2A/releases
- Web Bot Auth draft: https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/ ; WG docs: https://datatracker.ietf.org/wg/webbotauth/documents/
- AP2 to FIDO: https://fidoalliance.org/google-donates-agent-payments-protocol-to-fido-alliance/
- Verifiable Intent: https://verifiableintent.dev ; https://github.com/agent-intent/verifiable-intent ; https://developer.mastercard.com/mastercard-agent-pay/documentation/verifiable-intent/
- KYA-OS: https://blog.identity.foundation/kya-os/
- Agent Delegation Receipts draft: https://datatracker.ietf.org/doc/html/draft-nelson-agent-delegation-receipts-10
- Cloudflare agentic web (30 Sep 2026): https://blog.cloudflare.com/agentic-web/ ; Agents Week recap: https://blog.cloudflare.com/agents-week-in-review ; Sandboxes GA: https://blog.cloudflare.com/sandbox-ga
- OpenAI GPT-Live-1: https://openai.com/index/introducing-gpt-live-1-in-the-api/ ; SIP guide: https://developers.openai.com/api/docs/guides/voice-sip ; changelog: https://developers.openai.com/api/docs/changelog
- nsKnox AI Agent Caller: https://www.cfo.com/press-release/20260701-nsknox-launches-ai-agent-caller-replacing-manual-vendor-callbacks-with-an/
- Gemini Robotics ER 2: https://blog.google/innovation-and-ai/models-and-research/google-deepmind/gemini-robotics-er-2/
- IETF aipref: https://www.ietf.org/ietf-ftp/internet-drafts/draft-ietf-aipref-vocab-08.html ; https://www.ietf.org/archive/id/draft-ietf-aipref-attach-05.html
- Mastercard Europe agentic commerce: https://www.mastercard.com/news/europe/en/perspectives/en/2026/europe-is-building-the-foundations-for-trusted-agentic-commerce/
- Visa MCP docs: https://developer.visa.com/mcp-docs
- x402 Foundation: https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications ; x402 V2: https://www.x402.org/writing/x402-v2-launch
- Telefónica Open Gateway: https://opengateway.telefonica.com/en/apis/kyc-match ; https://developers.opengateway.telefonica.com/docs/knowyourcustomer
- Data Act: https://eur-lex.europa.eu/eli/reg/2023/2854/oj ; https://www.dihk.de/en/data-act-next-level-as-of-12-september-2026-174716 ; https://digital-strategy.ec.europa.eu/en/news/commission-launches-data-act-legal-helpdesk
- Orden HAC/1028/2026: https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-20587 ; RD 238/2026 summary: https://www.cuatrecasas.com/es/spain/fiscalidad/art/reglamento-facturacion-electronica-obligatorio-operaciones
- EUDI status: https://eidas-pro.com/blog/eu-27-eudi-wallet-wrpac-status-october-2026 ; https://www.eideasy.com/blog/eu-digital-identity-wallets-october-2026
- European Business Wallet procedure: https://eur-lex.europa.eu/procedure/EN/2025_358
- DPP tracker: https://www.tracepass.eu/regulatory/delegated-acts
- FiDA / PSD3: https://www.fintechweekly.com/magazine/articles/fida-withdrawal-open-finance-europe-2026 ; https://crassula.io/guides/licenses/psd3-psr/
- eFTI: https://transport.ec.europa.eu/transport-themes/logistics-and-multimodal-transport/efti-regulation_en
- Government MCP servers: https://rits.shanghai.nyu.edu/ai/france-opens-74000-public-datasets-to-ai-agents-via-official-mcp-server/ ; https://www.govinfo.gov/features/mcp-public-preview
- Spanish APIs tested: https://apidatos.ree.es ; https://www.boe.es/datosabiertos/ ; https://servicios.ine.es/wstempus/ ; https://opendata-ajuntament.barcelona.cat/data/api/3/
- Copernicus Data Space APIs: https://documentation.dataspace.copernicus.eu/APIs.html
