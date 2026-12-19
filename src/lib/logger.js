import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_LOG_DIR = 'runs';
export const LOG_FILE_NAME = 'night-shift.log';

/**
 * Formats a single structured log line per design.md:
 * ISO | run=<id> | agent=<role> | step=<n> | action=<summary> | fail=<id or ->
 */
export function formatLogLine({
  timestamp = new Date().toISOString(),
  runId = process.env.RUN_ID || 'unknown',
  agent,
  step,
  action,
  fail = '-',
}) {
  return `${timestamp} | run=${runId} | agent=${agent} | step=${step} | action=${action} | fail=${fail || '-'}\n`;
}

export function logEvent(agent, step, action, commitSha = null, fail = '-', options = {}) {
  const logDir = options.logDir || DEFAULT_LOG_DIR;
  const logFile = path.join(logDir, LOG_FILE_NAME);

  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  const fullAction = commitSha ? `${action} sha=${commitSha}` : action;
  const entry = formatLogLine({
    timestamp: options.timestamp,
    runId: options.runId,
    agent,
    step,
    action: fullAction,
    fail,
  });

  fs.appendFileSync(logFile, entry, 'utf8');
  return entry;
}
