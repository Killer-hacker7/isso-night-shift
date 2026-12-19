import { logEvent } from './lib/logger.js';

const MS_PER_MIN = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MIN;

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Runs repeated maintenance passes until SHIFT_HOURS elapses (or once if `once` is true).
 * Logs start and end of every pass, including passes with 0 findings.
 */
export async function runScheduler({
  runPassFn,
  shiftHours = Number(process.env.SHIFT_HOURS || 6.5),
  intervalMin = Number(process.env.PASS_INTERVAL_MIN || 30),
  once = false,
  nowFn = () => Date.now(),
  sleepFn = defaultSleep,
  onHeartbeat = () => {},
  logOptions,
}) {
  const startMs = nowFn();
  const endMs = startMs + (shiftHours * MS_PER_HOUR);
  const intervalMs = Math.max(0, intervalMin * MS_PER_MIN);
  let passesRun = 0;

  while (true) {
    passesRun += 1;
    const passStart = new Date(nowFn()).toISOString();
    logEvent('scheduler', passesRun, `pass started at ${passStart}`, null, '-', logOptions);

    const summary = await runPassFn(passesRun);
    onHeartbeat();

    const passEnd = new Date(nowFn()).toISOString();
    const note = summary || '0 new findings';
    logEvent('scheduler', passesRun, `pass finished at ${passEnd} (${note})`, null, '-', logOptions);

    if (once) {
      break;
    }

    const remainingMs = endMs - nowFn();
    if (remainingMs <= 0) {
      break;
    }

    const waitMs = Math.min(intervalMs, remainingMs);
    if (waitMs > 0) {
      await sleepFn(waitMs);
    }
    if (nowFn() >= endMs) {
      break;
    }
  }

  return { passesRun, startedAt: new Date(startMs).toISOString(), finishedAt: new Date(nowFn()).toISOString() };
}
