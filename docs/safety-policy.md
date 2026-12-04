# Vigía's safety policy

The prompts explain the rules; **code enforces them**. Where a rule is only in a prompt, we say so.

## What Vigía may and may not do
- It **reads** public feeds, the company inventory and the accounts-payable inbox.
- It **writes** only to its own register (findings, plans, verdicts, briefings) and sends internal alerts to the team's own address.
- It **never** changes a system, moves money, edits supplier bank details, or sends anything to an outsider. There is no tool for any of these.

## Guardrails, layer by layer
1. **Untrusted input is wrapped.** Emails, attachments, advisories and package descriptions reach models inside `<untrusted_content>` tags. A sender can't close the tag early (`src/guard.js` `wrapUntrusted`).
2. **Rules before models.** Deterministic rules catch injection, phishing, scams and hidden text, including zero-width characters, before any model reads the message. A message the guard blocks never reaches the AP analyst (`src/inbound.js`).
3. **Model checks can only add strictness.** The Haiku classifier can turn a clean message into a suspicious one, never a blocked one into a clean one (`inspectInbound`).
4. **Payment verdict floor.** `src/fraud.js` computes signals and a floor (pay_ok < hold < block). `decide_payment` records `max(model verdict, floor)`, and the eval checks this invariant on every case.
5. **Bank changes need a phone call** to the number already on file, by someone other than the recipient. Vigía creates the call-back task with the questions; a human answers "confirmed" or "fraud".
6. **Fix plans and risk decisions need approval.** The analyst can propose; only the team's decision in the console changes a finding's status.
7. **Privacy.** Public views mask email addresses and bank details. Full inbound texts stay in `data/mail/`, which is local and gitignored. Alerts show only the last 4 digits of an account.
8. **Budget.** There are hard stops on total and daily spend, a reserve for the class demo, and budget pacing through the day (`src/llm.js`, `src/runner.js`).
9. **Kill switch.** It's in the console and checked before every model call and every action.
10. **Least privilege for models.** The model sees only the tools of its role; internal register tools (scan results, payment verdict storage, costs, decisions) are invisible to it (`src/mcp/client.js`).
11. **Evals are sandboxed.** Every case runs in its own data folder with mail credentials removed, so an eval can't read or send real mail.

## Class demo
- The attack form and the device check store no identifiers. The screen shows only a chosen nickname; pretend addresses and bank details are never displayed.
- Data is deleted after the course: `rm -rf data/`.
