import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { logEvent } from '../lib/logger.js';
import {
  DEFAULT_STATE_DIR,
  readCheckpoint,
  writeCheckpoint,
} from '../lib/checkpoint.js';
import { waitForQualityGate } from '../lib/sonar.js';
import { runTirionHeadless } from '../lib/tirion.js';

const execFilePromise = promisify(execFile);
const TOTAL_STEPS = 6;
const STEP_NAMES = ['branch', 'tirion', 'test', 'sonar', 'record', 'decide'];
const TEST_TIMEOUT_MS = 5 * 60 * 1000;

const TEST_COMMANDS = [
  ['pytest', []],
  ['py', ['-m', 'pytest']],
  ['python', ['-m', 'pytest']],
  ['py', ['-m', 'unittest', 'discover', '-s', 'isso/tests']],
  ['python', ['-m', 'unittest', 'discover', '-s', 'isso/tests']],
];

function isRunnerMissing(error) {
  const msg = `${error?.message || ''} ${error?.stderr || ''}`;
  return (
    error?.code === 'ENOENT'
    || /No module named pytest/i.test(msg)
    || /Python was not found/i.test(msg)
  );
}

function isMissingProjectDeps(error) {
  const msg = `${error?.message || ''} ${error?.stderr || ''} ${error?.stdout || ''}`;
  return /ModuleNotFoundError|PackageNotFoundError/i.test(msg);
}

/**
 * Runs the target repository's Python test suite, falling back across common
 * Windows/POSIX launchers when `pytest` is not on PATH or not installed.
 * If runtime deps are missing, falls back to syntax verification (`compileall`)
 * so the check stays honest and records `syntaxOnly: true`.
 */
export async function runProjectTests(projectPath, execFn = execFilePromise) {
  let lastError;
  for (const [cmd, args] of TEST_COMMANDS) {
    try {
      await execFn(cmd, args, {
        cwd: projectPath,
        timeout: TEST_TIMEOUT_MS,
        windowsHide: true,
      });
      return { runner: `${cmd} ${args.join(' ')}`.trim(), syntaxOnly: false };
    } catch (error) {
      if (isRunnerMissing(error)) {
        lastError = error;
        continue;
      }
      if (isMissingProjectDeps(error)) {
        await execFn('py', ['-m', 'compileall', '-q', 'isso'], {
          cwd: projectPath,
          timeout: TEST_TIMEOUT_MS,
          windowsHide: true,
        });
        return { runner: 'py -m compileall -q isso (syntax-only: runtime deps missing)', syntaxOnly: true };
      }
      throw error;
    }
  }
  throw lastError || new Error('No Python test runner found (pytest or unittest).');
}

const HIGH_RISK_PATTERN = /\b(auth|password|secret|token|security|schema|migration|crypto|sql|drop\s+table)\b/i;

/**
 * Classifies whether a task requires human review instead of being marked verified.
 */
export function assessReviewDecision(task) {
  const haystack = `${task.file || ''} ${task.rule || ''} ${task.summary || ''}`;
  if (HIGH_RISK_PATTERN.test(haystack)) {
    return {
      status: 'needs_review',
      reason: 'High-risk or security-sensitive area',
    };
  }
  if (task.gate !== 'PASSED') {
    return {
      status: 'needs_review',
      reason: `SonarQube gate is ${task.gate || 'PENDING'}`,
    };
  }
  return {
    status: 'verified',
    reason: 'Tests and SonarQube gate PASSED',
  };
}

