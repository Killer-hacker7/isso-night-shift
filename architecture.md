# Architecture: isso-night-shift

## 1. Two-repo layout
| Repo | Purpose |
|---|---|
| `isso-night-shift` (public, new, created after Dec 17 12:01 AM IST) | Orchestrator, Omega agents, runs/ logs, reports, SonarQube project |
| `isso` fork (target, sibling folder) | Python codebase the agents inspect and fix on feature branches |

```
workspace/
├── isso-night-shift/      # submission repo (this project)
└── isso/                  # fork of isso-comments/isso (target)
```

## 2. Stack
- Node.js >= 22.18, ES modules
- `@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory` (never the `@omega` scope)
- Tirion (headless: `tirion --prompt`); SonarQube Cloud checked directly via Web API/dashboard (Vortex not used — requires a paid subscription)
- SonarQube Cloud (free for public projects)
- Git + GitHub CLI (optional) for branches and PRs
- Python tooling inside the isso fork (pytest, pip) for verification

## 3. Component diagram
```
            ┌─────────────────────────────────────┐
            │  Scheduler (cookbook 41)            │
            │  repeats passes for 6+ hours        │
            └──────────────┬──────────────────────┘
                           ▼
 ┌───────────────┐   tasks    ┌──────────────────────┐
 │ Inspector     │──────────▶ │ state/checkpoint.json │ ◀── atomic writes
 │ Agent         │            └──────────┬───────────┘     (cookbook 39)
 └───────────────┘                       │ pending task
                                         ▼
                            ┌─────────────────────────┐
                            │ Fixer / Verifier Agent  │
                            │ (cookbooks 52, 46)      │
                            └───┬─────────────────┬───┘
                 tirion --prompt│                 │ tests + SonarQube status
                                ▼                 ▼
                       ┌────────────────┐  ┌───────────────────┐
                       │ Tirion         │  │ SonarQube Cloud   │
                       │ (branch in     │  │ gate result       │
                       │  isso fork)    │  └───────────────────┘
                       └────────────────┘
                                │
                                ▼
          runs/night-shift.log  +  reports/morning-report.md
```

## 4. Agents
### Inspector Agent
- Inputs: isso fork path, SonarQube issues (API), `pip list --outdated`, docs vs code diff heuristics.
- Output: tasks in checkpoint with deterministic ID `sha1(type|file|rule|line_hint)[0:12]`.
- Dedupes against existing tasks so a restarted pass never re-queues finished work.

### Fixer / Verifier Agent
Per task, steps are numbered and persisted individually:
1. `branch` create `nightshift/<task_id>` from isso main
2. `tirion` run `tirion --prompt "<task prompt>"` in the fork
3. `test` run the isso test suite
4. `sonar` fetch SonarQube gate/analysis result for the branch
5. `record` store commit SHA + gate status in checkpoint
6. `decide` mark `verified` or `needs_review`

Nothing is merged automatically. Only `verified` tasks appear as "ready"; ambiguous or high-risk ones go to the human review queue.

## 5. Checkpoint schema (`state/checkpoint.json`)
```json
{
  "run_id": "2026-12-20T22-00-00Z",
  "pass": 3,
  "tasks": [
    {
      "id": "a1b2c3d4e5f6",
      "type": "sonar_issue | dep_outdated | docs_mismatch",
      "summary": "...",
      "status": "pending | in_progress | verified | needs_review | failed",
      "step": 4,
      "total_steps": 6,
      "branch": "nightshift/a1b2c3d4e5f6",
      "commit_sha": null,
      "gate": null,
      "attempts": 1,
      "updated_at": "ISO-8601"
    }
  ],
  "interruptions": [{ "detected_at": "...", "resumed_task": "...", "resumed_step": 4 }]
}
```

## 6. Crash safety
- Write checkpoint after **every** step: write `checkpoint.json.tmp`, fsync, rename.
- A `state/lock.json` with PID and heartbeat. On start, if a stale lock exists, log "interruption detected", then resume.
- Resume rule: find the first task with `status = in_progress`, continue at `step + 1`. Steps are idempotent (branch creation checks existence; Tirion step skipped if commit already exists).
- `state/` is gitignored (private checkpoints must not be committed); a sanitized copy may be exported to `runs/`.

## 6b. Scheduler
- One pass = inspect, fix queue, report update.
- Passes repeat at a configurable interval (`PASS_INTERVAL_MIN`, default 30) until `SHIFT_HOURS` (default 6.5) elapses.
- Every pass logs start/end timestamps and result, including "0 new findings".

## 7. Logging
File: `runs/night-shift.log`, one line per event:
```
2026-12-20T22:01:05Z | run=2026-12-20T22-00-00Z | agent=fixer | step=4 | action=sonar gate PASSED sha=9f3c1ab | fail=-
```

## 8. Morning report
Generated into `reports/morning-report.md` by a small renderer that reads checkpoint + log. Sections: Shift Summary, Completed Fixes (table), Crash Recovery & Failures, Human Review Queue.

## 9. Folder structure
```
isso-night-shift/
├── src/
│   ├── index.js            # entry, `npm start`
│   ├── agents/inspector.js
│   ├── agents/fixer.js
│   ├── lib/checkpoint.js   # atomic state
│   ├── lib/logger.js
│   ├── lib/tirion.js       # headless wrapper
│   ├── lib/sonar.js        # SonarQube Cloud API client
│   ├── lib/git.js
│   ├── scheduler.js
│   └── report.js
├── state/                  # gitignored
├── runs/                   # timestamped logs (safe parts committed)
├── reports/
├── test/
├── .env.example
├── .gitignore
├── LICENSE
├── README.md
└── sonar-project.properties
```

## 10. Config (`.env.example`)
```
ISSO_REPO_PATH=../isso
SONAR_TOKEN=
SONAR_ORGANIZATION=
SONAR_PROJECT_KEY=
GITHUB_TOKEN=
MODEL_PROVIDER=
SHIFT_HOURS=6.5
PASS_INTERVAL_MIN=30
```

## 11. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Tirion headless call fails/hangs | Timeout + retry (max 2), log failure step ID, mark `failed`, continue |
| SonarQube results lag | Poll with backoff; mark `needs_review` if not available |
| Duplicate work after crash | Deterministic IDs + per-step persistence |
| Gate fails on orchestrator code | Fix through Tirion; never alter the gate |
| Machine sleeps during 6h shift | Disable sleep, plug in power, test 30 min dry run first |
