# Rules for AI Agents (Antigravity / Tirion) working on isso-night-shift

Read this file, `prd.md`, `architecture.md`, `design.md`, `tasks.md` and `memory.md` before making changes. Update `memory.md` and tick items in `tasks.md` after each work session.

## A. Hackathon hard rules (violations disqualify the entry)
1. Submission repo must be **public**, have an open-source license (MIT) and a README with setup and run instructions.
2. **Never commit secrets**: no API keys, tokens, `.env`, or private checkpoints. Only `.env.example`. Keep `.env` and `state/` in `.gitignore`.
3. **Never alter or weaken the SonarQube quality gate** or its configuration. Fix the code instead.
4. `main` must pass the SonarQube Cloud quality gate.
5. During the 6-hour shift there must be **zero human intervention**: no answering prompts, no editing code. Agents must never block on interactive input (always use non-interactive flags).
6. No faked logs, staged demos or hand-edited run output. Logs come only from real runs.
7. Project must be built **primarily with Tirion**. If any other AI tool is used, list it in the README.
8. All work is personal-time, personal-hardware. No employer code, data or secrets.
9. Install Omega packages only from `@future-agi/*`. **Never install anything from the `@omega` scope.** Package list: `@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`.
10. Submission repo and SonarQube project must be created after kickoff (Dec 17, 12:01 AM IST). Practice work with Tirion belongs in a separate practice repo.

## B. Safety rules for the agents' behavior
- Agents act on the isso **fork only**, on branches named `nightshift/<task_id>`. Never push to or merge into the fork's `main`.
- No auto-merge. Verified fixes are left as branches/PRs for human review.
- Never run destructive git commands (`reset --hard` on main, force-push, branch deletion of non-nightshift branches).
- Ambiguous or high-risk changes (auth, DB schema, security-sensitive code) go to `needs_review`.
- Every code change goes through Tirion (`tirion --prompt`). Orchestrator code must not edit isso files directly.
- Every call to an external tool has a timeout and bounded retries.

## C. Persistence rules
- Write the checkpoint after **every step**, atomically (temp file, fsync, rename).
- Task IDs are deterministic. Never use random IDs for tasks.
- Steps must be idempotent: re-running a completed step must be a no-op.
- On startup, always check for a stale lock/in-progress task first and resume before starting new work.
- Never delete or rewrite log history; append only.

## D. Logging rules
- Format: `ISO timestamp | run=<id> | agent=<role> | step=<n> | action=<summary> | fail=<id or ->`
- Log the SonarQube gate status **next to the commit SHA** it applies to.
- Log interruptions and resumes explicitly ("interruption detected", "resuming task X at step N").
- Log failures honestly; never hide or retry silently.

## E. Code style
- Node.js >= 22.18, ES modules, no TypeScript unless stated in `memory.md`.
- Small modules, single responsibility, named exports.
- No dead code, no unused variables, no commented-out blocks (SonarQube flags these).
- Handle every promise; no empty `catch`. Avoid duplicated string literals (use constants).
- Keep cognitive complexity low: functions under ~40 lines.
- Prefer built-ins (`node:fs`, `node:child_process`, `node:test`) over extra dependencies.
- Tests for checkpoint, task-ID generation and resume logic are required (`node --test`).

## F. Workflow for every change
1. Plan first (short), then implement.
2. Use Tirion for code generation; verify code quality directly via SonarQube Cloud (API/dashboard) without Vortex.
3. Run `npm test` and check SonarQube locally/Cloud.
4. Commit small with clear messages (`feat:`, `fix:`, `docs:`, `test:`).
5. Update `tasks.md` and `memory.md`.

## G. Definition of done (per task)
- Tests pass, SonarQube gate PASSED, no new secrets, docs updated, log output verified.

## H. Don'ts
- Don't add features not in `prd.md` without noting it in `memory.md`.
- Don't ask the user questions during the shift run; decide, log, and move on.
- Don't commit `runs/` content that includes tokens, absolute personal paths, or private data. Scrub first.
