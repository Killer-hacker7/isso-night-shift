import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { loadEnvFile } from '../src/lib/env.js';
import { fetchQualityGate, fetchSonarIssues, waitForQualityGate } from '../src/lib/sonar.js';
import { runInspector, scanDocsMismatches, scanPythonCodeIssues } from '../src/agents/inspector.js';
import { assessReviewDecision, runProjectTests } from '../src/agents/fixer.js';
import { runScheduler } from '../src/scheduler.js';
import { generateMorningReport } from '../src/report.js';
import { readCheckpoint } from '../src/lib/checkpoint.js';
import { LOG_FILE_NAME } from '../src/lib/logger.js';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isso-p4-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('env loader', () => {
  it('loads UTF-8 values with or without BOM without overriding existing env vars', () => {
    const dir = makeTempDir();
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, '\uFEFFTEST_P4_A=hello\n# comment\nTEST_P4_B="world"\n', 'utf8');
    delete process.env.TEST_P4_A;
    process.env.TEST_P4_B = 'existing';

    const loaded = loadEnvFile(envPath);
    assert.equal(loaded, 1);
    assert.equal(process.env.TEST_P4_A, 'hello');
    assert.equal(process.env.TEST_P4_B, 'existing');

    delete process.env.TEST_P4_A;
    delete process.env.TEST_P4_B;
  });
});

