// Where Orbit keeps its files, and who may write each one.
import path from "node:path";
import { DATA_DIR, ROOT } from "../config.js";

export const ORBIT_DIR = path.join(DATA_DIR, "orbit"); // written by the register (src/mcp/orbit-server.js) only
export const OFILES = {
  db: path.join(ORBIT_DIR, "orbit.json"),
  events: path.join(ORBIT_DIR, "events.jsonl"),
  cache: path.join(ORBIT_DIR, "cache"), // fetched public data; content-addressed, written atomically by sources.js
  exports: path.join(ORBIT_DIR, "exports"),
  // The console's own files (it never writes the register):
  decisions: path.join(DATA_DIR, "orbit-decisions.jsonl"),
  visits: path.join(DATA_DIR, "orbit-visits.jsonl"),
  asks: path.join(DATA_DIR, "orbit-asks.jsonl"), // what a person typed in the box, and code's verdict
  feedback: path.join(DATA_DIR, "orbit-feedback.jsonl"),
  // Visits built for exported cards, one folder per roof; written only by src/orbit/visit-build.js:
  sites: path.join(DATA_DIR, "orbit-sites"),
  // The runner's own files:
  runner: path.join(DATA_DIR, "orbit-runner.json"),
  heartbeat: path.join(DATA_DIR, "orbit-heartbeat.json"),
  // The setup page asks the runner for what only the runner may do (a new campaign): the server
  // writes the request, the runner carries it out and writes what it did. Old campaigns are kept
  // whole in the archive, written by the runner only.
  command: path.join(DATA_DIR, "orbit-command.json"),
  commandDone: path.join(DATA_DIR, "orbit-command-done.json"),
  archive: path.join(DATA_DIR, "orbit-archive"),
};
export const PUBLIC_ORBIT = path.join(ROOT, "public", "orbit");
// The invented buildings of the tests and of the evaluation's offline cases. They are used only
// when ORBIT_FIXTURES names their folder: nothing a person watches ever runs on them.
export const TEST_FIXTURES = path.join(ROOT, "eval", "orbit", "fixtures");
export const FIXTURES = process.env.ORBIT_FIXTURES ? path.resolve(process.env.ORBIT_FIXTURES) : "";
// The answers of the public sources recorded from one real run (about.json in that folder says
// which): what an offline rehearsal replays, through the same code as a live run.
export const RECORDED = process.env.ORBIT_RECORDED ? path.resolve(process.env.ORBIT_RECORDED) : path.join(ROOT, "src", "orbit", "snapshots", "recorded");
