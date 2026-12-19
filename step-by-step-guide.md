# Step-by-Step Guide: Night Shift Hackathon

**Deadline: Wed Dec 23, 2026, 11:59 PM IST.** Today is Fri Dec 18.

## How to read this guide
- 🧍 **YOU** = you must do this by hand (accounts, logins, clicks, recordings).
- 🤖 **ANTIGRAVITY** = you give it a prompt and it does the work.
- ✅ **CHECK** = how to know the step worked.

## The big picture (in simple words)
You are building a "night worker" program. Every night it:
1. Looks at a copy (fork) of a Python project called **isso**, and finds small problems.
2. Uses **Tirion** (an AI coder) to fix each problem on a separate branch.
3. Asks **SonarQube** (a code checker) if the fix is good.
4. Saves its progress to disk, so if it crashes it continues where it stopped.
5. Writes a **Morning Report** when done.

Two tools are required: **Tirion** (builds the project) and **Omega** (runs the agents).
Antigravity can help, but **Tirion must be the main builder**, and you must mention Antigravity in the README.

---

## DAY 1 (Fri Dec 18): Setup

### Step 1. 🧍 Check your computer
Open a terminal (PowerShell on Windows) and run:
```
node -v
git --version
```
- ✅ Node must be **22.18 or higher**. If not, install the latest LTS from nodejs.org.
- ✅ Git must show a version number. If not, install from git-scm.com.

### Step 2. 🧍 Register for the hackathon
- Go to the WeMakeDevs Night Shift page and register (every team member registers separately).
- ✅ You should get a confirmation.

### Step 3. 🧍 Create accounts
- **GitHub** (you probably have one).
- **SonarQube Cloud**: sign up with your GitHub account (free for public projects).
- A **model provider** for Tirion and Omega: an API key, or ChatGPT / GitHub Copilot sign-in, or a local model (Ollama / LM Studio).
- Keep keys private. Never paste them into files that go to GitHub.

### Step 4. 🧍 Install Tirion
- Mac/Linux:
```
curl -fsSL https://raw.githubusercontent.com/tirioncode/tirion/main/install.sh | sh
```
- Windows: open the Tirion GitHub repo and follow its **PowerShell install** steps.
- Open Tirion and connect your model provider.
- ✅ Tirion opens and can answer a test message.

### Step 5. 🧍 Install Omega
```
npm i -g @future-agi/omega
omega setup
```
Follow the questions to connect your model.
- ✅ `omega --help` shows commands.
- ⚠️ Only use packages from `@future-agi`. **Never** `@omega`.

### Step 6. 🧍 Star Omega on GitHub (bonus entry)
- Open github.com/future-agi/omega and click **Star**.

### Step 7. 🧍 Fork the isso project
1. Open github.com/isso-comments/isso and click **Fork**.
2. Make a work folder, for example `night-shift-work`.
3. Clone your fork inside it:
```
cd night-shift-work
git clone https://github.com/YOUR-USERNAME/isso.git
```
- ✅ You now have `night-shift-work/isso`.

### Step 8. 🧍 Create the submission repo
This must be created **after Dec 17, 12:01 AM IST** (already true).
```
cd night-shift-work
mkdir isso-night-shift
cd isso-night-shift
git init -b main
```
1. Copy the 6 files (`prd.md`, `architecture.md`, `rules.md`, `design.md`, `tasks.md`, `memory.md`) into `isso-night-shift`.
2. Add an **MIT LICENSE** file (on GitHub, choose MIT when creating the repo, or ask Antigravity to add it).
3. On GitHub, create a **new PUBLIC repo** called `isso-night-shift` and push:
```
git add .
git commit -m "docs: add project planning files"
git remote add origin https://github.com/YOUR-USERNAME/isso-night-shift.git
git push -u origin main
```
- ✅ The repo is visible on GitHub and public.

### Step 9. 🧍 Connect SonarQube Cloud
1. Log in to SonarQube Cloud with GitHub.
2. Click **Import** and choose `isso-night-shift`.
3. Choose the default/standard quality gate. **Never edit or weaken the gate.**
4. Note your **organization key** and **project key**.
5. Create a **token** (My Account > Security) and keep it private.

### Step 10. Verify SonarQube Cloud directly (no Vortex needed)
Tirion Vortex requires a paid subscription and is **not mandatory**. Instead of `/config vortex`:
1. Use SonarQube Cloud directly (free for public projects) via the web dashboard or its Web API (`SONAR_TOKEN`).
2. After pushing code, check the SonarQube Cloud scan/quality gate result.
3. If any issues appear, pass the issue details to Tirion to fix them.
- ✅ You can view your project and quality gate status in SonarQube Cloud.

