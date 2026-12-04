# Rival runbook

## Before the clock starts (Mon 30 Nov – Tue 1 Dec morning)
1. `npm install`, then `npm test` (24 green) and `npm run eval -- --mock`.
2. `.env`: paste `ANTHROPIC_API_KEY` (only you handle it) and set `ADMIN_TOKEN` to a long random string.
3. Public access: run `cloudflared tunnel --url http://localhost:3000` (free, no account), put the https URL in `PUBLIC_DASHBOARD_URL`, and restart the dashboard. Keep the laptop awake (`caffeinate -dimsu`).
4. First real eval: `npm run eval -- --label "iteration 1"` (about USD 1). Fix, re-run the failing cases, and log each run in `eval/ITERATIONS.md`.

## The campaign (Tue → Thu)
- Terminal 1: `npm run dashboard`. Terminal 2: `npm run rival`.
- **Pick the target:** the scout proposes 4–6 candidates in the console. Pick one; the 72-hour clock starts.
- Recon, strategy and build run on their own (about 30–60 minutes). Preview the rival with "preview the rival" in the console.
- **Approve the launch** in the console. The rival goes live at `/r/<slug>/` on the public URL.
- **Market test:** approve the message variants, then post them or run them as ads (up to EUR 50, from your own account). Every link carries `?utm_source=<channel>`, so the numbers split by channel.
- Optional: set `PAYMENT_LINK` and approve "payment link" to open pre-orders.
- Thursday evening: "Write the report now". Approve the email draft, then **a teammate sends it to the target company** from their own address.

## Friday demo (3 min)
1. The war room (`/screen`) on the projector: pain map, the rival live, real demand, the clock.
2. "Scan and vote": the room votes A or B on `/vote`. Watch the bar move.
3. **Reveal** in the console: the labels flip to name the AI's rival.
4. The close: real sign-ups, the cost, the target's reply if any, and "every company will face this; Rival lets you face it first".

## Safety switches
- **Kill switch:** in the console; stops before the next step.
- **Budget:** hard stops at BUDGET_USD / DAILY_BUDGET_USD.
- **After the course:** delete `data/` (sign-up emails live only there).
