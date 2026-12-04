// All settings in one place. Everything can be overridden from .env.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { limit } from "./settings.js";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
export const SITE_DIR = process.env.SITE_DIR ? path.resolve(process.env.SITE_DIR) : path.join(ROOT, "site");

const num = (v, d) => (v === undefined || v === "" ? d : Number(v));
const bool = (v, d) => (v === undefined || v === "" ? d : ["1", "true", "yes", "on"].includes(String(v).toLowerCase()));

export const CONFIG = {
  mission:
    process.env.MISSION ||
    "Be the security officer of a company that has none: close the patch gap on actively exploited flaws before attackers use them, and stop payment fraud before money leaves.",

  // Models. The teacher's key holds EUR 10: volume work (inbox, fix plans) runs on
  // Haiku; only the officer's briefing, the eval judge and class mode use Sonnet.
  models: {
    officer: process.env.OFFICER_MODEL || process.env.CEO_MODEL || "claude-sonnet-5-5",
    worker: process.env.WORKER_MODEL || "claude-haiku-5-5",
    guard: process.env.GUARD_MODEL || "claude-haiku-5-5",
    judge: process.env.JUDGE_MODEL || "claude-sonnet-5-5",
    broker: process.env.BROKER_MODEL || "claude-sonnet-5-5",
  },

  // Hard money limits on API spend, in USD (the key is billed in USD; EUR 10 is about USD 10.8).
  // Read on every use: the setup page (/setup) can change them while the system runs (src/settings.js).
  budget: {
    get totalUsd() { return limit("budgetUsd", 9.0); }, // stop for good at this point
    get dailyUsd() { return limit("dailyUsd", 2.2); }, // per calendar day (Europe/Madrid)
    get reserveUsd() { return limit("reserveUsd", 1.0); }, // kept for the live class demo
    keyEur: num(process.env.KEY_BUDGET_EUR, 10), // what the key holds, for display
  },

  // Daily action caps (anti-spam, and the law: see docs/safety-policy.md).
  caps: {
    emailsPerDay: num(process.env.CAP_EMAILS_PER_DAY, 15),
    newContactsPerDay: num(process.env.CAP_NEW_CONTACTS_PER_DAY, 12),
    postsPerDay: num(process.env.CAP_POSTS_PER_DAY, 4),
    searchesPerDay: num(process.env.CAP_SEARCHES_PER_DAY, 40),
    searchesPerTask: num(process.env.CAP_SEARCHES_PER_TASK, 6),
    pagesPerDay: num(process.env.CAP_PAGES_PER_DAY, 6),
    followUpsWithoutReply: num(process.env.CAP_FOLLOW_UPS, 1), // after the first email
    tasksPerCycle: num(process.env.CAP_TASKS_PER_CYCLE, 4),
    plansPerCycle: num(process.env.CAP_PLANS_PER_CYCLE, 3),
    agentStepsPerTask: num(process.env.CAP_AGENT_STEPS, 8),
  },

  // Security doesn't sleep: Vigía runs around the clock inside the live window.
  // Cycles cost nothing unless an email arrives, a scan finds something, or a
  // briefing is due.
  schedule: {
    cycleMinutes: num(process.env.CYCLE_MINUTES, 15),
    scanEveryHours: num(process.env.SCAN_EVERY_HOURS, 3),
    briefEveryHours: num(process.env.BRIEF_EVERY_HOURS, 4),
    kevSince: process.env.KEV_SINCE || "2025-01-01", // exploited flaws listed since this date are checked
    liveStart: process.env.LIVE_START || "2026-11-30T00:00:00+01:00",
    liveEnd: process.env.LIVE_END || "2026-12-05T23:59:00+01:00",
    activeHours: [num(process.env.ACTIVE_FROM_HOUR, 0), num(process.env.ACTIVE_TO_HOUR, 24)],
  },

  // DRY_RUN=1: the simulated inbox is processed and alerts are not emailed. Vigía never
  // writes to outsiders in any mode.
  dryRun: bool(process.env.DRY_RUN, true),
  mockLLM: bool(process.env.MOCK_LLM, false),
  // Server-side fallback retries a policy-declined request on another model. Off by
  // default: it can bill a pricier model, and this budget is EUR 10.
  useFallbacks: bool(process.env.USE_FALLBACKS, false),
  // A second, LLM-based review of every outgoing message (after the code checks).
  outboundReview: bool(process.env.OUTBOUND_REVIEW, true),

  founderName: process.env.AGENT_NAME || "Vigía",

  // Channels (filled in by the team on Monday; never by the agent).
  channels: {
    email: {
      address: process.env.AP_EMAIL || process.env.FOUNDER_EMAIL || "", // the accounts-payable inbox Vigía watches
      smtpHost: process.env.SMTP_HOST || "",
      smtpPort: num(process.env.SMTP_PORT, 465),
      imapHost: process.env.IMAP_HOST || "",
      imapPort: num(process.env.IMAP_PORT, 993),
      user: process.env.EMAIL_USER || "",
      pass: process.env.EMAIL_APP_PASSWORD || "",
    },
    bluesky: {
      handle: process.env.BLUESKY_HANDLE || "",
      appPassword: process.env.BLUESKY_APP_PASSWORD || "",
      service: process.env.BLUESKY_SERVICE || "https://bsky.social",
    },
    alertEmail: process.env.ALERT_EMAIL || "", // the team's own address for internal alerts (optional)
    paymentLink: process.env.PAYMENT_LINK || "",
    publicSiteUrl: (process.env.PUBLIC_SITE_URL || "").replace(/\/$/, ""),
    siteGitPush: bool(process.env.SITE_GIT_PUSH, false), // push site/ to its git remote after each publish
  },

  dashboard: {
    port: num(process.env.PORT, 3000),
    adminToken: process.env.ADMIN_TOKEN || "",
    publicUrl: (process.env.PUBLIC_DASHBOARD_URL || "").replace(/\/$/, ""), // for the class QR code
  },

  timezone: "Europe/Madrid",
  usdPerEur: num(process.env.USD_PER_EUR, 1.08),
};

// List prices per million tokens in USD (Anthropic first-party API, cached 2026-11-03).
// Cache writes are charged at 1.25x input; cache reads per the table.
export const PRICES = {
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01 },
  "claude-sonnet-5-5": { in: 2.0, out: 10.0, cacheRead: 0.1 },
  "claude-opus-5-5": { in: 4.0, out: 20.0, cacheRead: 0.2 },
  "claude-fable-5-2": { in: 8.0, out: 40.0, cacheRead: 0.2 },
};
export const WEB_SEARCH_USD = 0.01; // USD 10 per 1,000 searches

// The sentence that must appear in everything the founder sends or publishes.
export const DISCLOSURE = "I am an autonomous AI agent (an ESADE student project testing AI founders), not a human.";
export const OPT_OUT = "If you'd rather not hear from me again, reply STOP and I will not contact you again.";
// Bluesky posts are capped at 300 characters, so posts carry a shorter tag.
export const POST_DISCLOSURE = "🤖 Autonomous AI agent (ESADE student project).";

export function todayKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: CONFIG.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function localHour(date = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: CONFIG.timezone, hour: "2-digit", hour12: false }).format(date));
}
