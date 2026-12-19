const SONAR_BASE_URL = 'https://sonarcloud.io';
const DEFAULT_POLL_ATTEMPTS = 3;
const DEFAULT_POLL_DELAY_MS = 10_000;
const REQUEST_TIMEOUT_MS = 15_000;

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };
}

function getSonarConfig(overrides = {}) {
  return {
    token: overrides.token ?? process.env.SONAR_TOKEN ?? '',
    organization: overrides.organization ?? process.env.SONAR_ORGANIZATION ?? '',
    projectKey: overrides.projectKey ?? process.env.SONAR_PROJECT_KEY ?? '',
    baseUrl: overrides.baseUrl ?? SONAR_BASE_URL,
  };
}

function normalizeIssue(issue) {
  const component = issue.component || '';
  const colonIdx = component.indexOf(':');
  const file = colonIdx >= 0 ? component.slice(colonIdx + 1) : component;
  const line = issue.line ?? issue.textRange?.startLine ?? '';
  return {
    type: 'sonar_issue',
    file,
    rule: issue.rule || 'unknown',
    line_hint: line,
    severity: issue.severity || 'INFO',
    summary: issue.message || `SonarQube issue ${issue.rule || ''}`.trim(),
  };
}

/**
 * Fetches open SonarQube Cloud issues for the configured project.
 * Returns [] if SonarQube credentials are not configured.
 */
export async function fetchSonarIssues(options = {}) {
  const { token, organization, projectKey, baseUrl } = getSonarConfig(options);
  if (!token || !projectKey) {
    return { issues: [], skipped: true, reason: 'SONAR_TOKEN or SONAR_PROJECT_KEY not set' };
  }

  const fetchFn = options.fetchFn || fetch;
  const params = new URLSearchParams({
    componentKeys: projectKey,
    resolved: 'false',
    ps: '50',
  });
  if (organization) {
    params.set('organization', organization);
  }

  const url = `${baseUrl}/api/issues/search?${params.toString()}`;
  const response = await fetchFn(url, {
    headers: authHeaders(token),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`SonarQube issues API returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const rawIssues = Array.isArray(data.issues) ? data.issues : [];
  return {
    issues: rawIssues.map(normalizeIssue),
    skipped: false,
    reason: null,
  };
}

/**
 * Fetches the SonarQube Cloud quality gate status for a project (and optional branch).
 * Maps OK -> PASSED, ERROR -> FAILED, everything else -> PENDING.
 */
export async function fetchQualityGate(options = {}) {
  const { token, projectKey, baseUrl } = getSonarConfig(options);
  if (!token || !projectKey) {
    return 'PENDING';
  }

  const fetchFn = options.fetchFn || fetch;
  const params = new URLSearchParams({ projectKey });
  if (options.branch) {
    params.set('branch', options.branch);
  }

  const url = `${baseUrl}/api/qualitygates/project_status?${params.toString()}`;
  const response = await fetchFn(url, {
    headers: authHeaders(token),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    return 'PENDING';
  }

  const data = await response.json();
  const status = data?.projectStatus?.status;
  if (status === 'OK') {
    return 'PASSED';
  }
  if (status === 'ERROR') {
    return 'FAILED';
  }
  return 'PENDING';
}

/**
 * Polls SonarQube Cloud quality gate with bounded backoff.
 * Never blocks indefinitely or prompts for interactive input.
 */
export async function waitForQualityGate(options = {}) {
  const attempts = options.attempts ?? DEFAULT_POLL_ATTEMPTS;
  const delayMs = options.delayMs ?? DEFAULT_POLL_DELAY_MS;
  const sleepFn = options.sleepFn || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  for (let i = 1; i <= attempts; i += 1) {
    const status = await fetchQualityGate(options);
    if (status === 'PASSED' || status === 'FAILED') {
      return status;
    }
    if (i < attempts && delayMs > 0) {
      await sleepFn(delayMs * i);
    }
  }

  return 'PENDING';
}