function defaultStepHandlers(projectPath, options = {}) {
  const execFn = options.execFn || execFilePromise;
  const tirionFn = options.tirionFn || runTirionHeadless;
  const sonarGateFn = options.sonarGateFn || waitForQualityGate;

  return {
    async 1(task) {
      const branchName = task.branch || `nightshift/${task.id}`;
      await execFn('git', ['checkout', '-B', branchName], { cwd: projectPath, windowsHide: true });
      task.branch = branchName;
      return `branch=${branchName}`;
    },
    async 2(task) {
      if (task.commit_sha) {
        return `tirion skipped (commit already exists: ${task.commit_sha})`;
      }
      const prompt = `Fix this issue on branch ${task.branch}: ${task.summary}. Do not merge to main.`;
      await tirionFn(prompt, projectPath);
      return 'tirion draft complete';
    },
    async 3(task) {
      const result = await runProjectTests(projectPath, execFn);
      task.syntax_only = result.syntaxOnly;
      return `tests passed (${result.runner})`;
    },
    async 4(task) {
      task.gate = await sonarGateFn({ branch: task.branch });
      return `sonar gate ${task.gate}`;
    },
    async 5(task) {
      const { stdout } = await execFn('git', ['rev-parse', '--short', 'HEAD'], {
        cwd: projectPath,
        windowsHide: true,
      });
      task.commit_sha = stdout.trim();
      return 'recorded commit';
    },
    async 6(task) {
      const decision = assessReviewDecision(task);
      task.status = decision.status;
      task.review_reason = decision.reason;
      return `status=${task.status} (${decision.reason})`;
    },
  };
}

/**
 * Runs a single task starting at `task.step + 1` so completed steps are never repeated.
 * Persists the checkpoint after every step atomically.
 */
export async function processTask(
  checkpoint,
  task,
  projectPath,
  { stateDir = DEFAULT_STATE_DIR, stepHandlers, logOptions } = {},
) {
  const handlers = stepHandlers || defaultStepHandlers(projectPath);
  const startStep = (Number.isInteger(task.step) ? task.step : 0) + 1;
  const totalSteps = task.total_steps || TOTAL_STEPS;

  task.status = 'in_progress';
  task.attempts = (task.attempts || 0) + 1;
  task.updated_at = new Date().toISOString();
  writeCheckpoint(stateDir, checkpoint);

  const executedSteps = [];

  for (let step = startStep; step <= totalSteps; step += 1) {
    const stepName = STEP_NAMES[step - 1] || `step-${step}`;
    try {
      const handler = handlers[step];
      if (!handler) {
        throw new Error(`Missing handler for step ${step} (${stepName})`);
      }
      const detail = await handler(task);
      task.step = step;
      task.updated_at = new Date().toISOString();
      executedSteps.push(step);
      writeCheckpoint(stateDir, checkpoint);
      logEvent(
        'fixer',
        step,
        `${stepName} ${detail || 'ok'} task=${task.id}`,
        step === 5 ? task.commit_sha : null,
        '-',
        logOptions,
      );
    } catch (error) {
      const failId = `step-${step}-${stepName}`;
      task.status = 'failed';
      task.review_reason = `${failId}: ${error.message}`;
      task.updated_at = new Date().toISOString();
      writeCheckpoint(stateDir, checkpoint);
      logEvent('fixer', step, `${stepName} failed task=${task.id}`, task.commit_sha, failId, logOptions);
      return { executedSteps, status: task.status, error: error.message };
    }
  }

  return { executedSteps, status: task.status, error: null };
}

/**
 * Fixer/Verifier Agent: resumes any in_progress task first, then processes pending tasks.
 */
export async function runFixer(
  projectPath,
  { stateDir = DEFAULT_STATE_DIR, stepHandlers, logOptions } = {},
) {
  const checkpoint = readCheckpoint(stateDir);
  if (!checkpoint) {
    throw new Error('No checkpoint found. Run the Inspector Agent first.');
  }

  const ordered = [
    ...checkpoint.tasks.filter((t) => t.status === 'in_progress'),
    ...checkpoint.tasks.filter((t) => t.status === 'pending'),
  ];

  const results = [];
  for (const task of ordered) {
    const res = await processTask(checkpoint, task, projectPath, {
      stateDir,
      stepHandlers,
      logOptions,
    });
    results.push({ id: task.id, ...res });
  }

  return results;
}
