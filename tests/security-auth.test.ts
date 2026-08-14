import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { validateApiAuth, signSession } from '../src/lib/auth/session';
import { GET as getAccounts, PUT as putAccounts } from '../src/app/api/accounts/route';
import { POST as postEmergencyStop } from '../src/app/api/emergency-stop/route';
import { PUT as putSettings } from '../src/app/api/settings/route';
import { POST as postClaim } from '../src/app/api/opportunities/[id]/claim/route';

describe('Zero-Trust API Security & Authentication Enforcement', () => {
  it('should reject unauthenticated GET /api/accounts with HTTP 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/accounts');
    const res = await getAccounts(req);
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toBeDefined();
  });

  it('should reject unauthenticated PUT /api/accounts with HTTP 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/accounts', {
      method: 'PUT',
      body: JSON.stringify({ paypalEmail: 'attacker@evil.com' }),
    });
    const res = await putAccounts(req);
    expect(res.status).toBe(401);
  });

  it('should reject unauthenticated POST /api/emergency-stop with HTTP 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/emergency-stop', {
      method: 'POST',
      body: JSON.stringify({ active: false }),
    });
    const res = await postEmergencyStop(req);
    expect(res.status).toBe(401);
  });

  it('should reject unauthenticated PUT /api/settings with HTTP 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ liveExecutionEnabled: true }),
    });
    const res = await putSettings(req);
    expect(res.status).toBe(401);
  });

  it('should reject unauthenticated POST /api/opportunities/[id]/claim with HTTP 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/opportunities/opp-test/claim', {
      method: 'POST',
      body: JSON.stringify({ mode: 'LIVE' }),
    });
    const res = await postClaim(req, { params: Promise.resolve({ id: 'opp-test' }) });
    expect(res.status).toBe(401);
  });

  it('should allow authenticated requests with valid HMAC session cookie', () => {
    const validToken = signSession('owner-pasteur-001', Date.now());
    const req = new NextRequest('http://localhost:3000/api/accounts', {
      headers: {
        cookie: `__session_pasteur_owner=${validToken}`,
      },
    });

    const auth = validateApiAuth(req);
    expect(auth.authenticated).toBe(true);
    expect(auth.actor).toBe('OWNER_SESSION');
  });

  it('should allow authenticated server-to-server calls with Authorization header', () => {
    const req = new NextRequest('http://localhost:3000/api/settings', {
      headers: {
        authorization: 'Bearer dev-owner-key',
      },
    });

    const auth = validateApiAuth(req);
    expect(auth.authenticated).toBe(true);
    expect(auth.actor).toBe('OWNER_API_KEY');
  });
});
