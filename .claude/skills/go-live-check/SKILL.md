---
name: go-live-check
description: Pre-flight checklist before running Postcards from Orbit with real models or showing it in class (see docs/orbit-runbook.md). Use when asked "are we ready", "go live", or before the presentation. The earlier builds keep their own lines at the end.
---
Check and report pass or fail for each item. Never print a secret.

1. `npm run orbit:preflight`: tests, offline evaluation, live public services, the 18 hand-labelled roofs, then the names of the settings in `.env`. Every line should say `ok`. Its last line is either "Ready" or "The one thing left: paste the key into .env".
2. The key: presence only, never its value. `grep -cE '^ANTHROPIC_API_KEY=.+' .env` prints 1 when it is there. Only the person who holds the key pastes it.
3. `ADMIN_TOKEN` is set to a long random string for anything shown outside this laptop (`demo-admin-token` is a local test value only).
4. No `MOCK_LLM=1` line in `.env` for a real run, and `ORBIT_REGIONS` empty (Catalonia, the tested path).
5. The cache is warm: `npm run orbit:smoke` ran today, so the explorer's first step takes under a second instead of about 90.
6. The screens answer: `/orbit`, `/cards`, `/`, `/roof/<id>`, `/visit`. For class, the rehearsal is `/orbit?demo=1`, and `PUBLIC_DASHBOARD_URL` points to the public address if the card's code must open from a phone.
7. The kill switch is off and the runner heartbeat is fresh (use the orbit-status skill).
8. Budget left against `BUDGET_USD`, `RESERVE_USD` kept back for the live demo, `DAILY_BUDGET_USD` (runbook section 2).
9. For the presentation: `presentation/deck/index.html` opens from the disk and the film plays on sheet 4 (`presentation/media/postcards-from-orbit-film.mp4` must be present; it is not in git).

The earlier builds, only if they are shown: Rival needs `npm run prewarm` today, `npm run eval -- --mock` green and `/screen`, `/check`, `/attack` reachable; Vigía has `npm run vigia:*`.
