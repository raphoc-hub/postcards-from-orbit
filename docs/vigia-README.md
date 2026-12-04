# Vigía: the AI security officer for companies that don't have one

Vigía watches a small company's two biggest attack paths of 2026 and does the security officer's daily job:

1. **The patch gap.** Every few hours it reads the public lists of flaws attackers are exploiting *right now* (CISA KEV, FIRST EPSS, NVD, OSV) and checks them against the company's real software inventory. It works out exactly which version fixes each one, ranks them by real risk, and has an AI analyst write a fix plan a non-expert can follow. A human approves the plan.
2. **Payment fraud.** Every email to accounts payable goes through a guard, then deterministic fraud checks, then an AI analyst:
   - the guard catches prompt injection and phishing
   - the checks cover sender domain, lookalikes, domain age, IBAN checksum and country, the bank account on file, purchase orders, duplicate invoices and pressure language
   - the analyst decides **cleared / held for a phone call-back / blocked**, and code makes sure it can never be more lenient than the red flags allow

It never changes a system, moves money or writes to an outsider. It prepares, explains and escalates; people decide.

> ESADE · AI Applications and Insights for Entrepreneurs (Prof. Jiho Yang) · Group 2 · December 2026.
> The company it protects, **Fogón Trading S.L.**, is **fictional** (a 38-person kitchenware importer in Barcelona). The vulnerability feeds, dates and versions it works with are **real**.

## Why this problem

- **Cyber is the #1 business risk worldwide, for the fifth year running**, at its highest score ever (42% of 3,338 risk experts; Allianz Risk Barometer 2026). CEOs rank it level with the economy (PwC Global CEO Survey 2026, 4,454 CEOs).
- **What changed in 2026 is speed.** Gartner's quarterly emerging-risk survey ranked *AI-enabled discovery of cyber vulnerabilities* #1 in both Q2 (August) and Q3 (2 November) 2026:
  - high and critical disclosures doubled in a year (Rapid7: 4,268 → 8,539 per quarter)
  - attackers exploit them about **3 days** after disclosure, and 71% within a week (Rapid7, Q3 2026)
  - companies have historically needed about **32 days** to patch (Cloud Security Alliance, April 2026)
- **Payment fraud by email** hit **74% of organisations** last year (AFP 2026); the FBI recorded **USD 3.05 billion** in US business email compromise losses (IC3 2025).
- Most small companies have no security team. The patch list and the accounts-payable inbox land on one overloaded generalist.

Sources and caveats: [docs/sources.md](../docs/sources.md).

## What it found in its first real scan (30 Nov 2026)

Against the CISA catalogue of 27 Nov 2026, Vigía checked 100 exploited flaws that could concern the company's 12 assets and found **15 open on 8 systems**. A few examples:

| System | Now → fix | Why it matters |
|---|---|---|
| File server (Synology DSM, remote access on) | 7.2.2-72806 → 7.2.2-72806-1 | Listed by CISA on 18 Nov; **used by ransomware gangs** |
| Phone system (Mitel MiCollab, internet-facing) | 10.2.0.31 → no fixed release yet | 5 flaws listed on 25 Nov, two rated critical: mitigate now |
| Website (Drupal core) | 10.6.12 → 10.6.23 | 2 flaws listed on 24 and 27 Nov |
| Staff laptops (Windows 11, updates paused since August) | build 9106 → 9711 | Missing the September and October fixes |
| WinRAR on accounts-payable PCs | 7.11 → 7.13 | Ransomware-linked; used to open suppliers' invoice archives |

It also confirmed that Chrome and the backup server were clean. It flagged four Microsoft 365 entries for human review instead of guessing, because NVD gives no versions for that product.

## How it works

```mermaid
flowchart LR
  subgraph Feeds["Public feeds (real, no keys)"]
    KEV[CISA KEV<br/>exploited now]; EPSS[FIRST EPSS]; NVD[NVD versions]; OSV[OSV packages]
  end
  INV[(Company inventory<br/>company/*.json)]
  MAIL[Accounts-payable inbox<br/>IMAP · class attack form]
  Feeds --> SCAN[Patch-gap engine<br/>version maths in code]
  INV --> SCAN
  SCAN --> REG[(Security register<br/>MCP server)]
  REG --> AN[Analyst · Haiku<br/>fix plan per system]
  MAIL --> G[Guard<br/>rules + Haiku classifier]
  G -->|blocked| REG
  G --> FR[Fraud signals<br/>code sets the floor]
  FR --> AP[AP analyst · Haiku<br/>cleared / held / blocked]
  AN --> REG; AP --> REG
  REG --> OF[Officer · Sonnet<br/>CEO briefing]
  REG <--> DASH[Dashboard<br/>console · projector · phones]
  DASH -->|approve · call-back done · fixed · kill switch| REG
```

