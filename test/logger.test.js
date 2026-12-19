import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { LOG_FILE_NAME, formatLogLine, logEvent } from '../src/lib/logger.js';

const tempDirs = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('logger', () => {
  it('formats log lines matching design.md column order', () => {
    const line = formatLogLine({
      timestamp: '2026-12-20T22:06:12Z',
      runId: '2026-12-20T22-00-00Z',
      agent: 'fixer',
      step: 4,
      action: 'sonar gate PASSED sha=9f3c1ab task=a1b2c3',
      fail: '-',
    });

    assert.equal(
      line,
      '2026-12-20T22:06:12Z | run=2026-12-20T22-00-00Z | agent=fixer | step=4 | action=sonar gate PASSED sha=9f3c1ab task=a1b2c3 | fail=-\n',
    );
  });

  it('appends events to night-shift.log', () => {
    const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'isso-log-'));
    tempDirs.push(logDir);

    logEvent('fixer', 5, 'recorded commit task=a1b2c3', '9f3c1ab', '-', {
      logDir,
      runId: 'run-test',
      timestamp: '2026-12-20T22:06:13Z',
    });

    const content = fs.readFileSync(path.join(logDir, LOG_FILE_NAME), 'utf8');
    assert.equal(
      content,
      '2026-12-20T22:06:13Z | run=run-test | agent=fixer | step=5 | action=recorded commit task=a1b2c3 sha=9f3c1ab | fail=-\n',
    );
  });
});
