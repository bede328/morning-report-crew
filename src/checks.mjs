import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".git", "runs", "dist", "coverage"]);
const TEXT_EXT = /\.(mjs|cjs|js|ts|tsx|jsx|json|md|yml|yaml)$/;

/** Script names a README tells people to run, e.g. `npm run build` or `npm test`. */
export function readmeScriptNames(readme) {
  const names = new Set();
  for (const match of readme.matchAll(/npm\s+run\s+([\w:-]+)/g)) names.add(match[1]);
  for (const match of readme.matchAll(/npm\s+(test|start)\b/g)) names.add(match[1]);
  return [...names].sort((a, b) => a.localeCompare(b));
}

/** Compare README-promised scripts with the scripts package.json actually defines. */
export function compareReadmeScripts(readme, pkg) {
  const promised = readmeScriptNames(readme);
  const defined = Object.keys(pkg.scripts ?? {}).sort((a, b) => a.localeCompare(b));
  return {
    promised,
    defined,
    missing: promised.filter((name) => !defined.includes(name)),
    undocumented: defined.filter((name) => !promised.includes(name))
  };
}

/** Relative Markdown links whose target file does not exist under rootDir. */
export function brokenRelativeLinks(readme, rootDir) {
  const broken = [];
  for (const match of readme.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = match[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = target.split("#")[0];
    if (path && !existsSync(join(rootDir, path))) broken.push(target);
  }
  return [...new Set(broken)].sort((a, b) => a.localeCompare(b));
}

function walk(dir, rootDir, out) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, rootDir, out);
    else if (TEXT_EXT.test(entry)) out.push(relative(rootDir, path));
  }
  return out;
}

/** Every TODO/FIXME/HACK marker with file and line, oldest-looking first (by path). */
export function debtMarkers(rootDir) {
  const markers = [];
  for (const file of walk(rootDir, rootDir, [])) {
    const lines = readFileSync(join(rootDir, file), "utf8").split("\n");
    lines.forEach((line, index) => {
      const match = /(?:\/\/|#|\/\*|\*|<!--)\s*(TODO|FIXME|HACK)\b[:\s]*(.*)/.exec(line);
      if (match) markers.push({ file, line: index + 1, kind: match[1], text: match[2].trim().slice(0, 120) });
    });
  }
  return markers;
}

/** Full docs audit of a Node repo: README scripts vs package.json, plus broken links. */
export function auditDocs(rootDir) {
  const readmePath = join(rootDir, "README.md");
  const pkgPath = join(rootDir, "package.json");
  const readme = existsSync(readmePath) ? readFileSync(readmePath, "utf8") : "";
  const pkg = existsSync(pkgPath) ? JSON.parse(readFileSync(pkgPath, "utf8")) : {};
  const scripts = compareReadmeScripts(readme, pkg);
  const brokenLinks = brokenRelativeLinks(readme, rootDir);
  const summary = [
    `README promises scripts: ${scripts.promised.join(", ") || "(none)"}`,
    `package.json defines: ${scripts.defined.join(", ") || "(none)"}`,
    `Promised but missing: ${scripts.missing.join(", ") || "none"}`,
    `Defined but undocumented: ${scripts.undocumented.join(", ") || "none"}`,
    `Broken relative links: ${brokenLinks.join(", ") || "none"}`
  ].join("\n");
  return { ...scripts, brokenLinks, summary };
}

/** Latest commit and dirty-file count, or a plain note when rootDir is not a git repo. */
export function gitState(rootDir) {
  try {
    const last = execFileSync("/usr/bin/git", ["-C", rootDir, "log", "-1", "--format=%h %s (%cI)"], { encoding: "utf8" }).trim();
    const dirty = execFileSync("/usr/bin/git", ["-C", rootDir, "status", "--porcelain"], { encoding: "utf8" })
      .split("\n").filter(Boolean).length;
    return `Last commit: ${last}\nUncommitted files: ${dirty}`;
  } catch {
    return "Not a git repository.";
  }
}

/** Full debt audit: TODO/FIXME/HACK markers across the repo, plus git state. */
export function auditDebt(rootDir) {
  const markers = debtMarkers(rootDir);
  const lines = markers.slice(0, 30).map((m) => `${m.kind} ${m.file}:${m.line} ${m.text}`);
  const head = markers.length
    ? `${markers.length} debt marker(s):\n${lines.join("\n")}`
    : "No TODO/FIXME/HACK markers found.";
  return { count: markers.length, markers, summary: `${head}\n${gitState(rootDir)}` };
}
