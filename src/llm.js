// Claude API layer. Every call is checked against the budget before it is made
// and metered after; every agent runs the same audited tool loop.
import Anthropic from "@anthropic-ai/sdk";
import { CONFIG, PRICES, WEB_SEARCH_USD, todayKey } from "./config.js";
import { readSpend } from "./store.js";
import { mockCreate } from "./mock-llm.js";
import { apiKey } from "./settings.js";

export class BudgetExceeded extends Error {
  constructor(message, scope) {
    super(message);
    this.name = "BudgetExceeded";
    this.scope = scope; // "total" ends the venture; "daily" waits for tomorrow
  }
}
export class WebToolRejected extends Error {}

// Created lazily, and again whenever the key changes (a person can paste a new one on the setup
// page while the system runs: src/settings.js). We retry ourselves.
let client, clientKey;
const api = () => {
  const key = apiKey();
  if (!client || key !== clientKey) (client = new Anthropic({ maxRetries: 0, ...(key ? { apiKey: key } : {}) })), (clientKey = key);
  return client;
};

export function costOf(model, usage = {}) {
  const p = PRICES[model] || PRICES[String(model).replace(/-\d{8}$/, "")] || PRICES["claude-sonnet-5-5"];
  const input = usage.input_tokens || 0;
  const write = usage.cache_creation_input_tokens || 0;
  const read = usage.cache_read_input_tokens || 0;
  const output = usage.output_tokens || 0;
  const searches = usage.server_tool_use?.web_search_requests || 0;
  const usd = (input * p.in + write * p.in * 1.25 + read * p.cacheRead + output * p.out) / 1e6 + searches * WEB_SEARCH_USD;
  return { usd, searches };
}

// Throws before spending money we don't have. The reserve is kept for the class demo.
export function assertBudget({ allowReserve = false, spend = readSpend(todayKey()) } = {}) {
  const { total, today } = spend;
  const cap = CONFIG.budget.totalUsd - (allowReserve ? 0 : CONFIG.budget.reserveUsd);
  if (total >= cap) throw new BudgetExceeded(`Total API budget reached (USD ${total.toFixed(2)} of ${cap.toFixed(2)})`, "total");
  if (!allowReserve && today >= CONFIG.budget.dailyUsd) throw new BudgetExceeded(`Daily API budget reached (USD ${today.toFixed(2)} of ${CONFIG.budget.dailyUsd})`, "daily");
}

// Server-side web tools. Sonnet/Opus/Fable 5.x get the dynamic-filtering versions;
// Haiku starts on the basic ones. A 400 naming a web tool downgrades the model
// for the rest of the process: dynamic -> basic -> none.
const webSupport = new Map();
const defaultWeb = (model) => (String(model).startsWith("claude-haiku") ? "basic" : "dynamic");
const isWebTool = (t) => typeof t?.type === "string" && /^web_(search|fetch)_/.test(t.type);

export function webTools(model, maxUses) {
  if (!maxUses || maxUses < 1) return [];
  const level = webSupport.get(model) ?? defaultWeb(model);
  if (level === "none") return [];
  const dynamic = level === "dynamic";
  return [
    { type: dynamic ? "web_search_20260209" : "web_search_20250305", name: "web_search", max_uses: maxUses },
    { type: dynamic ? "web_fetch_20260209" : "web_fetch_20250910", name: "web_fetch", max_uses: Math.max(2, Math.ceil(maxUses / 2)) },
  ];
}
export function downgradeWeb(model) {
  const level = webSupport.get(model) ?? defaultWeb(model);
  webSupport.set(model, level === "dynamic" ? "basic" : "none");
  return webSupport.get(model);
}

let fallbacksUnavailable = false;

// One Messages API call. `cache`: "loop" = system marker + automatic caching of the
// growing conversation (agent loops); "system" = system marker only; "none".
export async function createMessage({ name = "agent", model, system, messages, tools = [], maxTokens = 4000, effort, thinking, format, cache = "system", meter, allowReserve = false }) {
  assertBudget({ allowReserve });
  const params = {
    model,
    max_tokens: maxTokens,
    system: cache === "none" ? system : [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages,
  };
  if (cache === "loop") params.cache_control = { type: "ephemeral" };
  if (tools.length) params.tools = tools;
  if (thinking) params.thinking = thinking;
  const outputConfig = {};
  if (effort) outputConfig.effort = effort;
  if (format) outputConfig.format = { type: "json_schema", schema: format };
  if (Object.keys(outputConfig).length) params.output_config = outputConfig;

  let response;
  if (CONFIG.mockLLM) {
    response = await mockCreate(params, { name });
  } else {
    response = await withRetries(async () => {
      try {
        if (CONFIG.useFallbacks && !fallbacksUnavailable) {
          try {
            return await api().beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
          } catch (err) {
            if (!(err instanceof Anthropic.BadRequestError) || !/fallback|beta/i.test(err.message)) throw err;
            fallbacksUnavailable = true; // this key or model can't use the beta: plain calls from now on
          }
        }
        return await api().messages.create(params);
      } catch (err) {
        if (err instanceof Anthropic.BadRequestError && tools.some(isWebTool) && /web_(search|fetch)/i.test(err.message)) throw new WebToolRejected(err.message);
        throw err;
      }
    });
  }
  const { usd, searches } = costOf(response.model || model, response.usage);
  if (meter) await meter({ model: response.model || model, usd, searches, agent: name });
  return response;
}

async function withRetries(fn, tries = 4) {
  let delay = 2000;
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const retryable = err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError || err instanceof Anthropic.APIConnectionError;
      if (!retryable || i >= tries - 1) throw err;
      const after = Number(err.headers?.get?.("retry-after"));
      await new Promise((r) => setTimeout(r, Number.isFinite(after) && after > 0 ? after * 1000 : delay));
      delay *= 2;
    }
  }
}

