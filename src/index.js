import { loadEnvFile } from './lib/env.js';
import { runInspector, scanDocsMismatches, scanOutdatedDeps } from './agents/inspector.js';
import { runFixer, runProjectTests } from './agents/fixer.js';
import {
  DEFAULT_STATE_DIR,
  acquireLock,
  findResumeTarget,
  getRunId,
  heartbeatLock,
  readCheckpoint,
  releaseLock,
  writeCheckpoint,
} from './lib/checkpoint.js';
import { logEvent } from './lib/logger.js';
import { createNightShiftTeam, createOmegaMemory, recordOmegaEvent } from './lib/omega.js';
import { fetchSonarIssues, waitForQualityGate } from './lib/sonar.js';
import { runTirionHeadless } from './lib/tirion.js';
import { DEFAULT_REPORT_PATH, writeMorningReport } from './report.js';
import { runScheduler } from './scheduler.js';

loadEnvFile('.env');

const PROJECT_PATH = process.env.ISSO_REPO_PATH || '../isso';
const ONCE_MODE = process.argv.includes('--once');
const SHIFT_HOURS = Number(process.env.SHIFT_HOURS || 6.5);
const PASS_INTERVAL_MIN = Number(process.env.PASS_INTERVAL_MIN || 30);

const omegaTeam = createNightShiftTeam({
  scanSonarFn: fetchSonarIssues,
  scanDepsFn: () => scanOutdatedDeps(PROJECT_PATH),
  scanDocsFn: () => scanDocsMismatches(PROJECT_PATH),
  runTirionFn: runTirionHeadless,
  runTestsFn: () => runProjectTests(PROJECT_PATH),
  checkGateFn: waitForQualityGate,
});
const omegaMemory = createOmegaMemory(DEFAULT_STATE_DIR);

async function handleRecovery(existing, staleSince) {
  const msg = `interruption detected (lock stale since ${staleSince})`;
  console.log(`[RECOVERY] ${msg}`);
  logEvent('orchestrator', 0, msg);
  await recordOmegaEvent(omegaMemory, {
    runId: existing?.run_id,
    role: 'orchestrator',
    summary: msg,
    tags: ['recovery'],
  });

  if (!existing) {
    return;
  }

  const resume = findResumeTarget(existing);
  existing.interruptions = existing.interruptions || [];
  existing.interruptions.push({
    detected_at: new Date().toISOString(),
    resumed_task: resume?.task.id || null,
    resumed_step: resume?.nextStep || null,
  });
  writeCheckpoint(DEFAULT_STATE_DIR, existing);

  if (resume) {
    const skipText = resume.skippedSteps.length > 0
      ? ` (steps ${resume.skippedSteps.join(',')} skipped)`
      : '';
    const resumeMsg = `resuming task ${resume.task.id} at step ${resume.nextStep}/${resume.task.total_steps}${skipText}`;
    console.log(`[RECOVERY] ${resumeMsg}`);
    logEvent('orchestrator', resume.nextStep, resumeMsg);
    await recordOmegaEvent(omegaMemory, {
      runId: existing.run_id,
      role: 'orchestrator',
      summary: resumeMsg,
      tags: ['resume'],
    });
  }
}

async function runSinglePass() {
  const beforeCount = readCheckpoint(DEFAULT_STATE_DIR)?.tasks?.length || 0;
  const checkpoint = await runInspector(PROJECT_PATH, { stateDir: DEFAULT_STATE_DIR });
  if (!checkpoint.started_at) {
    checkpoint.started_at = new Date().toISOString();
    writeCheckpoint(DEFAULT_STATE_DIR, checkpoint);
  }
  heartbeatLock(DEFAULT_STATE_DIR);

  await runFixer(PROJECT_PATH, { stateDir: DEFAULT_STATE_DIR });
  heartbeatLock(DEFAULT_STATE_DIR);

  const latest = readCheckpoint(DEFAULT_STATE_DIR) || checkpoint;
  latest.finished_at = new Date().toISOString();
  writeCheckpoint(DEFAULT_STATE_DIR, latest);
  writeMorningReport(latest, DEFAULT_REPORT_PATH);

  const added = latest.tasks.length - beforeCount;
  const summary = `${added} new finding(s), ${latest.tasks.length} total`;
  await recordOmegaEvent(omegaMemory, {
    runId: latest.run_id,
    role: 'scheduler',
    summary: `pass ${latest.pass}: ${summary}`,
    tags: ['pass'],
  });
  return summary;
}

async function main() {
  const existing = readCheckpoint(DEFAULT_STATE_DIR);
  const runId = existing?.run_id || getRunId();
  process.env.RUN_ID = runId;

  const { interrupted, staleSince } = acquireLock(DEFAULT_STATE_DIR, runId);

  try {
    if (interrupted) {
      await handleRecovery(existing, staleSince);
    }

    heartbeatLock(DEFAULT_STATE_DIR);
    const modeLabel = ONCE_MODE ? 'single pass' : `shift=${SHIFT_HOURS}h interval=${PASS_INTERVAL_MIN}m`;
    const teamLabel = omegaTeam.agentNames.join(', ');
    console.log(`Starting night-shift run=${runId} (${modeLabel}) omega_agents=[${teamLabel}]`);
    logEvent('orchestrator', 0, `run started (${modeLabel}) omega_agents=${teamLabel}`);

    const result = await runScheduler({
      runPassFn: runSinglePass,
      shiftHours: SHIFT_HOURS,
      intervalMin: PASS_INTERVAL_MIN,
      once: ONCE_MODE,
      onHeartbeat: () => heartbeatLock(DEFAULT_STATE_DIR),
    });

    logEvent('orchestrator', 0, `run finished passes=${result.passesRun}`);
    console.log(`Run ${runId} finished (${result.passesRun} pass(es)). Report: ${DEFAULT_REPORT_PATH}`);
  } catch (error) {
    console.error(`Run ${runId} failed: ${error.message}`);
    logEvent('orchestrator', 0, 'run failed', null, error.message);
    process.exitCode = 1;
  } finally {
    releaseLock(DEFAULT_STATE_DIR);
  }
}

await main();
