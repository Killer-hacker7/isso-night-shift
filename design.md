# Design: isso-night-shift

There is no GUI. The "design" is the developer experience: CLI behavior, log readability, and the Morning Report, which is a bonus-prize category and the first thing judges read.

## 1. Design principles
- **Honest:** show failures plainly; never dress up a bad night.
- **Scannable:** verdict first, details after.
- **Traceable:** every claim links to a task ID, commit SHA, or log line.
- **Calm:** no emoji spam; a few status markers only.

## 2. CLI

### Commands
```
npm start              # run the full shift (resumes automatically if state exists)
npm run once           # a single pass (dev/testing)
npm run report         # regenerate reports/morning-report.md from state + log
npm test               # unit tests
```

### Console output (compact, mirrors the log)
```
[22:01:05] night-shift v1.0  run=2026-12-20T22-00-00Z  shift=6.5h
[22:01:06] inspector  pass 1: 7 findings (3 sonar, 2 deps, 2 docs)
[22:01:40] fixer      task a1b2c3 step 2/6 tirion drafting fix...
[22:06:12] fixer      task a1b2c3 step 4/6 sonar gate PASSED sha=9f3c1ab
[22:06:12] fixer      task a1b2c3 VERIFIED
```
On resume:
```
[22:31:00] RECOVERY interruption detected (lock stale since 22:24:11)
[22:31:00] RECOVERY resuming task d4e5f6 at step 4/6 (steps 1-3 skipped, already done)
```

## 3. Log format (`runs/night-shift.log`)
```
2026-12-20T22:06:12Z | run=2026-12-20T22-00-00Z | agent=fixer | step=4 | action=sonar gate PASSED sha=9f3c1ab task=a1b2c3 | fail=-
```
Rules: one line per event, fixed column order, UTC ISO timestamps, `fail=-` when no failure.

## 4. Morning Report (`reports/morning-report.md`)

### Layout
```markdown
# Night Shift Report: 2026-12-20

> **Verdict:** 5 fixes ready for review, 1 needs a human, 1 failed.
> Gate: PASSED on all verified branches. 1 crash recovered cleanly.

## 1. Shift Summary
| Start | End | Passes | Tasks seen | Verified | Needs review | Failed |
|---|---|---|---|---|---|---|
| 22:00 | 04:35 | 13 | 7 | 5 | 1 | 1 |

SonarQube gate per commit: `9f3c1ab` PASSED, `b81e0cd` PASSED ...

## 2. Completed Fixes on isso
| Task | Chore | Branch | Commit | Gate | Tests |
|---|---|---|---|---|---|

## 3. Crash Recovery & Failures
- 23:14 interruption detected; resumed task d4e5f6 at step 4/6; steps 1-3 not repeated.
- 01:02 Tirion call timed out (run=..., fail=step-2-tirion); retried once; failed; marked `failed`.

## 4. Morning Human Review Queue
| Task | Why held back | Suggested action |
|---|---|---|

---
Raw log: `runs/night-shift.log`
```

### Report writing guidelines
- Lead with the verdict in one sentence.
- Use tables for facts, short prose for explanations.
- Show what the agents did **not** do and why.
- Include exact IDs and SHAs; avoid vague phrases like "several issues".
- Target a read time under 2 minutes.

## 5. Demo video (<= 3 min)
| Time | Content |
|---|---|
| 0:00-0:30 | The chore + the Morning Report as the payoff |
| 0:30-1:05 | Tirion building the project + SonarQube gate PASSED on main |
| 1:05-2:20 | Pull-the-plug: start, show log, kill mid-job, restart, next step runs, no repeats |
| 2:20-3:00 | 6-hour timestamps in log + Morning Report held on screen |

Design tips: terminal font >= 18pt, split screen (console + log tail), highlight the "resuming at step N" line, no music with lyrics, captions for key moments.

## 6. README structure
1. What it does (2 sentences + diagram)
2. Prerequisites (Node 22.18+, Tirion, Omega CLI, SonarQube account)
3. Setup (clone, install, `.env`, fork isso)
4. Run (`npm start`) and the pull-the-plug test steps
5. Output (log + report examples)
6. Tools used (list any non-Tirion AI tools)
7. License

## 7. Social post (bonus)
Short, specific, tagged: what it does, the 6-hour run result, a screenshot of the Morning Report, "Built for the Night Shift hackathon", and tags (@SonarSource @FutureAGI_ @WeMakeDevs on X; Sonar, Future AGI, WeMakeDevs on LinkedIn).
