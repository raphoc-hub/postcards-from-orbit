---
name: security-status
description: Summarise the company's current security posture from Vigía's register (open exploited flaws, plans awaiting approval, held or blocked payments, spend). Use when asked "what's our status", "what's open", or before a demo.
---
Use the `vigia-register` MCP server (see `.mcp.json`): call `security_state`, then `list_findings` with `exploitedOnly: true` if detail is needed. Report in this order:
1. Open actively exploited flaws by priority, with the system, now → fix version, and plan status.
2. Payments held or blocked today and why.
3. Decisions waiting for a human.
4. API spend against the EUR 10 budget.
Never print bank details or email addresses in full.