export const textOf = (content = []) => content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();

// Single structured-output call: returns parsed JSON (or null) plus the raw response.
// `content` (an array of content blocks, e.g. a PDF document plus text) replaces `prompt`.
export async function callJSON({ name, model, system, prompt, content, schema, maxTokens = 4000, effort, thinking, meter, allowReserve = false }) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await createMessage({ name, model, system, messages: [{ role: "user", content: content || prompt }], maxTokens, effort, thinking, format: schema, cache: "system", meter, allowReserve });
    if (response.stop_reason === "refusal") return { data: null, response, refused: true };
    try {
      return { data: JSON.parse(textOf(response.content)), response };
    } catch {
      if (attempt === 2 || response.stop_reason !== "max_tokens") return { data: null, response };
      maxTokens *= 2; // ran out of room mid-JSON: one retry with more space
    }
  }
}

// The shared agent loop. `executors` maps tool name -> async (input) => result object.
// Every tool call is passed to `onToolCall` for the public log. The tool list never
// changes inside a loop (thinking blocks are bound to it), so budget notes are
// appended as text after tool results instead of removing tools.
export async function runAgent({ name, model, system, task, tools = [], executors = {}, webSearches = 0, maxSteps = CONFIG.caps.agentStepsPerTask, maxTokens = 6000, effort, meter, onToolCall, shouldStop, allowReserve = false }) {
  const messages = [{ role: "user", content: task }]; // a string, or content blocks (text + PDF documents)
  let allTools = [...tools, ...webTools(model, webSearches)];
  const calls = [];
  let finalText = "";
  let stop = "max_steps";
  let searchesUsed = 0;
  let step = 0;

  while (step < maxSteps) {
    if (shouldStop?.()) {
      stop = "killed"; // the team's kill switch, checked before every model call
      break;
    }
    step += 1;
    let response;
    try {
      response = await createMessage({
        name,
        model,
        system,
        messages,
        tools: allTools,
        maxTokens,
        effort,
        cache: "loop",
        allowReserve,
        meter: async (m) => {
          searchesUsed += m.searches;
          if (meter) await meter(m);
        },
      });
    } catch (err) {
      if (err instanceof WebToolRejected && step === 1) {
        const level = downgradeWeb(model);
        if (onToolCall) await onToolCall({ agent: name, tool: "system", input: {}, output: { note: `web tools downgraded to '${level}' for ${model}` }, isError: false });
        allTools = [...tools, ...webTools(model, webSearches)];
        step = 0;
        continue;
      }
      throw err;
    }

    if (response.stop_reason === "pause_turn") {
      // A long server-side tool turn (web search) paused: send it back to continue.
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    if (response.stop_reason === "refusal") {
      stop = "refusal";
      finalText = textOf(response.content);
      break;
    }
    // Server-side tools (web search/fetch) run at Anthropic; report them for the public log.
    if (onToolCall) {
      for (const b of response.content.filter((x) => x.type === "server_tool_use")) {
        await onToolCall({ agent: name, tool: b.name, input: b.input, output: null, isError: false, server: true });
      }
    }
    const toolUses = response.content.filter((b) => b.type === "tool_use");
    if (toolUses.length === 0) {
      stop = response.stop_reason || "end_turn";
      finalText = textOf(response.content);
      break;
    }
    if (response.stop_reason === "max_tokens") {
      // A tool call cut off mid-input is unsafe to run.
      stop = "max_tokens";
      finalText = textOf(response.content);
      break;
    }
    messages.push({ role: "assistant", content: response.content });
    const results = [];
    for (const tu of toolUses) {
      let out;
      let isError = false;
      const exec = executors[tu.name];
      if (!exec) {
        out = { error: `Tool ${tu.name} is not available to the ${name} agent.` };
        isError = true;
      } else {
        try {
          out = await exec(tu.input || {});
          isError = !!out?.error || !!out?.blocked;
        } catch (err) {
          if (err instanceof BudgetExceeded) throw err;
          out = { error: `Tool failed: ${err.message}` };
          isError = true;
        }
      }
      calls.push({ tool: tu.name, input: tu.input, output: out, isError });
      if (onToolCall) await onToolCall({ agent: name, tool: tu.name, input: tu.input, output: out, isError });
      results.push({ type: "tool_result", tool_use_id: tu.id, content: JSON.stringify(out).slice(0, 6000), ...(isError ? { is_error: true } : {}) });
    }
    const notes = [];
    if (webSearches && searchesUsed >= webSearches) notes.push("Search budget for this task is used up: do not search again.");
    if (step === maxSteps - 1) notes.push("This is your last step: finish now with your short report.");
    if (notes.length) results.push({ type: "text", text: `[runner] ${notes.join(" ")}` });
    messages.push({ role: "user", content: results });
  }
  return { finalText, calls, stop, steps: step, searchesUsed };
}
