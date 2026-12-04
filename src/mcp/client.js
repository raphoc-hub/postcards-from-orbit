// Connects to the founder-ledger MCP server over stdio and exposes its tools
// to the Claude API in Anthropic tool format.
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ROOT } from "../config.js";

// Tools the model may see. upsert_findings, save_payment_check, log_message,
// record_cost, bump_counter, log_event and sync_decisions stay internal: the model
// cannot write scan results, payment verdicts, its own spend or the team's decisions.
export const MODEL_VISIBLE = new Set([
  "security_state",
  "get_asset",
  "list_findings",
  "create_remediation_plan",
  "propose_risk_decision",
  "request_approval",
  "check_approval",
  "write_briefing",
]);

// Tools Rival's agents may see; everything else on the Rival register is internal.
export const RIVAL_VISIBLE = new Set(["campaign_state", "propose_targets", "save_offer", "save_pain_map", "request_approval", "check_approval"]);

export const connectRival = () => connectLedger({ file: "rival-server.js", visible: RIVAL_VISIBLE });

// Tools Orbit's explorer may see. save_inspection, save_card_text, set_stage, build_export,
// record_cost, log_event, sync_decisions, create_campaign, take_asks and save_answer stay internal:
// a model cannot write a verdict, card text, an approval, an export, its own spend or its own answer.
// find_place, go_look and look_up serve the box where a person asks the agent (agents.js, answerAsk).
export const ORBIT_VISIBLE = new Set(["campaign_state", "rank_places", "scan_area", "inspect_roof", "estimate", "propose_card", "request_approval", "check_approval", "find_place", "go_look", "look_up"]);

const SLOW_TOOLS = new Set(["rank_places"]);

export const connectOrbit = () => connectLedger({ file: "orbit-server.js", visible: ORBIT_VISIBLE });

export async function connectLedger({ file = "ledger-server.js", visible = MODEL_VISIBLE } = {}) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(ROOT, "src", "mcp", file)],
    env: { ...process.env },
    stderr: "inherit",
  });
  const client = new Client({ name: "founder-runner", version: "0.1.0" });
  await client.connect(transport);
  const { tools } = await client.listTools();

  const byName = new Map(tools.map((t) => [t.name, t]));

  async function call(name, args = {}) {
    // The first ranking of a campaign asks OpenStreetMap and PVGIS for a few hundred answers:
    // on a cold cache that takes longer than the protocol's default 60 seconds.
    const res = await client.callTool({ name, arguments: args }, undefined, { timeout: SLOW_TOOLS.has(name) ? 900_000 : 60_000 });
    const text = (res.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { text };
    }
    return { isError: !!res.isError, data: parsed, text };
  }

  // Anthropic tool definitions for a subset of ledger tools.
  function anthropicTools(names) {
    return names
      .filter((n) => visible.has(n) && byName.has(n))
      .map((n) => {
        const t = byName.get(n);
        const schema = { ...(t.inputSchema || { type: "object", properties: {} }) };
        delete schema.$schema;
        if (!schema.type) schema.type = "object";
        return { name: t.name, description: t.description || t.name, input_schema: schema };
      });
  }

  return { call, anthropicTools, close: () => client.close(), toolNames: [...byName.keys()] };
}
