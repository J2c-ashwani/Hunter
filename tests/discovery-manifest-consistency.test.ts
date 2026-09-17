import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { getCanonicalBaseUrl } from '../src/lib/config/canonical-url';
import { CDPX402Facilitator } from '../src/lib/security/cdp-x402-facilitator';

describe('Discovery Manifest & Public Artifact Consistency (CEO Invariant)', () => {
  const workspaceRoot = path.resolve(__dirname, '..');
  const canonicalBaseUrl = getCanonicalBaseUrl();
  const canonicalHost = new URL(canonicalBaseUrl).host;

  it('asserts zero occurrences of pasteur-hunter-service.onrender.com in public/ discovery artifacts', () => {
    const publicDir = path.join(workspaceRoot, 'public');
    const filesToCheck = [
      path.join(publicDir, 'llms.txt'),
      path.join(publicDir, 'nevermined.md'),
      path.join(publicDir, 'api', 'paid', 'openapi.json'),
    ];

    for (const filePath of filesToCheck) {
      expect(fs.existsSync(filePath), `File exists: ${filePath}`).toBe(true);
      const content = fs.readFileSync(filePath, 'utf8');
      const matches = (content.match(/pasteur-hunter-service\.onrender\.com/g) || []).length;
      expect(matches, `Forbidden legacy host found in ${filePath}`).toBe(0);
    }
  });

  it('verifies OpenAPI servers[0].url strictly matches canonicalBaseUrl', () => {
    const openApiPath = path.join(workspaceRoot, 'public', 'api', 'paid', 'openapi.json');
    const openApi = JSON.parse(fs.readFileSync(openApiPath, 'utf8'));
    expect(openApi.servers[0].url).toBe(canonicalBaseUrl);
  });

  it('verifies llms.txt advertises the canonical gateway host for all endpoints', () => {
    const llmsTxt = fs.readFileSync(path.join(workspaceRoot, 'public', 'llms.txt'), 'utf8');
    expect(llmsTxt).toContain(`POST ${canonicalBaseUrl}/api/paid/pr-audit/x402`);
    expect(llmsTxt).toContain(`POST ${canonicalBaseUrl}/api/paid/pr-audit/nevermined`);
    expect(llmsTxt).toContain(`POST ${canonicalBaseUrl}/api/paid/pr-audit/skyfire`);
    expect(llmsTxt).toContain(`POST ${canonicalBaseUrl}/api/paid/pr-audit`);
  });

  it('verifies nevermined.md advertises the canonical gateway host', () => {
    const neverminedMd = fs.readFileSync(path.join(workspaceRoot, 'public', 'nevermined.md'), 'utf8');
    expect(neverminedMd).toContain(`POST ${canonicalBaseUrl}/api/paid/pr-audit/nevermined`);
    expect(neverminedMd).toContain(`POST ${canonicalBaseUrl}/api/paid/pr-audit`);
  });

  it('verifies CDPX402Facilitator default challenge resource matches canonical host', () => {
    const { challengePayload } = CDPX402Facilitator.buildPaymentRequiredHeader();
    const challengeUrl = new URL(challengePayload.resource.url);
    expect(challengeUrl.host).toBe(canonicalHost);
  });
});
