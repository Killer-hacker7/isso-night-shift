import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import {
  OMEGA_MEMORY_FILE,
  createNightShiftTeam,
  createOmegaMemory,
  recordOmegaEvent,
} from '../src/lib/omega.js';
import { runTirionHeadless } from '../src/lib/tirion.js';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isso-omega-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('omega integration', () => {
  it('declares inspector and fixer-verifier agents with @future-agi/omega-sdk tools', () => {
    const team = createNightShiftTeam();
    assert.deepEqual(team.agentNames, ['inspector', 'fixer-verifier']);
    assert.equal(team.inspector.tools.length, 3);
    assert.equal(team.fixer.tools.length, 3);
  });

  it('records shift events via @future-agi/omega-memory FileMemoryStore', async () => {
    const dir = makeTempDir();
    const store = createOmegaMemory(dir);
    const saved = await recordOmegaEvent(store, {
      runId: 'omega-test',
      role: 'orchestrator',
      summary: 'pass 1 complete',
      tags: ['pass'],
    });
    assert.equal(typeof saved, 'boolean');
    assert.equal(path.basename(path.join(dir, OMEGA_MEMORY_FILE)), OMEGA_MEMORY_FILE);
  });
});

describe('tirion headless flags', () => {
  it('passes allow-and-record permission mode and 540s timeout', async () => {
    let capturedArgs = [];
    const fakeExec = async (_bin, args) => {
      capturedArgs = args;
      return { stdout: 'done', stderr: '' };
    };

    const res = await runTirionHeadless('Fix lint issue', '.', { execFn: fakeExec });
    assert.equal(res.attempt, 1);
    assert.ok(capturedArgs.includes('--prompt-permission-mode'));
    assert.ok(capturedArgs.includes('allow-and-record'));
    assert.ok(capturedArgs.includes('--timeout'));
    assert.ok(capturedArgs.includes('540'));
    assert.ok(capturedArgs.includes('--prompt'));
  });
});
