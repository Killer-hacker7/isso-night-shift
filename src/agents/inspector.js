import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { logEvent } from '../lib/logger.js';
import {
  DEFAULT_STATE_DIR,
  createEmptyCheckpoint,
  getRunId,
  readCheckpoint,
  upsertTask,
  writeCheckpoint,
} from '../lib/checkpoint.js';
import { fetchSonarIssues } from '../lib/sonar.js';

const execFilePromise = promisify(execFile);
const PIP_TIMEOUT_MS = 60_000;
const MAX_OUTDATED_DEPS = 10;
const MAX_DOCS_FINDINGS = 10;

const DOC_REF_PATTERN = /`([a-zA-Z0-9_./-]+\.(?:py|js|md|rst|yml|yaml|cfg|ini|toml|txt))`/g;

export async function scanOutdatedDeps(projectPath, execFn = execFilePromise) {
  try {
    const { stdout } = await execFn(
      'pip',
      ['list', '--outdated', '--format=json'],
      { cwd: projectPath, timeout: PIP_TIMEOUT_MS, windowsHide: true },
    );
    const items = JSON.parse(stdout || '[]');
    if (!Array.isArray(items)) {
      return [];
    }
    return items.slice(0, MAX_OUTDATED_DEPS).map((pkg) => ({
      type: 'dep_outdated',
      file: 'requirements.txt',
      rule: pkg.name,
      line_hint: pkg.version || '',
      summary: `Update dependency ${pkg.name} from ${pkg.version} to ${pkg.latest_version}`,
    }));
  } catch {
    return [];
  }
}

export function scanDocsMismatches(projectPath) {
  const candidates = ['README.md', 'README.rst'];
  const findings = [];
  const seen = new Set();

  for (const docFile of candidates) {
    const fullDoc = path.join(projectPath, docFile);
    if (!fs.existsSync(fullDoc)) {
      continue;
    }
    const content = fs.readFileSync(fullDoc, 'utf8');
    let match;
    while ((match = DOC_REF_PATTERN.exec(content)) !== null) {
      const ref = match[1];
      if (ref.startsWith('http') || ref.includes('*') || seen.has(ref)) {
        continue;
      }
      seen.add(ref);
      const refPath = path.join(projectPath, ref);
      if (!fs.existsSync(refPath)) {
        findings.push({
          type: 'docs_mismatch',
          file: docFile,
          rule: `missing-ref:${ref}`,
          line_hint: '',
          summary: `${docFile} references missing file '${ref}'`,
        });
      }
      if (findings.length >= MAX_DOCS_FINDINGS) {
        return findings;
      }
    }
  }

  return findings;
}

/**
 * Inspector Agent: scans for SonarQube issues, outdated pip dependencies,
 * and docs-to-code mismatches. Assigns deterministic IDs and dedupes against checkpoint.
 */
export async function runInspector(
  projectPath,
  {
    stateDir = DEFAULT_STATE_DIR,
    findings,
    fetchSonarFn = fetchSonarIssues,
    scanDepsFn = scanOutdatedDeps,
    scanDocsFn = scanDocsMismatches,
    logOptions,
  } = {},
) {
  const existing = readCheckpoint(stateDir);
  const runId = existing?.run_id || process.env.RUN_ID || getRunId();
  process.env.RUN_ID = runId;

  const checkpoint = existing || createEmptyCheckpoint(runId);
  checkpoint.pass = (checkpoint.pass || 0) + 1;

  console.log(`Inspector pass ${checkpoint.pass}: scanning ${projectPath}...`);

  let collected = findings;
  let sonarCount = 0;
  let depCount = 0;
  let docsCount = 0;

  if (!collected) {
    collected = [];

    try {
      const sonar = await fetchSonarFn();
      sonarCount = sonar.issues.length;
      collected.push(...sonar.issues);
      if (sonar.skipped) {
        logEvent('inspector', 0, `sonar scan skipped (${sonar.reason})`, null, '-', logOptions);
      }
    } catch (error) {
      logEvent('inspector', 0, 'sonar scan failed', null, error.message, logOptions);
    }

    const deps = await scanDepsFn(projectPath);
    depCount = deps.length;
    collected.push(...deps);

    const docs = scanDocsFn(projectPath);
    docsCount = docs.length;
    collected.push(...docs);
  }

  let added = 0;
  for (const finding of collected) {
    const { inserted } = upsertTask(checkpoint, finding);
    if (inserted) {
      added += 1;
    }
  }

  writeCheckpoint(stateDir, checkpoint);
  const summary = `pass ${checkpoint.pass}: ${added} new finding(s) (sonar=${sonarCount}, deps=${depCount}, docs=${docsCount}), ${checkpoint.tasks.length} total`;
  logEvent('inspector', 0, summary, null, '-', logOptions);
  console.log(`Inspector ${summary}`);

  return checkpoint;
}