describe('sonar client', () => {
  it('skips cleanly when credentials are missing', async () => {
    const res = await fetchSonarIssues({ token: '', projectKey: '' });
    assert.equal(res.skipped, true);
    assert.deepEqual(res.issues, []);
    assert.equal(await fetchQualityGate({ token: '', projectKey: '' }), 'PENDING');
  });

  it('normalizes issues and maps quality gate status', async () => {
    const fakeFetch = async (url) => {
      if (url.includes('/api/issues/search')) {
        return {
          ok: true,
          json: async () => ({
            issues: [
              {
                component: 'org_proj:isso/db.py',
                rule: 'python:S1234',
                line: 12,
                severity: 'MAJOR',
                message: 'Simplify expression',
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ projectStatus: { status: 'OK' } }),
      };
    };

    const issues = await fetchSonarIssues({
      token: 'fake',
      organization: 'org',
      projectKey: 'org_proj',
      fetchFn: fakeFetch,
    });
    assert.equal(issues.issues.length, 1);
    assert.equal(issues.issues[0].file, 'isso/db.py');
    assert.equal(issues.issues[0].rule, 'python:S1234');
    assert.equal(issues.issues[0].line_hint, 12);

    const gate = await waitForQualityGate({
      token: 'fake',
      projectKey: 'org_proj',
      fetchFn: fakeFetch,
      attempts: 2,
      delayMs: 0,
    });
    assert.equal(gate, 'PASSED');
  });
});

describe('inspector docs mismatch and dedupe', () => {
  it('detects missing referenced files in README and dedupes across passes', async () => {
    const repoDir = makeTempDir();
    const stateDir = makeTempDir();
    const logDir = makeTempDir();
    fs.writeFileSync(path.join(repoDir, 'real.py'), '# exists\n');
    fs.writeFileSync(path.join(repoDir, 'README.md'), 'See `real.py` and `missing_file.py`.\n');

    const docs = scanDocsMismatches(repoDir);
    assert.equal(docs.length, 1);
    assert.match(docs[0].summary, /missing_file\.py/);

    const opts = {
      stateDir,
      fetchSonarFn: async () => ({ issues: [], skipped: true, reason: 'test' }),
      scanDepsFn: async () => [],
      logOptions: { logDir, runId: 'insp-test' },
    };

    await runInspector(repoDir, opts);
    await runInspector(repoDir, opts);

    const cp = readCheckpoint(stateDir);
    assert.equal(cp.pass, 2);
    assert.equal(cp.tasks.length, 1);
  });
  it('detects real Python code issues under isso/ excluding tests/', () => {
    const repoDir = makeTempDir();
    fs.mkdirSync(path.join(repoDir, 'isso', 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(repoDir, 'isso', 'sample.py'),
      [
        '# TODO tighten this check',
        'def foo(x):',
        '    try:',
        '        return "val=%s" % x',
        '    except Exception:',
        '        return None',
      ].join('\n'),
    );
    fs.writeFileSync(path.join(repoDir, 'isso', 'tests', 'test_sample.py'), '# TODO ignore test\n');

    const issues = scanPythonCodeIssues(repoDir);
    assert.equal(issues.length, 3);
    assert.equal(issues[0].rule, 'python:todo-comment');
    assert.equal(issues[1].rule, 'python:legacy-percent-format');
    assert.equal(issues[2].rule, 'python:broad-except');
  });
});

describe('fixer review decision', () => {
  it('routes high-risk or non-PASSED tasks to needs_review', () => {
    const risky = assessReviewDecision({
      file: 'isso/auth.py',
      rule: 'python:S1',
      summary: 'Update password check',
      gate: 'PASSED',
    });
    assert.equal(risky.status, 'needs_review');

    const pending = assessReviewDecision({
      file: 'isso/utils.py',
      rule: 'python:S2',
      summary: 'Rename helper',
      gate: 'PENDING',
    });
    assert.equal(pending.status, 'needs_review');

    const ok = assessReviewDecision({
      file: 'isso/utils.py',
      rule: 'python:S2',
      summary: 'Rename helper',
      gate: 'PASSED',
    });
    assert.equal(ok.status, 'verified');
  });

  it('falls back to py unittest when pytest is missing or Python alias fails', async () => {
    const calls = [];
    const fakeExec = async (cmd, args) => {
      calls.push([cmd, ...args].join(' '));
      if (cmd === 'pytest') {
        const err = new Error('spawn pytest ENOENT');
        err.code = 'ENOENT';
        throw err;
      }
      if (cmd === 'py' && args.includes('pytest')) {
        throw new Error('No module named pytest');
      }
      if (cmd === 'python' && args.includes('pytest')) {
        throw new Error('Python was not found; run without arguments to install from the Microsoft Store');
      }
      return { stdout: 'OK', stderr: '' };
    };

    const result = await runProjectTests('.', fakeExec);
    assert.equal(result.runner, 'py -m unittest discover -s isso/tests');
    assert.equal(result.syntaxOnly, false);
    assert.equal(calls.length, 4);
  });

  it('falls back to compileall syntax check when runtime deps are missing', async () => {
    const fakeExec = async (cmd, args) => {
      if (cmd === 'py' && args.includes('compileall')) {
        return { stdout: '', stderr: '' };
      }
      if (cmd === 'pytest') {
        const err = new Error('spawn pytest ENOENT');
        err.code = 'ENOENT';
        throw err;
      }
      throw new Error("ModuleNotFoundError: No module named 'werkzeug'");
    };

    const result = await runProjectTests('.', fakeExec);
    assert.equal(result.syntaxOnly, true);
    assert.match(result.runner, /compileall/);
  });
});

describe('scheduler', () => {
  it('logs every pass including zero-finding passes and stops after shiftHours', async () => {
    const logDir = makeTempDir();
    let clock = Date.parse('2026-12-20T22:00:00Z');
    const result = await runScheduler({
      shiftHours: 1,
      intervalMin: 30,
      nowFn: () => clock,
      sleepFn: async (ms) => { clock += ms; },
      runPassFn: async () => '0 new findings',
      logOptions: { logDir, runId: 'sched-test' },
    });

    assert.equal(result.passesRun, 2);
    const logText = fs.readFileSync(path.join(logDir, LOG_FILE_NAME), 'utf8');
    assert.match(logText, /0 new findings/);
    assert.match(logText, /agent=scheduler \| step=2/);
  });
});

describe('morning report', () => {
  it('renders all four required sections', () => {
    const md = generateMorningReport({
      started_at: '2026-12-20T22:00:00Z',
      finished_at: '2026-12-21T04:30:00Z',
      pass: 13,
      tasks: [
        { id: 't1', summary: 'Fix lint', status: 'verified', branch: 'nightshift/t1', commit_sha: 'abc1234', gate: 'PASSED' },
        { id: 't2', summary: 'Auth change', status: 'needs_review', branch: 'nightshift/t2', review_reason: 'High-risk' },
        { id: 't3', summary: 'Timeout task', status: 'failed', review_reason: 'step-2-tirion' },
      ],
      interruptions: [
        { detected_at: '2026-12-20T23:14:00Z', resumed_task: 't1', resumed_step: 4 },
      ],
    });

    assert.match(md, /## 1\. Shift Summary/);
    assert.match(md, /## 2\. Completed Fixes on isso/);
    assert.match(md, /## 3\. Crash Recovery & Failures/);
    assert.match(md, /## 4\. Morning Human Review Queue/);
    assert.match(md, /abc1234/);
    assert.match(md, /step 4/);
  });
});
