---
name: go-live-check
description: Pre-flight checklist before running the project live or demoing it in class (Rival by default; see docs/runbook.md). Use when asked "are we ready", "go live", or before the presentation.
---
Check and report pass/fail for each item:
1. `npm test` is green.
2. `.env` has ANTHROPIC_API_KEY set (check presence only; never print it) and ADMIN_TOKEN set.
3. The inbox: AP_EMAIL, EMAIL_USER and EMAIL_APP_PASSWORD present, or a deliberate choice to use the simulated inbox.
4. Feed cache warm: `npm run prewarm` ran today (data/cache has kev.json under 6 hours old).
5. `npm run eval -- --mock` passes; the last real eval report is in eval/results/latest.md.
6. Dashboard reachable at /screen, /check and /attack; for class, PUBLIC_DASHBOARD_URL points to the tunnel.
7. Kill switch is off (data/control.json) and the runner heartbeat is fresh.
8. Budget left: spend against BUDGET_USD in the console.