---

## DAY 2 (Sat Dec 19): Build the project

### Step 11. 🧍 Open the project in Antigravity
- Open the folder `isso-night-shift` in Antigravity.
- First message to Antigravity:

> 🤖 **PROMPT 1:** "Read prd.md, architecture.md, rules.md, design.md, tasks.md and memory.md in this folder. Summarize the project in 10 lines and list what you will do first. Do not write code yet."

- ✅ The summary matches: two agents, Tirion for fixes, SonarQube gate, crash-safe checkpoints.

### Step 12. 🧍 Create the code with Tirion (main builder)
Open **Tirion** in the same folder and paste the **starter prompt** from `memory.md` (the section "Starter prompt"). Let it make a plan first, then build.
- ✅ CHECK: the project has `package.json`, only `@future-agi/*` packages, and folders like `src/`, `runs/`.
- ✅ Run `npm install` if Tirion didn't.

### Step 13. 🤖 Antigravity: build the core parts
Give Antigravity these prompts one by one. After each, run `npm test` and look at the result.

> **PROMPT 2:** "Follow rules.md. Create src/lib/checkpoint.js with atomic writes (write temp file, then rename), task upsert, and load/save. Add unit tests with node:test."

> **PROMPT 3:** "Create deterministic task IDs (hash of type + file + rule). Add tests proving the same input always gives the same ID."

> **PROMPT 4:** "Create src/lib/logger.js that appends lines to runs/night-shift.log in the exact format in design.md."

> **PROMPT 5:** "Create the lock file with heartbeat and stale-lock detection, and the resume logic: after a crash, continue at the next step and skip completed steps. Add a test that resumes at step 4 of 6 and proves steps 1-3 are not repeated."

- ✅ CHECK: `npm test` passes.

### Step 14. 🧍 Commit and push after each piece
```
git add .
git commit -m "feat: checkpoint and logger"
git push
```

---

## DAY 3 (Sun Dec 20): Agents and Tirion/SonarQube connection

### Step 15. 🧍 Fill in your `.env`
Copy `.env.example` to `.env` and fill in your values:
```
ISSO_REPO_PATH=../isso
SONAR_TOKEN=your_token
SONAR_ORGANIZATION=your_org_key
SONAR_PROJECT_KEY=your_project_key
```
- ✅ Make sure `.env` is in `.gitignore`. **Never commit it.**

### Step 16. 🤖 Antigravity: build the agents

> **PROMPT 6:** "Build the Inspector agent: it scans the isso fork for SonarQube issues, outdated pip packages, and docs-code mismatches, gives each finding a deterministic ID, and saves tasks to the checkpoint. Skip tasks that already exist."

> **PROMPT 7:** "Build src/lib/tirion.js: a wrapper that runs `tirion --prompt "<task>"` in the isso folder, non-interactive, with a timeout and max 2 retries. Log failures."

> **PROMPT 8:** "Build the Fixer/Verifier agent with 6 steps: branch, tirion, test, sonar, record, decide. Save the checkpoint after every step. Never merge. Mark risky or unclear tasks as needs_review."

> **PROMPT 9:** "Build the scheduler: repeated passes until SHIFT_HOURS has passed. Every pass logs a timestamp, even with zero findings."

> **PROMPT 10:** "Build report.js that writes reports/morning-report.md with the four sections from design.md. Be honest about failures."

> **PROMPT 11:** "Write README.md following the README structure in design.md. Include the pull-the-plug test steps and list Antigravity as an additional tool."

### Step 17. 🧍 Run a quick test pass
```
npm run once
```
- ✅ CHECK: a line appears in `runs/night-shift.log`, `state/checkpoint.json` exists, a report is created.
- If something breaks, paste the error to Antigravity: "Fix this error following rules.md."
- Fixes to code quality issues from SonarQube: ask **Tirion** to fix them (it must stay the main builder).

### Step 18. 🧍 Check SonarQube
- Push to `main`, open SonarQube Cloud.
- ✅ Quality gate must say **PASSED**. If it fails, open the issues list and ask Tirion to fix them. Never change the gate.

### Step 19. 🧍 30-minute dry run
```
npm start
```
Let it run for ~30 minutes without touching it. Then read the log and the report.
- ✅ Log lines look right, report is readable.

---

## DAY 3-4: Pull-the-plug test (most important)

