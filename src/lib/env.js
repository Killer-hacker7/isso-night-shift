import fs from 'node:fs';
import path from 'node:path';

/**
 * Loads KEY=VALUE pairs from a UTF-8 .env file into process.env.
 * Existing process.env values are never overwritten.
 */
export function loadEnvFile(filePath = '.env') {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    return 0;
  }

  const content = fs.readFileSync(resolved, 'utf8').replace(/^\uFEFF/, '');
  let loaded = 0;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    const rawValue = line.slice(eqIndex + 1).trim();
    const value = rawValue.replace(/^(['"])(.*)\1$/, '$2');

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
      loaded += 1;
    }
  }

  return loaded;
}
