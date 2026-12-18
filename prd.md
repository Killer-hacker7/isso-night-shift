# PRD: isso-night-shift

## 1. One-line pitch
An unattended, crash-safe two-agent team (built on Omega, coded with Tirion, gated by SonarQube Cloud) that wakes up every night, finds maintenance chores in a fork of `isso-comments/isso`, fixes them on branches, and hands you a Morning Report.

## 2. Hackathon context
- Event: Night Shift Hackathon (WeMakeDevs x Sonar x Future AGI)
- Kickoff: Thu Dec 17, 2026, 12:01 AM IST
- Deadline: **Wed Dec 23, 2026, 11:59 PM IST**
- Winners: early January 2027

## 3. Problem
Small open-source and team projects accumulate recurring chores: code-quality issues, outdated dependencies, docs that drift from code. Nobody wants to do them, and unattended AI that edits code is only trustworthy if it is verifiable, resumable, and gated by quality checks.

**The test:** "Would a real team leave this running overnight?"

## 4. Target codebase
- Fork of `isso-comments/isso` (Python, MIT, ~5.5k non-test lines).
- Lives in a separate folder/repo from the submission repo. Agents work on **feature branches only**, never on the fork's `main`.

## 5. Users
- Maintainer who wants to wake up to reviewed, gated fix branches.
- Judges (Sonar, Future AGI, WeMakeDevs) who inspect logs, the quality gate, and the pull-the-plug test.

## 6. Goals (mapped to the 100-point scorecard)
| Category | Pts | What we must show |
|---|---|---|
| Tirion & SonarQube usage | 25 | Tirion builds the project; SonarQube issues visibly found and fixed; gate PASSED on main |
| Omega usage | 25 | Clear agent roles + handoffs; disk persistence; zero repeated work after crash; readable log |
| Tool integration (tie-breaker) | 20 | **Best tier:** Omega hands every code change to Tirion (`tirion --prompt`); nothing merges until SonarQube passes |
| Practical usefulness | 20 | Real recurring chore, trustworthy verifiable output |
| Demo video | 10 | <= 3 min, shows Tirion, SonarQube, agents, pull-the-plug |

Bonus: Best Morning Report, Best Social Post (X + LinkedIn), star `future-agi/omega`.

## 7. Functional requirements
### FR1 Inspector Agent
- Scans the isso fork for: SonarQube issues, outdated Python dependencies, docs-to-code mismatches.
- Assigns each finding a **deterministic task ID** (hash of type + file + rule/description).
- Writes the queue to `state/checkpoint.json`.

### FR2 Fixer/Verifier Agent
- Reads pending tasks from the checkpoint.
- For each task: create a clean branch on the isso fork, invoke `tirion --prompt "<task>"` headless, run tests, check SonarQube status, record commit SHA + gate result.
- Tasks failing verification are marked `needs_review`, never merged.

### FR3 Crash-safe state
- State written to disk after every step (atomic write: temp file + rename).
- On restart: log the interruption, read checkpoint, resume at the exact next step with no repeated completed work.

### FR4 Nightly scheduler
- Runs repeated passes across the >= 6 hour window. Every pass logs a timestamp and result, even when zero findings.

### FR5 Logging
- Append structured lines to `runs/night-shift.log`: `run_id | timestamp | agent_role | step_no | action | failure_step_id`.
- Gate status is logged next to the commit SHA it applies to.

### FR6 Morning Report
- `reports/morning-report.md` generated at end of shift with four sections: Shift Summary, Completed Fixes, Crash Recovery & Failures, Human Review Queue. Must be honest about failures.

## 8. Non-functional requirements
- Runs unattended >= 6 consecutive hours, no interactive prompts.
- No secrets committed. `.env.example` only.
- SonarQube Cloud quality gate on `main` PASSED, gate never weakened.
- Setup and run documented in README.

## 9. Deliverables
1. Public GitHub repo `isso-night-shift` (created after kickoff, open-source license, README)
2. SonarQube Cloud public project link, gate PASSED
3. Committed `runs/` log spanning >= 6 hours
4. Demo video <= 3 min
5. Feedback form completed
6. Optional: X + LinkedIn posts, star `future-agi/omega`

## 10. Out of scope
- Auto-merging to the isso fork's `main`.
- Web UI/dashboard.
- Multi-repo support.
- Any non-Tirion AI tool as main builder (if one is used, list it in README).

## 11. Success criteria
- Pull-the-plug drill shows resume at the next step with zero repeats.
- >= 3 real fixes on isso branches, each with a SonarQube/test result.
- Morning Report readable in under 2 minutes.