### Step 20. 🧍 Do the crash drill (and record your screen)
1. Delete old state so you start clean (only for testing): remove `state/`.
2. Start: `npm start`
3. Watch `runs/night-shift.log`. Wait until 1-2 steps are saved.
4. **Close the terminal window** while it is working.
5. Open a new terminal and run `npm start` again.
6. ✅ CHECK: the log says "interruption detected", then "resuming task X at step N", and steps before N are **not** repeated.
- If it repeats work, tell Antigravity: "Resume repeats completed steps. Fix checkpoint resume logic and add a test."
- Save the screen recording. You'll use it in the video.

---

## DAY 4 (Mon Dec 21): The 6-hour shift

### Step 21. 🧍 Prepare the computer
- Plug in power.
- Turn off sleep (Windows: Settings > System > Power > Screen and sleep > Never).
- Close heavy apps. Check free disk space and your API quota.
- Make sure all code is pushed and SonarQube gate is **PASSED**.
- Clean old test data: remove old `state/` and `runs/` files.

### Step 22. 🧍 Start the shift and note the time
```
npm start
```
Write down the start time.

### Step 23. 🧍 DO NOT TOUCH ANYTHING for 6+ hours
- Do not answer prompts, edit code, or restart it manually.
- If you intervene, the run may not count.
- Go sleep, eat, relax.

### Step 24. 🧍 After the shift
- ✅ CHECK: log timestamps span **at least 6 hours in a row**.
- Open `reports/morning-report.md` and read it.
- Look in `runs/` for secrets or personal info. Remove anything private.
- Commit the safe logs and the report:
```
git add runs reports
git commit -m "docs: add 6-hour shift log and morning report"
git push
```
- ✅ Check that SonarQube is still **PASSED**.

---

## DAY 5 (Tue Dec 22): Video, posts, polish

### Step 25. 🧍 Record the demo video (3 minutes max)
Use this plan:
| Time | Show |
|---|---|
| 0:00-0:30 | The chore + the Morning Report |
| 0:30-1:05 | Tirion working + SonarQube PASSED on main |
| 1:05-2:20 | Pull-the-plug test: start, show log, close terminal, restart, resume |
| 2:20-3:00 | 6-hour timestamps in the log + Morning Report on screen |
- Use a big font so judges can read it.
- Upload (YouTube unlisted or public) and test the link in a private window.

### Step 26. 🧍 Social posts (bonus)
Post on **X** and **LinkedIn**: what you built, "for the Night Shift hackathon", a screenshot of the Morning Report.
- X tags: @SonarSource @FutureAGI_ @WeMakeDevs
- LinkedIn tags: Sonar, Future AGI, WeMakeDevs
- Save both post links.

### Step 27. 🧍 Feedback form
Fill the short form: what worked, what broke, and what is missing in Tirion and Omega. Be honest and specific.

### Step 28. 🤖 Antigravity: final README polish

> **PROMPT 12:** "Review README.md against rules.md and design.md. Check setup steps work from scratch, list all tools used, and confirm no secrets are in the repo. Report problems only, do not change the SonarQube config."

---

## DAY 6 (Wed Dec 23): Submit early

### Step 29. 🧍 Final checklist
- [ ] Repo is public, has MIT license and a README with setup/run steps
- [ ] Repo was created after Dec 17, 12:01 AM IST
- [ ] No secrets or private checkpoints in the repo
- [ ] SonarQube gate PASSED on `main`, unchanged
- [ ] 6-hour log committed
- [ ] No prompt was answered during the shift
- [ ] Demo video link works, 3 minutes or less
- [ ] Antigravity (and any other AI tool) listed in the README
- [ ] Feedback form done
- [ ] Omega starred, social post links ready

### Step 30. 🧍 Submit
Go to the WeMakeDevs Night Shift project page and submit: repo link, SonarQube link, log, video, and post links.
**Aim to finish before 6 PM IST. The hard deadline is 11:59 PM IST.**

---

## Quick troubleshooting
| Problem | What to do |
|---|---|
| Tirion not found | Reopen terminal; check install steps for your OS |
| SonarQube gate fails | Open issues list, ask Tirion to fix them; never edit the gate |
| Resume repeats work | Ask Antigravity to fix checkpoint logic and add a test |
| Computer sleeps in the shift | Turn off sleep, plug in power, restart the shift |
| Accidentally touched it during the shift | Start a new 6-hour shift (leave enough time) |
| Token leaked to GitHub | Revoke the token right away, create a new one, remove it from the repo history |

## Who does what (summary)
| 🧍 You | 🤖 Antigravity / Tirion |
|---|---|
| Accounts, installs, logins, tokens | Writes the code from your prompts |
| Fork, create repos, push to GitHub | Writes tests and README |
| Run commands, watch results | Fixes bugs when you paste errors |
| Pull-the-plug test | Tirion: main code builder + fixes isso |
| 6-hour shift (hands off!) | |
| Video, posts, form, submit | |
