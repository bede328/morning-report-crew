# Morning Report Crew

Two AI agents take the night shift on a Node repo so you wake up to a checked
morning report instead of a pile of maybes. Built for the WeMakeDevs
[Night Shift](https://www.wemakedevs.org/hackathons/nightshift) hackathon
(Sonar × Future AGI): developed with Tirion, run on Omega, quality-gated by
SonarQube Cloud.

Status: submitted for Night Shift (deadline 23 Dec 2026). Official run:
13/13 cycles, 21 Dec 10:47 WIB – 22 Dec 11:47 WIB
([log](runs/night-20261221.log),
[morning report](runs/night-20261221-morning-report.md)) — the host process
died and was restarted several times during the night, and the crew resumed
without repeating a completed cycle. SonarQube Cloud:
[quality gate](https://sonarcloud.io/summary/overall?id=bede328_morning-report-crew&branch=main).
The `--help` flag and argument validation in `src/shift.mjs` (with
`test/shift.test.mjs`) were built in a Tirion session
(`sess_9abf772ab05a6519`, gpt-4.1 via GitHub Copilot Free, 23 Dec 2026).

## The crew

- **Docs Auditor** — compares the npm scripts your README promises against the
  scripts `package.json` actually defines, and flags broken relative links.
- **Debt Scout** — collects every TODO/FIXME/HACK marker and calls out the one
  that looks most urgent.

Deterministic Omega tools gather the facts; the agents judge them. Both agents
run on one Omega workflow that checkpoints after every step to
`runs/<run>/cycle-<n>/checkpoint.json`. Kill the process mid-cycle (the
pull-the-plug test), start it again with the same command, and it resumes at
the next step — finished cycles and finished nodes are never repeated.

## Setup

Requires Node.js 22.18 or later.

```bash
npm install
cp .env.example .env   # then fill in ONE free model route
```

Free model routes (no paid keys):

- `NIGHT_MODEL=github:openai/gpt-4o-mini` with `GITHUB_TOKEN` set — GitHub
  Models free tier.
- `NIGHT_MODEL=ollama:qwen2.5:3b` — a local [Ollama](https://ollama.com)
  model, no key and no bill.
- `NIGHT_MODEL=compat:<model>` with `NIGHT_BASE_URL` (and optional
  `NIGHT_API_KEY`) — any OpenAI-compatible endpoint, e.g. a local llama.cpp
  server or a free-tier Groq/OpenRouter key.

## Run

One quick cycle against this repo:

```bash
npm run demo
```

A full unattended night shift (13 cycles, one every 30 minutes, so the log
spans more than 6 hours):

```bash
npm start -- --run night-1 --target . --cycles 13 --interval-minutes 30
```

Point `--target` at any Node repo you are allowed to audit. Every event is
appended with a timestamp to `runs/<run>.log`, and each cycle appends its
facts and agent verdicts to `runs/<run>-morning-report.md`.

## Pull-the-plug test

Start a shift, kill it mid-cycle (`Ctrl-C` or `kill -9`), then run the exact
same command again. The log shows the shift resuming, completed cycles being
skipped, and the interrupted cycle finishing from its checkpoint.

## Tests

```bash
npm test
```

## License

MIT — see [LICENSE](LICENSE).
