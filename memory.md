# Memory: isso-night-shift

Persistent context for AI agents (Antigravity, Tirion) across sessions. Read at the start of every session; append decisions and progress at the end. Keep it short and factual.

## Project snapshot
- **Name:** isso-night-shift
- **Event:** Night Shift Hackathon (WeMakeDevs, Sonar, Future AGI)
- **Deadline:** Wed Dec 23, 2026, 11:59 PM IST (10:29 AM PST)
- **Kickoff:** Thu Dec 17, 2026, 12:01 AM IST. Submission repo and SonarQube project must be created after this.
- **Idea:** Two Omega agents (Inspector, Fixer/Verifier) maintain a fork of `isso-comments/isso` overnight; every change goes through Tirion headless; nothing counts until SonarQube passes; crash-safe via disk checkpoints; Morning Report at the end.
- **Builder tooling:** Antigravity is assisting; **Tirion must remain the main build tool**. List Antigravity in the README as an additional tool.

## Decisions (do not revisit without reason)
- Target codebase: fork of `isso-comments/isso` (Python, MIT, ~5.5k LOC). Separate repo from the submission.
- Orchestrator language: Node.js >= 22.18 (ES modules) to use the official starter, `@future-agi/omega` CLI and cookbook recipes.
- Integration tier aimed for: **Best**. Omega hands every change to `tirion --prompt`; nothing merges until SonarQube passes.
- No auto-merge. Fixes stay on `nightshift/<task_id>` branches.
- Deterministic task IDs; atomic per-step checkpoints in `state/` (gitignored).
- Vortex skipped (requires a paid subscription). SonarQube Cloud is checked directly via its Web API/dashboard (free for public projects), and issues are handed to Tirion to fix.
- Six-hour shift target: evening of Dec 21 (buffer before deadline).

## Key constraints (quick reference)
- Public repo, open-source license, README with setup/run, no secrets.
- SonarQube gate PASSED on main, never weakened.
- 6 consecutive unattended hours, timestamped logs, no prompts answered.
- Demo <= 3 min: Tirion, SonarQube, agents, pull-the-plug, 6h log, Morning Report.
- Packages only from `@future-agi/*` (never `@omega`).

## Reference: cookbook recipes (github.com/future-agi/omega)
- `examples/cookbook/39-crash-safe-workflow`
- `examples/cookbook/41-nightly-scheduled-agent`
- `examples/cookbook/52-supervise-cli-subagents`
- `examples/cookbook/46-planner-solver-verifier-team`
- `examples/cookbook/45-triage-handoff-desk` (optional)

## Starter prompt (paste into Tirion inside `isso-night-shift`)
```
Create a new Node.js project for an Omega agent team. Install
@future-agi/omega-core, @future-agi/omega-sdk and @future-agi/omega-memory
from npm (never install anything from the @omega scope). Use
github.com/future-agi/omega as the reference, especially
examples/cookbook/39-crash-safe-workflow, examples/cookbook/41-nightly-scheduled-agent,
and examples/cookbook/52-supervise-cli-subagents.

Build two agents that work together on a local fork of the Python project
isso-comments/isso:
1. Inspector Agent: Scans the isso codebase for SonarQube issues, outdated
   dependencies, or docs-to-code mismatches, and writes structured tasks to a
   checkpoint file on disk.
2. Fixer/Verifier Agent: Picks up each task from the checkpoint, invokes Tirion
   in headless mode (tirion --prompt) to draft a fix on a branch, and verifies
   that SonarQube checks pass before logging the result.

Save their progress to disk after every step so a restarted process picks up
from its last saved step without repeating completed work. Write a timestamped
log of every step to a runs/ folder, and generate a clear Markdown morning
report summarizing completed fixes, SonarQube gate status, any crash recovery,
and items needing human review. Add a README with setup steps and a
.env.example file. Plan first, then build, and keep the SonarQube checks passing.
```

## Progress log
_Append one line per session: date, what was done, what's next._
- 2026-12-18: Planning docs created (prd, architecture, rules, design, tasks, memory). Next: Phase 0-1 in `tasks.md`.
- 2026-12-19: Repo pushed with MIT license; Phase 0-1 manual setup completed. Removed Vortex requirement (requires paid subscription; using SonarQube Cloud API/dashboard directly). Next: Phase 2 starter prompt in Tirion + `.env.example` and `sonar-project.properties`.
- 2026-12-19: Tirion scaffolded initial project (`@future-agi/*` only). Fixed `lib/` -> `src/lib/`, hardened `src/lib/checkpoint.js` (fsync atomic writes, deterministic SHA-1 IDs, upsert, lock/heartbeat/stale detection, resume-at-next-step), aligned `src/lib/logger.js` with `design.md`, fixed `src/lib/tirion.js` (`execFile` + `cwd` + retries), and added passing `node --test` unit tests (8/8). Next: Phase 4 (real SonarQube API client, pip outdated, docs heuristic, scheduler, full `report.js`, `sonar-project.properties`, README).
- 2026-12-19: Completed Phase 4 + Phase 5 docs (`src/lib/env.js`, `src/lib/sonar.js`, upgraded Inspector/Fixer/report/index, `src/scheduler.js`, `sonar-project.properties`, `README.md` listing Antigravity, `test/phase4.test.js`). All 15/15 unit tests pass. Next: run `node src/index.js --once`, push to `main`, verify SonarQube Cloud gate PASSED, run pull-the-plug crash drill.
- 2026-12-22: Completed real **6.79-hour** unattended shift (`2026-12-21T17:43:48Z` -> `2026-12-22T00:31:08Z`, 114 log lines, 10 inspector passes, 24 real `isso` tasks, 6 completed all 6/6 steps to `needs_review`, 18 honest failures logged, 1 live crash recovery at step 2/6). Verified 0 secrets in `runs/` and `reports/`. Next: record <= 3 min demo video, X/LinkedIn posts, feedback form, submit before Wed Dec 23 6 PM IST.

## Open questions
- Which OS/machine will run the 6-hour shift (must stay awake, plugged in)?
- Which model provider will Tirion/Omega use, and is there enough quota for 6+ hours?
- How will branch results be exposed: local branches only, or PRs on the isso fork?

## Known issues / gotchas
_(fill in as discovered)_

## Links to fill in
- Submission repo: https://github.com/Killer-hacker7/isso-night-shift
- SonarQube Cloud project: https://sonarcloud.io/project/overview?id=Killer-hacker7_isso-night-shift
- Demo video: 
- X post: 
- LinkedIn post: 
