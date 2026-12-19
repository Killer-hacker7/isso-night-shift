import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFilePromise = promisify(execFile);
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_MAX_RETRIES = 2;

/**
 * Invokes Tirion in headless mode (`tirion --prompt`) inside projectPath.
 * Non-interactive, with timeout and bounded retries.
 */
export async function runTirionHeadless(
  prompt,
  projectPath,
  {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    tirionBin = process.env.TIRION_BIN || 'tirion',
    execFn = execFilePromise,
  } = {},
) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      const { stdout, stderr } = await execFn(
        tirionBin,
        ['--prompt', prompt],
        { cwd: projectPath, timeout: timeoutMs, windowsHide: true },
      );

      if (stderr && !stdout) {
        throw new Error(`Tirion stderr: ${stderr.trim()}`);
      }

      return { stdout, stderr, attempt };
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(`Tirion failed after ${maxRetries} attempt(s): ${lastError.message}`);
}
