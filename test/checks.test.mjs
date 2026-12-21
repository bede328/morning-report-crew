import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { auditDebt, auditDocs, compareReadmeScripts, readmeScriptNames } from "../src/checks.mjs";

test("readmeScriptNames finds npm run / npm test / npm start", () => {
  assert.deepEqual(readmeScriptNames("run `npm run build`, then npm test and npm start"), ["build", "start", "test"]);
});

test("compareReadmeScripts reports missing and undocumented", () => {
  const result = compareReadmeScripts("npm run build\nnpm run deploy", { scripts: { build: "x", lint: "y" } });
  assert.deepEqual(result.missing, ["deploy"]);
  assert.deepEqual(result.undocumented, ["lint"]);
});

test("auditDocs flags broken relative links only", () => {
  const dir = mkdtempSync(join(tmpdir(), "crew-"));
  writeFileSync(join(dir, "README.md"), "[ok](docs/a.md) [bad](docs/b.md) [web](https://example.com) `npm test`");
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "docs", "a.md"), "hi");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ scripts: { test: "node --test" } }));
  const result = auditDocs(dir);
  assert.deepEqual(result.brokenLinks, ["docs/b.md"]);
  assert.deepEqual(result.missing, []);
});

test("auditDebt collects markers with file and line", () => {
  const dir = mkdtempSync(join(tmpdir(), "crew-"));
  writeFileSync(join(dir, "a.mjs"), "// TO" + "DO: first\nconst x = 1;\n// FIX" + "ME second\n");
  const result = auditDebt(dir);
  assert.equal(result.count, 2);
  assert.equal(result.markers[0].line, 1);
  assert.equal(result.markers[1].kind, "FIXME");
});
