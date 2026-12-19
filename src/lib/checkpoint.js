import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_STATE_DIR = 'state';
const CHECKPOINT_FILE = 'checkpoint.json';
const LOCK_FILE = 'lock.json';
const DEFAULT_STALE_MS = 5 * 60 * 1000;

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Atomic JSON write: write temp file, fsync, then rename over target.
 */
function atomicWriteJson(fullPath, data) {
  const dir = path.dirname(fullPath);
  ensureDir(dir);
  const tmpPath = `${fullPath}.tmp`;
  let fd;

  try {
    fd = fs.openSync(tmpPath, 'w');
    fs.writeFileSync(fd, JSON.stringify(data, null, 2), 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmpPath, fullPath);
    return true;
  } catch (error) {
    if (fd !== undefined) {
      fs.closeSync(fd);
    }
    if (fs.existsSync(tmpPath)) {
      fs.unlinkSync(tmpPath);
    }
    console.error(`Failed to write ${fullPath}: ${error.message}`);
    return false;
  }
}

export function createTaskId(type, file = '', rule = '', lineHint = '') {
  const payload = [type, file, rule, String(lineHint)].join('|');
  return crypto.createHash('sha1').update(payload).digest('hex').slice(0, 12);
}

export function getRunId() {
  return new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
}

export function createEmptyCheckpoint(runId = getRunId()) {
  return {
    run_id: runId,
    pass: 0,
    tasks: [],
    interruptions: [],
  };
}

export function writeCheckpoint(dir = DEFAULT_STATE_DIR, data = {}) {
  const fullPath = path.join(dir, CHECKPOINT_FILE);
  return atomicWriteJson(fullPath, data);
}

export function readCheckpoint(dir = DEFAULT_STATE_DIR) {
  const fullPath = path.join(dir, CHECKPOINT_FILE);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (error) {
    console.error(`Failed to read checkpoint: ${error.message}`);
    return null;
  }
}

/**
 * Inserts a task if its deterministic ID is not already present.
 * Existing tasks are preserved so completed/in-progress work is never reset.
 */
export function upsertTask(checkpoint, candidate) {
  const id = candidate.id || createTaskId(
    candidate.type,
    candidate.file,
    candidate.rule,
    candidate.line_hint,
  );
  const existing = checkpoint.tasks.find((t) => t.id === id);
  if (existing) {
    return { task: existing, inserted: false };
  }

  const task = {
    id,
    type: candidate.type,
    file: candidate.file || '',
    rule: candidate.rule || '',
    line_hint: candidate.line_hint ?? '',
    summary: candidate.summary,
    status: 'pending',
    step: 0,
    total_steps: candidate.total_steps || 6,
    branch: null,
    commit_sha: null,
    gate: null,
    attempts: 0,
    updated_at: new Date().toISOString(),
  };
  checkpoint.tasks.push(task);
  return { task, inserted: true };
}

export function readLock(dir = DEFAULT_STATE_DIR) {
  const fullPath = path.join(dir, LOCK_FILE);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch {
    return { corrupted: true };
  }
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Acquires state/lock.json and detects stale locks left by a crashed process.
 */
export function acquireLock(
  dir = DEFAULT_STATE_DIR,
  runId = getRunId(),
  { staleMs = DEFAULT_STALE_MS, nowMs = Date.now(), pid = process.pid } = {},
) {
  const existing = readLock(dir);
  let interrupted = false;
  let staleSince = null;

  if (existing) {
    const heartbeatMs = Date.parse(existing.heartbeat_at || '');
    const expired = Number.isNaN(heartbeatMs) || (nowMs - heartbeatMs) > staleMs;
    const dead = !existing.corrupted && !isProcessAlive(existing.pid);
    if (existing.corrupted || expired || dead) {
      interrupted = true;
      staleSince = existing.heartbeat_at || 'unknown';
    } else {
      throw new Error(`Another night-shift process is running (pid=${existing.pid}).`);
    }
  }

  const lock = {
    pid,
    run_id: runId,
    started_at: new Date(nowMs).toISOString(),
    heartbeat_at: new Date(nowMs).toISOString(),
  };
  const ok = atomicWriteJson(path.join(dir, LOCK_FILE), lock);
  if (!ok) {
    throw new Error('Failed to write lock file.');
  }
  return { interrupted, staleSince, lock };
}

export function heartbeatLock(dir = DEFAULT_STATE_DIR, nowMs = Date.now()) {
  const existing = readLock(dir);
  if (!existing || existing.corrupted) {
    return false;
  }
  existing.heartbeat_at = new Date(nowMs).toISOString();
  return atomicWriteJson(path.join(dir, LOCK_FILE), existing);
}

export function releaseLock(dir = DEFAULT_STATE_DIR) {
  const fullPath = path.join(dir, LOCK_FILE);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

/**
 * Finds the first in-progress task and computes the exact next step to run.
 */
export function findResumeTarget(checkpoint) {
  if (!checkpoint || !Array.isArray(checkpoint.tasks)) {
    return null;
  }
  const task = checkpoint.tasks.find((t) => t.status === 'in_progress');
  if (!task) {
    return null;
  }
  const completedStep = Number.isInteger(task.step) ? task.step : 0;
  const totalSteps = Number.isInteger(task.total_steps) ? task.total_steps : 6;
  const nextStep = Math.min(completedStep + 1, totalSteps);
  const skippedSteps = [];
  for (let s = 1; s <= completedStep; s += 1) {
    skippedSteps.push(s);
  }
  return { task, nextStep, skippedSteps };
}
