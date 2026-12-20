import path from 'node:path';
import { agent, tool } from '@future-agi/omega-sdk';
import { FileMemoryStore } from '@future-agi/omega-memory';
import { DEFAULT_STATE_DIR } from './checkpoint.js';

export const OMEGA_MEMORY_FILE = 'omega-memory.json';

function noopSchema() {
  return { type: 'object', properties: {} };
}

/**
 * Declares the two-agent Night Shift team using @future-agi/omega-sdk.
 * Each code modification is delegated to Tirion headless; nothing auto-merges.
 */
export function createNightShiftTeam({
  scanSonarFn = async () => ({ issues: [] }),
  scanDepsFn = async () => [],
  scanDocsFn = async () => [],
  runTirionFn = async () => ({}),
  runTestsFn = async () => '',
  checkGateFn = async () => 'PENDING',
} = {}) {
  const inspectorTools = [
    tool({
      name: 'scan_sonar_issues',
      description: 'Fetch open SonarQube Cloud issues for the configured project.',
      inputSchema: noopSchema(),
      execute: scanSonarFn,
    }),
    tool({
      name: 'scan_outdated_deps',
      description: 'List outdated Python packages via pip in the isso fork.',
      inputSchema: noopSchema(),
      execute: scanDepsFn,
    }),
    tool({
      name: 'scan_docs_mismatches',
      description: 'Detect missing file references in README files.',
      inputSchema: noopSchema(),
      execute: scanDocsFn,
    }),
  ];

  const fixerTools = [
    tool({
      name: 'run_tirion_headless',
      description: 'Delegate a fix draft on a feature branch to tirion --prompt.',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          projectPath: { type: 'string' },
        },
        required: ['prompt', 'projectPath'],
      },
      execute: async ({ prompt, projectPath }) => runTirionFn(prompt, projectPath),
    }),
    tool({
      name: 'run_project_tests',
      description: 'Run the isso Python test suite (pytest or unittest fallback).',
      inputSchema: noopSchema(),
      execute: runTestsFn,
    }),
    tool({
      name: 'check_sonar_gate',
      description: 'Poll the SonarQube Cloud quality gate for a branch.',
      inputSchema: {
        type: 'object',
        properties: { branch: { type: 'string' } },
      },
      execute: checkGateFn,
    }),
  ];

  const inspector = agent({
    name: 'inspector',
    instructions: 'Scan the isso fork for SonarQube issues, outdated dependencies, and docs mismatches. Queue deterministic tasks without duplicating finished work.',
    tools: inspectorTools,
  });

  const fixer = agent({
    name: 'fixer-verifier',
    instructions: 'Create a nightshift/<task_id> branch, delegate every code edit to Tirion headless, run tests, check SonarQube gate, record commit SHA, and mark verified or needs_review.',
    tools: fixerTools,
  });

  return {
    inspector,
    fixer,
    agentNames: [inspector.spec.name, fixer.spec.name],
  };
}

/**
 * Creates an Omega FileMemoryStore backed by state/omega-memory.json.
 */
export function createOmegaMemory(stateDir = DEFAULT_STATE_DIR) {
  return new FileMemoryStore(path.join(stateDir, OMEGA_MEMORY_FILE));
}

/**
 * Records a shift event inside Omega FileMemoryStore without risking the shift loop.
 */
export async function recordOmegaEvent(memoryStore, { runId, role, summary, tags = [] }) {
  if (!memoryStore) {
    return false;
  }
  try {
    await memoryStore.put({
      text: `[${role}] ${summary}`,
      content: `[${role}] ${summary}`,
      kind: 'episode',
      metadata: {
        run_id: runId || 'unknown',
        role,
        recorded_at: new Date().toISOString(),
        tags,
      },
    });
    return true;
  } catch {
    return false;
  }
}
