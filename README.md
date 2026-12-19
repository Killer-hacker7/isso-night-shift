# isso-night-shift

An unattended, crash-safe two-agent team (built on Omega, using Tirion headless, gated by SonarQube Cloud) that wakes up every night, finds maintenance chores in a fork of `isso-comments/isso`, drafts fixes on feature branches, and writes a Morning Report.

```
Scheduler (SHIFT_HOURS / PASS_INTERVAL_MIN)
  -> Inspector Agent (SonarQube issues, pip outdated, docs mismatches)
  -> state/checkpoint.json (atomic write + lock/heartbeat)
  -> Fixer / Verifier Agent (branch -> tirion --prompt -> pytest -> SonarQube gate -> record -> decide)
  -> runs/night-shift.log + reports/morning-report.md
```

## Prerequisites
- Node.js >= 22.18 (ES modules, built-in `node --test`)
- Git
- [Tirion](https://github.com/tirioncode/tirion) connected to a model provider
- Omega CLI (`npm i -g @future-agi/omega` then `omega setup`)
- SonarQube Cloud account (free for public repos; checked directly via Web API — Tirion Vortex is not required)
- Python / `pytest` inside the `isso` fork for test verification

## Setup
1. Fork `isso-comments/isso` and clone it next to this repository:
   ```
   git clone https://github.com/<your-username>/isso.git ../isso
   ```
2. Install dependencies (only `@future-agi/*` packages):
   ```
   npm install
   ```
3. Copy `.env.example` to `.env` (UTF-8) and fill in your values:
   - `ISSO_REPO_PATH=../isso`
   - `SONAR_TOKEN=<your-sonarqube-token>`
   - `SONAR_ORGANIZATION=<your-org-key>`
   - `SONAR_PROJECT_KEY=<your-project-key>`
   - `GITHUB_TOKEN=` (optional)
   - `MODEL_PROVIDER=` (optional)
   - `SHIFT_HOURS=6.5`
   - `PASS_INTERVAL_MIN=30`

   Never commit `.env` or `state/`.

## Run
```
npm start          # Full nightly shift (resumes automatically if state/ exists)
npm run once       # Single pass (for testing)
npm run report     # Regenerate reports/morning-report.md from state/checkpoint.json
npm test           # Run unit tests (node --test)
```
On Windows PowerShell, if `npm.ps1` is blocked by execution policy, run `node src/index.js`, `node src/index.js --once`, `node src/report.js`, and `node --test` directly.

### Pull-the-plug crash recovery test
1. Remove `state/` to start clean (testing only).
2. Start the shift: `node src/index.js`.
3. Watch `runs/night-shift.log` until 1–2 steps are saved.
4. Close the terminal window mid-run.
5. Reopen a terminal and run `node src/index.js` again.
6. Confirm the log shows `interruption detected`, then `resuming task <id> at step N/6`, and completed steps before `N` are not repeated.

## Output
- **Structured log** (`runs/night-shift.log`):
  ```
  2026-12-20T22:06:12Z | run=2026-12-20T22-00-00Z | agent=fixer | step=4 | action=sonar gate PASSED sha=9f3c1ab task=a1b2c3 | fail=-
  ```
- **Morning Report** (`reports/morning-report.md`): Verdict summary, Shift Summary, Completed Fixes on `isso`, Crash Recovery & Failures, and Morning Human Review Queue.

## Safety guarantees
- Works only on `nightshift/<task_id>` branches in the `isso` fork; never merges into `main`.
- High-risk or security-sensitive changes (and non-`PASSED` gates) are marked `needs_review`.
- Atomic checkpoint writes (`tmp` + `fsync` + `rename`) after every step.
- SonarQube quality gate is never altered or weakened.

## Tools used
- **Tirion** — main code builder (initial project scaffold and headless `tirion --prompt` fixes on `isso`).
- **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`) — agent framework reference.
- **SonarQube Cloud** — static analysis and quality gate verification via Web API/dashboard.
- **Antigravity** — additional AI tool used to assist with planning docs, debugging Tirion's initial scaffold, hardening crash-safe infrastructure, wiring SonarQube/scheduler modules, and writing unit tests.

## License
MIT — see [LICENSE](LICENSE).
