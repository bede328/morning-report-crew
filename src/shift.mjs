import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runCycle } from "./crew.mjs";
import { crewModel } from "./model.mjs";

/**
 * Night-shift launcher. Runs audit cycles unattended, one every
 * --interval-minutes, appending a timestamped line per event to
 * runs/<runId>.log. Completed cycles are recorded in runs/<runId>/state.json;
 * restarting the same command skips them and resumes a killed cycle from its
 * Omega checkpoint instead of starting over.
 *
 *   node src/shift.mjs start --run night-1 --target . --cycles 13 --interval-minutes 30
 */
function parseArgs(argv) {
  const args = { run: `night-${new Date().toISOString().slice(0, 10)}`, target: ".", cycles: 13, intervalMinutes: 30 };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === "--run") args.run = argv[++i];
    else if (flag === "--target") args.target = argv[++i];
    else if (flag === "--cycles") args.cycles = Number(argv[++i]);
    else if (flag === "--interval-minutes") args.intervalMinutes = Number(argv[++i]);
    else if (flag !== "start") throw new Error(`Unknown argument: ${flag}`);
  }
  return args;
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function startShift(args, model = crewModel()) {
  const runsDir = resolve("runs");
  const runDir = join(runsDir, args.run);
  mkdirSync(runDir, { recursive: true });
  const logFile = join(runsDir, `${args.run}.log`);
  const stateFile = join(runDir, "state.json");
  const state = existsSync(stateFile)
    ? JSON.parse(readFileSync(stateFile, "utf8"))
    : { runId: args.run, startedAt: new Date().toISOString(), completedCycles: [] };
  const log = (message) => {
    const line = `${new Date().toISOString()} ${message}`;
    appendFileSync(logFile, `${line}\n`);
    console.log(line);
  };
  log(`shift ${args.run} ${state.completedCycles.length ? "resumed" : "started"}: target=${resolve(args.target)} cycles=${args.cycles} interval=${args.intervalMinutes}m model=${model.id} completed=[${state.completedCycles.join(",")}]`);

  for (let cycle = 1; cycle <= args.cycles; cycle += 1) {
    if (state.completedCycles.includes(cycle)) {
      log(`cycle ${cycle} already completed, skipping (no repeated work)`);
      continue;
    }
    log(`cycle ${cycle} starting`);
    const { resumed, result } = await runCycle({ model, runsDir, runId: args.run, cycle, targetDir: resolve(args.target) });
    log(`cycle ${cycle} ${resumed ? "resumed from checkpoint and " : ""}finished: status=${result.status} report=${result.output}`);
    if (result.status !== "succeeded" && result.status !== "completed") throw new Error(`cycle ${cycle} ended with status ${result.status}`);
    state.completedCycles.push(cycle);
    writeFileSync(stateFile, JSON.stringify(state, null, 2));
    if (cycle < args.cycles) {
      log(`sleeping ${args.intervalMinutes} minute(s) until cycle ${cycle + 1}`);
      await sleep(args.intervalMinutes * 60_000);
    }
  }
  log(`shift ${args.run} complete: ${state.completedCycles.length}/${args.cycles} cycles, morning report at runs/${args.run}-morning-report.md`);
  return state;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  await startShift(parseArgs(process.argv.slice(2)));
}
