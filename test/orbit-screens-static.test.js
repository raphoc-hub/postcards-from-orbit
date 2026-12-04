// The screens are browser modules and are not run by these tests. This catches the
// one mistake that only shows on screen: a helper of lib.js used without being imported
// (found by eye on 3 Dec 2026, when the map stopped moving), or imported but not exported.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "orbit");
const read = (f) => fs.readFileSync(path.join(DIR, f), "utf8");
// Comments, strings and template text are not code: blank them (regex literals are left alone).
const codeOnly = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, " ")
  .replace(/(^|[^:\\])\/\/.*$/gm, "$1")
  .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""')
  .replace(/`(?:[^`\\$]|\\.|\$(?!\{))*`/g, "``");

const lib = read("lib.js");
const exported = new Set([...lib.matchAll(/^export (?:async )?(?:const|let|function\*?|class) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]));

test("lib.js exports are found", () => {
  assert.ok(exported.size > 40, `lib.js exports ${exported.size} names`);
  for (const name of ["wmsUrl", "photoOk", "inBbox", "normRoof", "POLICY"]) assert.ok(exported.has(name), name);
});

for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith(".js") && f !== "lib.js")) {
  test(`${file} imports every helper of lib.js it uses`, () => {
    const src = read(file);
    const imp = src.match(/import \{([^}]*)\} from "\.\/lib\.js";/);
    const imported = new Set(imp ? imp[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean) : []);
    for (const name of imported) assert.ok(exported.has(name), `${file} imports ${name}, which lib.js does not export`);
    const code = codeOnly(imp ? src.replace(imp[0], "") : src);
    for (const name of exported) {
      if (imported.has(name)) continue;
      const used = new RegExp(`(?<![.\\w$])${name.replace(/\$/g, "\\$")}(?![\\w$]|\\s*:)`).test(code);
      const own = new RegExp(`(?:const|let|var|function\\*?|class)\\s+${name.replace(/\$/g, "\\$")}\\b|[({,]\\s*${name.replace(/\$/g, "\\$")}\\s*(?:[,)}=]|=>)`).test(code);
      assert.ok(!used || own, `${file} uses ${name} from lib.js without importing it`);
    }
  });
}
