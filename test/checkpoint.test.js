import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import {
  acquireLock,
  createEmptyCheckpoint,
  createTaskId,
  findResumeTarget,
  heartbeatLock,
  readCheckpoint,
  readLock,
  releaseLock,
  upsertTask,
  writeCheckpoint,
} from '../src/lib/checkpoint.js';
import { processTask } from '../src/agents/fixer.js';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isso-night-shift-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('createTaskId', () => {
  it('returns the same 12-char hex ID for identical inputs', () => {
    const first = createTaskId('sonar_issue', 'isso/db.py', 'python:S1234', 42);
    const second = createTaskId('sonar_issue', 'isso/db.py', 'python:S1234', 42);
    assert.equal(first, second);
    assert.match(first, /^[0-9a-f]{12}$/);
  });

  it('returns different IDs for different inputs', () => {
    const a = createTaskId('sonar_issue', 'isso/db.py', 'python:S1234', 42);
    const b = createTaskId('sonar_issue', 'isso/db.py', 'python:S9999', 42);
    assert.notEqual(a, b);
  });
});

describe('checkpoint persistence', () => {
  it('writes atomically and reads back identical data with no leftover .tmp file', () => {
    const dir = makeTempDir();
    const cp = createEmptyCheckpoint('2026-12-19T12-00-00Z');
    upsertTask(cp, {
      type: 'sonar_issue',
      file: 'isso/core.py',
      rule: 'python:S100',
      line_hint: 10,
      summary: 'Rename function',
    });

    assert.equal(writeCheckpoint(dir, cp), true);
    assert.equal(fs.existsSync(path.join(dir, 'checkpoint.json.tmp')), false);
    assert.deepEqual(readCheckpoint(dir), cp);
  });

  it('dedupes tasks by deterministic ID without overwriting progress', () => {
    const cp = createEmptyCheckpoint('run-1');
    const candidate = {
      type: 'dep_outdated',
      file: 'requirements.txt',
      rule: 'werkzeug',
      line_hint: 1,
      summary: 'Upgrade werkzeug',
    };

    const first = upsertTask(cp, candidate);
    assert.equal(first.inserted, true);
    first.task.status = 'verified';
    first.task.step = 6;

    const second = upsertTask(cp, candidate);
    assert.equal(second.inserted, false);
    assert.equal(cp.tasks.length, 1);
    assert.equal(cp.tasks[0].status, 'verified');
    assert.equal(cp.tasks[0].step, 6);
  });
});

describe('lock file and stale detection', () => {
  it('detects a stale lock after crash and updates heartbeat', () => {
    const dir = makeTempDir();
    const staleLock = {
      pid: 999999,
      run_id: 'old-run',
      started_at: '2026-12-19T00:00:00.000Z',
      heartbeat_at: '2026-12-19T00:01:00.000Z',
    };
    fs.writeFileSync(path.join(dir, 'lock.json'), JSON.stringify(staleLock));

    const result = acquireLock(dir, 'new-run', {
      staleMs: 60_000,
      nowMs: Date.parse('2026-12-19T01:00:00.000Z'),
    });
    assert.equal(result.interrupted, true);
    assert.equal(result.staleSince, staleLock.heartbeat_at);

    assert.equal(heartbeatLock(dir, Date.parse('2026-12-19T01:02:00.000Z')), true);
    assert.equal(readLock(dir).heartbeat_at, '2026-12-19T01:02:00.000Z');

    releaseLock(dir);
    assert.equal(readLock(dir), null);
  });
});

describe('resume logic', () => {
  it('resumes an in-progress task at step 4 of 6 and does not repeat steps 1-3', async () => {
    const stateDir = makeTempDir();
    const logDir = makeTempDir();
    const cp = createEmptyCheckpoint('resume-run');
    const { task } = upsertTask(cp, {
      type: 'sonar_issue',
      file: 'isso/views.py',
      rule: 'python:S3776',
      line_hint: 88,
      summary: 'Reduce cognitive complexity',
    });

    // Simulate crash after step 3 completed.
    task.status = 'in_progress';
    task.step = 3;
    task.branch = `nightshift/${task.id}`;
    writeCheckpoint(stateDir, cp);

    const resumeTarget = findResumeTarget(readCheckpoint(stateDir));
    assert.equal(resumeTarget.task.id, task.id);
    assert.equal(resumeTarget.nextStep, 4);
    assert.deepEqual(resumeTarget.skippedSteps, [1, 2, 3]);

    const called = [];
    const handlers = {};
    for (let s = 1; s <= 6; s += 1) {
      handlers[s] = async (t) => {
        called.push(s);
        if (s === 4) t.gate = 'PASSED';
        if (s === 5) t.commit_sha = 'abc1234';
        if (s === 6) t.status = 'verified';
        return `step-${s}-ok`;
      };
    }

    const result = await processTask(cp, task, stateDir, {
      stateDir,
      stepHandlers: handlers,
      logOptions: { logDir, runId: 'resume-run' },
    });

    assert.deepEqual(called, [4, 5, 6]);
    assert.deepEqual(result.executedSteps, [4, 5, 6]);
    assert.equal(result.status, 'verified');

    const saved = readCheckpoint(stateDir);
    assert.equal(saved.tasks[0].step, 6);
    assert.equal(saved.tasks[0].status, 'verified');
    assert.equal(saved.tasks[0].gate, 'PASSED');
    assert.equal(saved.tasks[0].commit_sha, 'abc1234');
  });
});
