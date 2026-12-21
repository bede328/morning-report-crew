import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  AgentWorkflowRunner,
  OmegaRuntime,
  ProviderRegistry,
  ToolRegistry,
  agentStep,
  defineWorkflow,
  inputStep,
  outputStep,
  tool,
  toolStep
} from "@future-agi/omega-core";
import { auditDebt, auditDocs } from "./checks.mjs";

/**
 * The Morning Report crew: two Omega agents on one checkpointed workflow.
 * Deterministic tools gather the facts; the agents judge them. Every superstep
 * is checkpointed to disk before the next starts, so a killed process resumes
 * at the next node instead of repeating finished work (pull-the-plug test).
 */
export function createTools(runsDir) {
  const scanDocs = tool({
    name: "scan_docs",
    description: "Audit README-promised npm scripts against package.json and find broken relative links.",
    inputSchema: { targetDir: "string" },
    execute: ({ targetDir }) => ({ summary: auditDocs(targetDir).summary })
  });
  const scanDebt = tool({
    name: "scan_debt",
    description: "Collect TODO/FIXME/HACK markers across the repo.",
    inputSchema: { targetDir: "string" },
    execute: ({ targetDir }) => ({ summary: auditDebt(targetDir).summary })
  });
  const writeReport = tool({
    name: "write_report",
    description: "Append one cycle's findings and agent verdicts to the morning report.",
    inputSchema: { runId: "string", cycle: "number", docsSummary: "string", docsVerdict: "string", debtSummary: "string", debtVerdict: "string" },
    execute: ({ runId, cycle, docsSummary, docsVerdict, debtSummary, debtVerdict }) => {
      mkdirSync(runsDir, { recursive: true });
      const path = join(runsDir, `${runId}-morning-report.md`);
      const section = [
        `\n## Cycle ${cycle} — ${new Date().toISOString()}`,
        "\n### Docs Auditor (facts)\n", docsSummary,
        "\n### Docs Auditor (verdict)\n", docsVerdict,
        "\n### Debt Scout (facts)\n", debtSummary,
        "\n### Debt Scout (verdict)\n", debtVerdict, ""
      ].join("\n");
      appendFileSync(path, section);
      return { path };
    }
  });
  return [scanDocs, scanDebt, writeReport];
}

export const docsAuditorSpec = (model) => ({
  id: "docs-auditor",
  name: "Docs Auditor",
  instructions:
    "You audit a Node repo's docs overnight. The facts are already computed; never contradict them. " +
    "Reply with exactly 3 bullet points in this shape: '- Broken: <the Promised but missing list and " +
    "Broken relative links list, copied exactly; if both say none, write: nothing broken>'. " +
    "'- Undocumented: <the Defined but undocumented list, copied exactly>'. " +
    "'- First fix: <one short action, or: none needed>'. Do not invent problems that the facts say are none.",
  model: model.id,
  tools: []
});

export const debtScoutSpec = (model) => ({
  id: "debt-scout",
  name: "Debt Scout",
  instructions:
    "You scout tech debt overnight. The facts are already computed; never contradict them. " +
    "Reply with exactly 3 bullet points in this shape: '- Markers: <the exact count from the facts>'. " +
    "'- Most urgent: <copy the first marker line exactly, or: none>'. " +
    "'- Can wait: <one short sentence>'. Do not invent markers that are not in the facts.",
  model: model.id,
  tools: []
});

export function crewWorkflow(model) {
  return defineWorkflow({
    id: "morning-report-crew",
    name: "Morning Report crew",
    steps: [
      inputStep(),
      toolStep("scan_docs", "scan_docs", { arguments: { targetDir: "{{input.targetDir}}" } }),
      agentStep("docs_auditor", docsAuditorSpec(model), {
        input: "Docs audit facts for cycle {{input.cycle}}:\n{{nodes.scan_docs.content.summary}}"
      }),
      toolStep("scan_debt", "scan_debt", { arguments: { targetDir: "{{input.targetDir}}" } }),
      agentStep("debt_scout", debtScoutSpec(model), {
        input: "Debt marker facts for cycle {{input.cycle}}:\n{{nodes.scan_debt.content.summary}}"
      }),
      toolStep("write_report", "write_report", {
        arguments: {
          runId: "{{input.runId}}",
          cycle: "{{input.cycle}}",
          docsSummary: "{{nodes.scan_docs.content.summary}}",
          docsVerdict: "{{nodes.docs_auditor.content}}",
          debtSummary: "{{nodes.scan_debt.content.summary}}",
          debtVerdict: "{{nodes.debt_scout.content}}"
        }
      }),
      outputStep("final", { inputFrom: "nodes.write_report.content.path" })
    ]
  }).workflow;
}

/** Checkpoint saver: atomic write (tmp + rename) before the next superstep starts. */
export function checkpointSaver(cycleDir) {
  mkdirSync(cycleDir, { recursive: true });
  return (event) => {
    if (event.kind !== "workflow.checkpointed") return;
    const file = join(cycleDir, "checkpoint.json");
    writeFileSync(`${file}.tmp`, JSON.stringify({ workflowRunId: event.workflowRunId, checkpoint: event.checkpoint }));
    renameSync(`${file}.tmp`, file);
  };
}

export function createRunner({ model, runsDir, cycleDir }) {
  const tools = new ToolRegistry();
  for (const definition of createTools(runsDir)) tools.register(definition);
  const runtime = new OmegaRuntime({ tools, providers: new ProviderRegistry().register(model) });
  return new AgentWorkflowRunner({
    runtime,
    agents: [docsAuditorSpec(model), debtScoutSpec(model)],
    onEvent: checkpointSaver(cycleDir)
  });
}

/**
 * Run one cycle, resuming from its checkpoint when a previous process was
 * killed mid-cycle. Completed nodes are not run again.
 */
export async function runCycle({ model, runsDir, runId, cycle, targetDir }) {
  const cycleDir = join(runsDir, runId, `cycle-${cycle}`);
  const runner = createRunner({ model, runsDir, cycleDir });
  const checkpointFile = join(cycleDir, "checkpoint.json");
  const input = { runId, cycle, targetDir };
  if (existsSync(checkpointFile)) {
    const { checkpoint } = JSON.parse(readFileSync(checkpointFile, "utf8"));
    if (checkpoint.phase === "finished" || checkpoint.phase === "completed") {
      // Killed after the cycle finished but before state was saved: do not repeat it.
      return { resumed: true, result: { status: "succeeded", output: join(runsDir, `${runId}-morning-report.md`) } };
    }
    return { resumed: true, result: await runner.resume(crewWorkflow(model), { input }, { checkpoint }) };
  }
  return { resumed: false, result: await runner.run(crewWorkflow(model), { input }) };
}
