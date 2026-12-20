# Tasks: isso-night-shift

Deadline: **Wed Dec 23, 2026, 11:59 PM IST**. Today is Fri Dec 18. Plan backwards: the 6-hour unattended shift must start no later than the night of **Dec 21** to leave a buffer for the video and submission.

Legend: `[ ]` todo, `[x]` done. Update this file after every session.

## Suggested calendar
| Day | Goal |
|---|---|
| Fri Dec 18 | Phase 0-1: setup, repo, SonarQube |
| Sat Dec 19 | Phase 2-3: agents + checkpoint |
| Sun Dec 20 | Phase 4: Tirion/Sonar integration, tests, pull-the-plug drill, dry run |
| Mon Dec 21 | Phase 5: **6-hour shift** (start evening) |
| Tue Dec 22 | Phase 6-7: report polish, video, posts |
| Wed Dec 23 | Submit early (target before 6 PM IST) |

## Phase 0: Prerequisites
- [x] Confirm Node.js >= 22.18 and Git installed
- [x] Register for the Night Shift hackathon on WeMakeDevs (each member individually)
- [x] Install Tirion (Windows: use the PowerShell install steps from the Tirion repo) and connect a model provider
- [x] `npm i -g @future-agi/omega` then `omega setup`
- [x] Star `future-agi/omega` on GitHub (bonus draw)
- [x] Fork `isso-comments/isso`, clone next to the submission repo, confirm its tests run locally

## Phase 1: Submission repo + SonarQube
- [x] Create `isso-night-shift` (after Dec 17 12:01 AM IST), `git init -b main`
- [x] Add MIT LICENSE and `.gitignore` (`.env`, `state/`, `node_modules/`)
- [x] Add `.env.example`
- [x] Push as a **public** GitHub repo
- [x] Import into SonarQube Cloud (GitHub login, public project)
- [x] Add `sonar-project.properties`; do not change the quality gate
- [ ] Confirm SonarQube Cloud API/dashboard works directly (Vortex skipped — requires a paid subscription, not needed)
- [ ] Confirm first scan shows gate PASSED

## Phase 2: Scaffold with the one-prompt starter
- [x] Paste the starter prompt into Tirion (see `memory.md`), let it plan first
- [x] Verify only `@future-agi/*` packages installed (no `@omega`)
- [x] Review cookbook references: 39 crash-safe, 41 nightly scheduled, 52 supervise CLI subagents, 46 planner-solver-verifier
- [x] Project structure matches `architecture.md`

## Phase 3: Core infrastructure
- [x] `lib/checkpoint.js`: atomic writes, load/save, task upsert
- [x] Deterministic task ID function + unit tests
- [x] Lock file with heartbeat + stale-lock detection
- [x] `lib/logger.js` with required line format
- [x] Resume logic: continue at `step + 1`, skip completed steps
- [x] Tests: resume at step 4 does not re-run steps 1-3

## Phase 4: Agents + tool integration
- [x] Inspector: SonarQube issues fetch
- [x] Inspector: `pip list --outdated` check
- [x] Inspector: docs-vs-code mismatch heuristic
- [x] Inspector: dedupe against existing checkpoint
- [x] `lib/tirion.js`: headless wrapper (`tirion --prompt`) with timeout/retry, non-interactive
- [x] Fixer: 6 steps (branch, tirion, test, sonar, record, decide)
- [x] Gate check never blocks on interactive input
- [x] Scheduler: repeated passes for `SHIFT_HOURS`, log each pass even with 0 findings
- [x] Human review queue rules (risky/ambiguous => `needs_review`)

## Phase 5: Report + README
- [x] `report.js` renders the four-section Morning Report
- [x] Sample report generated from a real short run
- [x] README per `design.md` structure, with the pull-the-plug steps
- [x] List any non-Tirion AI tools used (e.g., Antigravity) in README

## Phase 6: Verification
- [ ] Push to `main`, SonarQube gate PASSED, zero open blocker issues
- [ ] Secret scan of repo (`git log -p | grep -i token`, check `.env` ignored)
- [ ] 30-min dry run on the isso fork, review log and report
- [ ] **Pull-the-plug drill**: start, wait for 1-2 steps saved, kill terminal, restart, confirm resume at next step with no repeats; save screen recording
- [ ] Disable sleep, plug in power, free disk space, close other heavy apps

## Phase 7: The 6-hour unattended shift
- [ ] Final commit pushed and gate green before starting
- [ ] Start shift, note start time; **do not touch** anything for >= 6 consecutive hours
- [ ] Afterwards: verify log timestamps span >= 6h, generate Morning Report
- [ ] Scrub `runs/` of secrets/private paths, then commit safe portions

## Phase 8: Submission assets
- [ ] Record demo video <= 3 min per storyboard in `design.md`
- [ ] Upload video (YouTube unlisted/public), test the link in a private window
- [ ] Post on X and LinkedIn with required tags; save both URLs
- [ ] Complete the feedback form (what worked / broke / missing for Tirion and Omega)
- [ ] Submit on the WeMakeDevs Night Shift project page: repo, SonarQube link, log, video, post links

## Final pre-flight checklist
- [ ] Repo public, created after kickoff, MIT license, README complete
- [ ] No secrets or private checkpoints committed
- [ ] SonarQube gate PASSED on main, unmodified
- [ ] 6-hour unattended log committed
- [ ] No interactive prompt answered during the run
- [ ] Video <= 3 min and shows Tirion, SonarQube, agents, pull-the-plug, 6h log, Morning Report
- [ ] Feedback form done; bonus entries added
