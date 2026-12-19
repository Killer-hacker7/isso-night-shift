import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_STATE_DIR, readCheckpoint } from './lib/checkpoint.js';
import { DEFAULT_LOG_DIR, LOG_FILE_NAME } from './lib/logger.js';

export const DEFAULT_REPORT_PATH = path.join('reports', 'morning-report.md');

function formatTimeShort(iso) {
  if (!iso) {
    return '-';
  }
  return iso.slice(11, 16) || iso;
}

/**
 * Generates the four-section Morning Report per design.md.
 */
export function generateMorningReport(checkpoint, { logPath = `${DEFAULT_LOG_DIR}/${LOG_FILE_NAME}` } = {}) {
  const tasks = Array.isArray(checkpoint?.tasks) ? checkpoint.tasks : [];
  const interruptions = Array.isArray(checkpoint?.interruptions) ? checkpoint.interruptions : [];
  const verified = tasks.filter((t) => t.status === 'verified');
  const needsReview = tasks.filter((t) => t.status === 'needs_review');
  const failed = tasks.filter((t) => t.status === 'failed');

  const dateLabel = (checkpoint?.started_at || new Date().toISOString()).slice(0, 10);
  const startLabel = formatTimeShort(checkpoint?.started_at);
  const endLabel = formatTimeShort(checkpoint?.finished_at || new Date().toISOString());

  const gateSummary = verified.length > 0
    ? verified.map((t) => `\`${t.commit_sha || 'n/a'}\` ${t.gate || 'PENDING'}`).join(', ')
    : 'No verified commits yet.';

  const completedRows = verified.length > 0
    ? verified
      .map((t) => `| ${t.id} | ${t.summary} | \`${t.branch || '-'}\` | \`${t.commit_sha || '-'}\` | ${t.gate || '-'} | passed |`)
      .join('\n')
    : '| - | No verified fixes in this shift | - | - | - | - |';

  const recoveryLines = [
    ...interruptions.map((i) => `- ${formatTimeShort(i.detected_at)} interruption detected; resumed task \`${i.resumed_task || '-'}\` at step ${i.resumed_step || '-'}; completed steps not repeated.`),
    ...failed.map((t) => `- Task \`${t.id}\` failed (${t.review_reason || 'see log'}); marked \`failed\`.`),
  ];

  const reviewRows = needsReview.length > 0
    ? needsReview
      .map((t) => `| \`${t.id}\` ${t.summary} | ${t.review_reason || 'Needs human judgment'} | Inspect branch \`${t.branch || '-'}\` and approve or discard |`)
      .join('\n')
    : '| - | Nothing waiting for human review | - |';

  const verdictLine = `${verified.length} fix(es) ready for review, ${needsReview.length} need a human, ${failed.length} failed.`;
  const crashLine = interruptions.length > 0
    ? `${interruptions.length} crash(es) recovered cleanly.`
    : 'No crashes detected.';

  return `# Night Shift Report: ${dateLabel}

> **Verdict:** ${verdictLine}
> ${crashLine}

## 1. Shift Summary
| Start | End | Passes | Tasks seen | Verified | Needs review | Failed |
| --- | --- | --- | --- | --- | --- | --- |
| ${startLabel} | ${endLabel} | ${checkpoint?.pass || 0} | ${tasks.length} | ${verified.length} | ${needsReview.length} | ${failed.length} |

SonarQube gate per commit: ${gateSummary}

## 2. Completed Fixes on isso
| Task | Chore | Branch | Commit | Gate | Tests |
| --- | --- | --- | --- | --- | --- |
${completedRows}

## 3. Crash Recovery & Failures
${recoveryLines.length > 0 ? recoveryLines.join('\n') : 'No crash recovery events or failures recorded.'}

## 4. Morning Human Review Queue
| Task | Why held back | Suggested action |
| --- | --- | --- |
${reviewRows}

---
Raw log: \`${logPath}\`
`;
}

export function writeMorningReport(checkpoint, reportPath = DEFAULT_REPORT_PATH) {
  const dir = path.dirname(reportPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const markdown = generateMorningReport(checkpoint);
  fs.writeFileSync(reportPath, markdown, 'utf8');
  return reportPath;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const checkpoint = readCheckpoint(DEFAULT_STATE_DIR);
  if (!checkpoint) {
    console.error('No checkpoint found in state/checkpoint.json.');
    process.exitCode = 1;
  } else {
    const outPath = writeMorningReport(checkpoint);
    console.log(`Morning report written to ${outPath}`);
  }
}
