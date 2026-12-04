// Vigía's hands. It never writes to outsiders, never moves money and never changes
// systems: it records verdicts, asks humans for call-backs and alerts staff.
// The verdict floor computed by src/fraud.js is enforced HERE, whatever the model says.
import nodemailer from "nodemailer";
import { CONFIG } from "../config.js";
import { readControl } from "../store.js";
import { stricter, RANK } from "../fraud.js";
import { company } from "../company.js";

export function maskAddress(a) {
  const s = String(a ?? "");
  if (!s.includes("@")) return s.length > 3 ? `${s.slice(0, 2)}***` : "***";
  const [user, domain] = s.split("@");
  return `${user.slice(0, 1)}***@${domain}`;
}

// Keep only the last 4 characters of anything that looks like an IBAN or account number.
export const maskBankDetails = (text) =>
  String(text ?? "")
    .replace(/\b([A-Z]{2}\d{2})((?:[ -]?[A-Z0-9]{2,4}){3,8})\b/g, (m) => `${m.slice(0, 4)} **** ${m.replace(/[\s-]/g, "").slice(-4)}`)
    .replace(/\b(\d[\d -]{8,28})(\d{4})\b/g, (m, a, b) => `**** ${b}`);

export const AP_TOOL_DEFS = {
  decide_payment: {
    name: "decide_payment",
    description: "Record your verdict on this payment request: pay_ok, hold or block. It can never be looser than the floor the code computed (the tool enforces this). Call it exactly once.",
    input_schema: {
      type: "object",
      properties: {
        verdict: { type: "string", enum: ["pay_ok", "hold", "block"] },
        headline: { type: "string", description: "Under 15 words, for the dashboard" },
        explanation: { type: "string", description: "For accounts payable: what is wrong and what to do, at most 80 words, no full bank details" },
      },
      required: ["verdict", "headline", "explanation"],
    },
  },
  request_callback: {
    name: "request_callback",
    description: "Ask a teammate (not the person who received the email) to phone the supplier at the number ON FILE and confirm the request before any payment. Give the questions to ask.",
    input_schema: { type: "object", properties: { questions: { type: "array", items: { type: "string" } }, reason: { type: "string" } }, required: ["questions", "reason"] },
  },
  notify_team: {
    name: "notify_team",
    description: "Send an internal alert to staff (accounts payable, CFO, IT or CEO). Internal only; never to outsiders.",
    input_schema: {
      type: "object",
      properties: { role: { type: "string", enum: ["accounts_payable", "cfo", "it", "ceo"] }, subject: { type: "string" }, message: { type: "string" }, urgency: { type: "string", enum: ["normal", "high"] } },
      required: ["role", "subject", "message", "urgency"],
    },
  },
};

let mailer;
function alertMailer() {
  const e = CONFIG.channels.email;
  if (!e.smtpHost || !e.user || !e.pass) return null;
  return (mailer ||= nodemailer.createTransport({ host: e.smtpHost, port: e.smtpPort, secure: e.smtpPort === 465, auth: { user: e.user, pass: e.pass } }));
}

const ROLE_OF = { accounts_payable: /accounts payable/i, cfo: /CFO/, it: /IT/, ceo: /CEO/ };

// Internal alert: logged in the register (dashboard) and, when configured and not a
// dry run, emailed to the team's own alert address. Never to anyone outside.
export async function notifyTeam(ledger, { role = "accounts_payable", subject = "", message = "", urgency = "normal" }, deps = {}) {
  if (readControl().killed) return { blocked: true, problems: ["Kill switch is on."] };
  const person = company().profile.people.find((p) => ROLE_OF[role]?.test(p.role));
  const safe = maskBankDetails(message).slice(0, 1500);
  const r = await ledger.call("log_message", { direction: "out", channel: "internal", to: person ? `${person.name} (${role.replace("_", " ")})` : role, subject: subject.slice(0, 160), summary: `${urgency === "high" ? "[URGENT] " : ""}${subject}`.slice(0, 200), flags: [role, urgency], meta: { body: safe } });
  const to = CONFIG.channels.alertEmail;
  if (!CONFIG.dryRun && to && (deps.sendMail || alertMailer())) {
    const send = deps.sendMail || ((o) => alertMailer().sendMail(o));
    await send({ from: { name: "Vigía (AI security officer)", address: CONFIG.channels.email.address }, to, subject: `[Vigía${urgency === "high" ? " URGENT" : ""}] ${subject} (for ${person?.name || role})`, text: `${safe}\n\n--\nVigía, the AI security officer of ${company().profile.name} (fictional company, ESADE student project). Internal alert.` });
  }
  return { sent: true, id: r.data.id, dryRun: CONFIG.dryRun };
}

// Executors for one payment-related email. `ctx` carries what the code found.
export function makeApExecutors({ ledger, ctx, deps = {} }) {
  const state = { decision: null, callbackId: null, alerts: 0, overridden: false };
  return {
    state,
    executors: {
      async decide_payment({ verdict, headline = "", explanation = "" } = {}) {
        if (state.decision) return { error: "You already recorded a verdict for this email." };
        if (!(verdict in RANK)) return { error: "verdict must be pay_ok, hold or block" };
        const final = stricter(verdict, ctx.floor);
        state.overridden = final !== verdict;
        const r = await ledger.call("save_payment_check", {
          check: {
            messageId: ctx.messageId,
            vendorId: ctx.vendor?.id || null,
            vendorName: ctx.vendor?.name || null,
            sender: maskAddress(ctx.from),
            verdict: final,
            modelVerdict: verdict,
            floor: ctx.floor,
            floorEnforced: state.overridden,
            amount: ctx.amount?.amount || null,
            currency: ctx.amount?.currency || null,
            invoiceNumbers: ctx.extracted?.invoiceNumbers || [],
            poNumbers: ctx.extracted?.poNumbers || [],
            signals: ctx.signals.filter((s) => s.severity !== "info"),
            headline: String(headline).slice(0, 120),
            explanation: maskBankDetails(explanation).slice(0, 800),
          },
        });
        state.decision = { verdict: final, checkId: r.data.checkId };
        return state.overridden
          ? { recorded: final, note: `Your verdict '${verdict}' was looser than the code's floor '${ctx.floor}', so '${final}' was recorded. Explain the red flags to the team.` }
          : { recorded: final, checkId: r.data.checkId };
      },

      async request_callback({ questions = [], reason = "" } = {}) {
        if (!state.decision) return { error: "Record your verdict with decide_payment first." };
        if (state.callbackId) return { error: "A call-back is already requested." };
        const v = ctx.vendor ? company().vendors.find((x) => x.id === ctx.vendor.id) : null;
        const r = await ledger.call("create_approval", {
          action: "callback_verification",
          payload: { checkId: state.decision.checkId, vendorId: v?.id || null, vendorName: v?.name || "unknown sender", phoneOnFile: v?.phoneOnFile || "none on file: do not pay", questions: questions.slice(0, 6).map((q) => String(q).slice(0, 200)), amount: ctx.amount?.amount || null, currency: ctx.amount?.currency || null },
          reason: String(reason).slice(0, 300),
          summary: `Call-back needed: phone ${v?.name || "the claimed sender"} at the number on file before paying`,
        });
        state.callbackId = r.data.approvalId;
        return { requested: true, approvalId: r.data.approvalId, phoneOnFile: v?.phoneOnFile || null };
      },

      async notify_team(input = {}) {
        if (state.alerts >= 2) return { error: "Two alerts per email is enough." };
        state.alerts += 1;
        return notifyTeam(ledger, input, deps);
      },
    },
  };
}