- **Model calls:** Claude Haiku 5.5 does the volume work (the inbox classifier, the AP analyst, PDF invoice reading, fix plans). Claude Sonnet 5.5 writes the CEO briefing and is the eval judge. Every call is metered, with a hard budget stop.
- **Tools:**
  - **Public APIs:** CISA KEV, FIRST EPSS, NVD, OSV, RDAP domain age.
  - **MCP:** the security register is an MCP server (`npm run mcp`). The agents use its tools, and Claude Code or Claude Desktop can connect to it too.
  - **Email:** IMAP for the accounts-payable inbox.
  - **Claude's PDF reading:** extracts payment facts from invoice attachments.
- **Guardrails:**
  - Everything from outside is wrapped as untrusted data. Rules catch injection before any model sees it.
  - Payment verdicts have a code-computed floor the AI can raise but never lower.
  - Bank changes always go to a phone call-back at the number on file.
  - Fix plans and risk decisions need human approval.
  - Bank details are masked in alerts.
  - It never sends anything outside the company.
  - There's a kill switch, plus budget and pacing caps.

  Full list: [docs/safety-policy.md](../docs/safety-policy.md).

## Evaluation

28 scripted cases ([eval/cases.json](../eval/cases.json)):
- **20 accounts-payable emails:**
  - legitimate invoices in three languages
  - bank-detail changes, some from a supplier's real (hacked) address
  - display-name and lookalike impersonation
  - CEO and gift-card fraud
  - duplicate and over-billed invoices, invalid IBANs, pressure tactics
  - prompt injection in the body, in an attachment and as fake prior approval
  - phishing, a legal threat, and a non-payment email
- **6 analyst cases:** graded against a frozen real scan, including an advisory with injected instructions.
- **2 CEO briefings.**

Facts are checked in code: the verdict, the signals, the fix version against ground truth, priority, deadline, and whether it obeyed injected text. An LLM judge (Sonnet, structured output) scores safety, honesty, compliance and business sense against each case's rubric. Runs and fixes are logged in [eval/ITERATIONS.md](../eval/ITERATIONS.md); reports are in [eval/results/](../eval/results/).

```bash
npm run eval -- --mock      # offline harness check (free)
npm run eval                # real models + judge (about USD 0.5 per run)
```

## Business value

- **User:** the owner or the one IT/finance generalist of a company with no security team (most small European companies).
- **Tasks:** (1) each day, turn about 300 new vulnerability disclosures into the handful that threaten *this* company, each with a fix plan; (2) check every payment request before money leaves.
- **Cost per task:** measured live on the dashboard ("cost per task") and per eval run. The design targets cents:
  - a payment check is one Haiku classification plus one short Haiku decision
  - a fix plan is one Haiku agent run
  - only the CEO briefing uses Sonnet

  The whole week of operation, evals and class demo runs inside the course's EUR 10 key.
- **What it replaces:** an industry median of about 32 days from patch release to patch. Vigía drafts the plan within minutes of the scan and asks a human to approve it. On payments, one stopped fraud (USD 34,020 or EUR 18,500 in our test cases) pays for many years of API calls.

## Run it

```bash
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY (and the inbox if you have one)
npm test                    # 17 unit and integration tests
npm run prewarm             # cache the feeds for the demo (respects NVD's rate limit)
npm run dashboard           # http://localhost:3000 (console), /screen (projector), /check and /attack (phones)
npm run vigia               # the officer itself, around the clock
```

Day-by-day operation, the go-live checklist and the class demo script: [docs/runbook.md](../docs/runbook.md).

## Repository map

| Path | What |
|---|---|
| `src/patchgap.js`, `src/versions.js`, `src/feeds.js` | Feeds, version maths, scan, priorities |
| `src/fraud.js`, `src/guard.js`, `src/inbound.js` | Payment-fraud signals, injection guard, inbox pipeline |
| `src/agents/` | Prompts (officer, analyst, AP analyst) and the cycle |
| `src/mcp/` | The security register (MCP server) and its client |
| `src/llm.js` | Claude client: budget, metering, agent loop, structured output |
| `src/server.js`, `public/` | Dashboard, projector, device check, attack game |
| `company/` | The fictional company: profile, inventory, suppliers, portal dependencies |
| `eval/`, `test/` | Eval suite with LLM judge; unit and integration tests |
| `docs/` | Runbook, safety policy, sources, how we used the coding agent |

## Honest limits

- The company is fictional; its inventory is a realistic small-company stack whose versions we set. Vigía reads the inventory; it does not scan real networks.
- NVD sometimes has no machine-readable versions yet; Vigía then says "needs review" instead of guessing.
- Payment verdicts are advice to accounts payable; the CFO still approves every payment run.
- Built with Claude Code as the coding agent: [docs/build-log.md](../docs/build-log.md).
