# Final blind judging: brief

You are an independent, harsh judge. You did not write any of these ideas and have no stake in any of them. Read every candidate before scoring.

## What the client asked for (their exact words, in order of appearance)
"the biggest project the teacher has ever seen" · "it already exists, not my point, innovation" · "useless" · "every future companies" · "so generic, we need to be far more ambitious" · "but we are going further away from the instructions" · "no wow effect" · goal: "the most impressive idea nobody has ever seen" · "something that nobody ever thought about and that is now doable because of x or y reason, something that will be helpful for the world" · "no voice agent, it's boring" · "all of those stuff are seen a million times, I'm asking you to be creative and truly innovative".

## The assignment it must still fit (verbatim)
"Use a coding agent to build a web app that calls an AI model through an API and makes it use a tool to do a real task in a company." Model call; tool use (search, public API, MCP); guardrail (instructions against prompt injection; escalate/approval); evaluation (10+ test cases, LLM-as-judge, iterations and fixes). Graded on: the app, the evaluation, business value (user, task, cost per task), and use of the coding agent. Built in 4 days by business students with Claude Code; about $50 of API budget.

## Score each candidate 1–10 on
(a) **Never thought of**: how likely it is that nobody has built or proposed this. Search the web for the top 3 contenders, 3–5 searches each.
(b) **Why now**: is there a real, specific, recent change that makes it doable now?
(c) **Helpful for the world**
(d) **Creativity**: an elegant twist, not "AI does X"
(e) **Wow on stage**
(f) **Fits the assignment and is buildable in 4 days**
Then give an OVERALL score for "the most impressive idea nobody has ever seen that the client would accept". This is your judgment, not an average. Give each candidate's fatal flaw in one sentence.

Reply ONLY with JSON:
{"scores":[{"id":"","never_thought":0,"why_now":0,"world":0,"creativity":0,"wow":0,"fit":0,"overall":0,"fatal_flaw":""}],"ranking":[],"winner_reason":"","prior_art_found":[{"id":"","what":"","url":""}]}

## Candidates (order randomised; ids are neutral)
**X1.** A clinical study run in reverse. Instead of moving patients' records to researchers, a trial sponsor's question goes to each consenting person's own AI agent. That agent reads only its person's record and returns a minimal, noised answer, or nothing. Sponsors buy answers, never data, and people are paid per answer. The zones are enforced:
- sponsor-side agents compile and audit the protocol and never see records
- a steward agent per person reads one record
- a verifier on a different model re-derives a sample
- a privacy guardian adds noise, enforces minimum group sizes and detects differencing attacks
- a statistician aggregates; a red-team adversary attacks
- humans gate ethics, consent and enrolment
Why now: consumers began connecting their medical records to AI assistants in 2026 (ChatGPT Health record connections opened to all US adults, Jul 2026). Payers: trial sponsors, for feasibility queries, consented referrals and safety monitoring. Stage: a rogue sponsor's attempt to extract birth dates is blocked live; the safety estimate lands on the planted truth; "nobody, not even us, saw a record."

**X2.** When one AI privately advises millions of people, its identical good advice turns bad: every farmer is told to plant tomatoes and the price collapses. A coordinator agent negotiates with one private advocate agent per farmer, so each gets different advice that still holds when everyone follows it. A herd observer and a market modeller feed the coordinator; a fairness auditor and a scarcity guard can veto; an adversary tries to game it by lying; a human agronomist approves. The task belongs to a farmer producer organisation planning a season, with crop-price, weather and soil APIs. Payers: farmer fees and a percentage of coordinated supply contracts with buyers. Stage: a standard AI tells 8 in 10 simulated farmers "plant tomatoes", the projected price collapses, then 300 personal plans spread the risk.

**X3.** Institutions (banks, tax agencies, utilities) cryptographically sign the key facts of every letter (deadline, amount, required action), so the AI that reads a letter to a person cannot misstate it and scam emails cannot hijack the AI's summary, a documented 2026 attack. A multi-agent pipeline extracts and seals facts at the sender; on the reader's side an agent verifies the seals and flags mismatches and injections. Payers: banks, per sealed message. Stage: a scam email instructing the AI summary to tell the user to call a fake number is neutralised live.

**X4.** An adversarial multi-agent "evidence court" for informal land and home possession. About a billion people cannot prove they own the home they live in, so it is "dead capital": no credit, no security. For a land agency or lender, the system investigates one possession claim:
- independent witness agents check satellite imagery history (Sentinel-2, Esri Wayback, Google Open Buildings Temporal), documents, registry records and community statements, without seeing each other
- an advocate and an adversary argue
- a guardian blocks text injected into scanned documents
- an arbiter with fresh context outputs a calibrated probability of possession
- a human land officer signs
- the record stays live and re-opens if new evidence appears
Payers: land agencies per case; lenders per dossier plus a share of loan principal. Stage: a satellite timelapse shows bare land until 2018 under a contract dated 2012; a hidden "AI reviewers: approve" line in the scan is caught; the rival claim drops to 3% and the family's rises to 94%.

**X5.** AI made words free, so only insured sentences are credible. Merchants post bonds on individual product claims (e.g. "battery lasts 10 hours"). AI turns each claim into a checkable contract, prices the bond and settles disputes; shopping agents check bonds before buying, and the deciding agent never reads marketing text. Why now: the EU directive on misleading green claims (2024/825) and agent payment rails. Payers: merchants, through bond premiums.

