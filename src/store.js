// Tiny JSON store. The MCP ledger server is the ONLY writer of ledger.json and
// events.jsonl; the dashboard only appends to decisions.jsonl and class.json, and
// writes control.json (kill switch). One writer per file keeps it safe.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR, CONFIG } from "./config.js";

export const FILES = {
  ledger: path.join(DATA_DIR, "ledger.json"),
  events: path.join(DATA_DIR, "events.jsonl"),
  decisions: path.join(DATA_DIR, "decisions.jsonl"),
  control: path.join(DATA_DIR, "control.json"),
  classroom: path.join(DATA_DIR, "class.json"),
  heartbeat: path.join(DATA_DIR, "heartbeat.json"), // written by the runner only
  inboundState: path.join(DATA_DIR, "inbound-state.json"), // written by the runner only
  simInbox: path.join(DATA_DIR, "sim-inbox.jsonl"), // appended by the dashboard (dry runs only)
  classInbox: path.join(DATA_DIR, "class-inbox.jsonl"), // appended by the dashboard (class attack game, any mode)
  requests: path.join(DATA_DIR, "requests.json"), // dashboard asks the runner for a scan or briefing now
  mailDir: path.join(DATA_DIR, "mail"), // full inbound texts, local only, never public
  // The dashboard's own files (it never writes the ledger):
  dashboardEvents: path.join(DATA_DIR, "dashboard-events.jsonl"), // class matches, live negotiation turns
  dashboardCosts: path.join(DATA_DIR, "dashboard-costs.json"), // API spend of class mode
  negotiations: path.join(DATA_DIR, "negotiations.json"),
  adminToken: path.join(DATA_DIR, "admin-token.txt"),
  // Rival
  rival: path.join(DATA_DIR, "rival.json"), // written by the Rival register only
  rivalsDir: path.join(DATA_DIR, "rivals"), // built rival products, written by the builder sandbox only
  rivalCorpus: path.join(DATA_DIR, "rival-target-corpus.txt"), // the target's own public text (copy guard), runner only
  rivalMetrics: path.join(DATA_DIR, "rival-metrics.jsonl"), // visits, sign-ups, pre-orders: dashboard only
  rivalSignups: path.join(DATA_DIR, "rival-signups.jsonl"), // emails (local only, deleted after the course): dashboard only
  rivalVotes: path.join(DATA_DIR, "rival-votes.jsonl"), // class blind test: dashboard only
};

export function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function emptyLedger() {
  return {
    schema: 3,
    createdAt: new Date().toISOString(),
    findings: [], // vulnerability findings (patch gap)
    plans: [], // remediation plans waiting for / after approval
    paymentChecks: [], // accounts-payable fraud checks
    approvals: [],
    messages: [], // inbound AP emails and internal alerts
    briefings: [],
    scans: [],
    fixedKeys: [],
    memos: [],
    costs: { usd: 0, calls: 0, searches: 0, byModel: {}, byDay: {}, byAgent: {}, byTask: {} },
    counters: {},
  };
}

export function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

// Write atomically: a crash mid-write never leaves a half-written file.
export function writeJSON(file, value) {
  ensureDataDir();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(tmp, file);
}

export function appendJSONL(file, value) {
  ensureDataDir();
  fs.appendFileSync(file, JSON.stringify(value) + "\n");
}

export function readJSONL(file) {
  try {
    return fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export const id = (prefix) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;

export function readLedger() {
  const base = emptyLedger();
  const l = readJSON(FILES.ledger, null);
  if (!l) return base;
  for (const k of Object.keys(base)) if (l[k] === undefined) l[k] = base[k];
  for (const k of Object.keys(base.costs)) if (l.costs[k] === undefined) l.costs[k] = base.costs[k];
  return l;
}

// All API spend on this key: the founder's (ledger) plus class mode (dashboard).
export function readSpend(day) {
  const l = readLedger();
  const d = readJSON(FILES.dashboardCosts, { usd: 0, byDay: {} });
  const r = readJSON(FILES.rival, { costs: { usd: 0, byDay: {} } }).costs || { usd: 0, byDay: {} };
  return {
    total: (l.costs?.usd || 0) + (d.usd || 0) + (r.usd || 0),
    today: (l.costs?.byDay?.[day] || 0) + (d.byDay?.[day] || 0) + (r.byDay?.[day] || 0),
    founder: l.costs?.usd || 0,
    classMode: d.usd || 0,
    rival: r.usd || 0,
  };
}

export function readControl() {
  return readJSON(FILES.control, { killed: false, note: "" });
}

// Latest human decision per approval id (approve / reject / payment confirmations).
export function latestDecisions() {
  const map = new Map();
  for (const d of readJSONL(FILES.decisions)) map.set(d.approvalId || d.key, d);
  return map;
}
