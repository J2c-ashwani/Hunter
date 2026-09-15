import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { ExecutionWorker } from '@/lib/workers/execution';
import { AuthoritativeBountyVerifier } from '@/lib/engine/bounty-verifier';
import { RevenueTruthGate } from '@/lib/engine/revenue-truth-gate';
import { PayoutRailGate } from '@/lib/engine/payout-rail-gate';
import { ClaimProtocolGate } from '@/lib/engine/claim-protocol-gate';
import { randomUUID } from 'crypto';

import { validateApiAuth } from '@/lib/auth/session';

// In-memory rate limiting
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_INJECTIONS = 10;
const rateLimitMap = new Map<string, number[]>();

export async function POST(req: NextRequest) {
  try {
    // 1. Auth check via zero-trust session/key guard
    const auth = validateApiAuth(req, { allowWorkerSecret: true });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: 401 });
    }

    // Rate Limiting
    const ip = req.headers.get('x-forwarded-for') || 'unknown';
    const now = Date.now();
    let timestamps = rateLimitMap.get(ip) || [];
    timestamps = timestamps.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
    if (timestamps.length >= MAX_INJECTIONS) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }
    timestamps.push(now);
    rateLimitMap.set(ip, timestamps);

    // Body
    const body = await req.json().catch(() => ({}));
    const { issueUrl } = body;
    if (!issueUrl || typeof issueUrl !== 'string') {
      return NextResponse.json({ error: 'issueUrl is required' }, { status: 400 });
    }

    const githubMatch = issueUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/issues\/([0-9]+)$/i);
    if (!githubMatch) {
      return NextResponse.json({ error: 'Invalid canonical GitHub issue URL' }, { status: 400 });
    }

    const [, owner, repo, issueNumber] = githubMatch;
    const db = getDb();

    // Idempotency check
    const existing = await db.queryOne('SELECT * FROM opportunities WHERE source_url = ?', [issueUrl]);
    if (existing) {
      return NextResponse.json({ success: true, message: 'Already exists', opportunity: existing });
    }

    // Fetch issue and comments
    const headers: Record<string, string> = {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'Hunter-Injector/1.0',
    };
    if (process.env.GITHUB_TOKEN) {
      headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
    }

    const [issueRes, commentsRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}`, { headers }),
      fetch(`https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}/comments`, { headers })
    ]);

    if (!issueRes.ok) {
      return NextResponse.json({ error: 'GitHub issue not found or inaccessible' }, { status: 404 });
    }

    const issueData = await issueRes.json();
    const commentsData = commentsRes.ok ? await commentsRes.json() : [];
    
    // Identify bounty provider & parse regexAmount
    let sourceDomain = body.provider || body.sourceDomain || 'github.com';
    let regexAmount = Number(body.rewardAmount) || 0;
    let fullText = issueData.body || '';

    // Check comments for providers
    for (const comment of commentsData) {
      fullText += '\n' + (comment.body || '');
      const author = (comment.user?.login || '').toLowerCase();
      
      if (author.includes('algora')) {
        sourceDomain = 'algora.io';
      } else if (author.includes('opire')) {
        sourceDomain = 'opire.dev';
      } else if (author.includes('gitcoin')) {
        sourceDomain = 'gitcoin.co';
      }
    }

    // If still github.com, check if algora or opire is mentioned in fullText
    if (sourceDomain === 'github.com') {
      if (fullText.toLowerCase().includes('algora')) {
        sourceDomain = 'algora.io';
      } else if (fullText.toLowerCase().includes('opire')) {
        sourceDomain = 'opire.dev';
      } else {
        // As a fallback for injected issues, probe Algora console directly
        sourceDomain = 'algora.io';
      }
    }

    // Attempt to find dollar amount as fallback for regexAmount
    if (regexAmount <= 0) {
      const amountMatch = fullText.match(/\$(\d+(?:,\d{3})*(?:\.\d{1,2})?)/);
      if (amountMatch) {
        regexAmount = parseFloat(amountMatch[1].replace(/,/g, ''));
      }
    }

    // C. Provider-native reward verification
    const authResult = await AuthoritativeBountyVerifier.verify(
      issueUrl,
      sourceDomain,
      regexAmount,
      fullText
    );

    if (!authResult.verified) {
      return NextResponse.json({ error: 'Authoritative bounty verification failed', details: authResult }, { status: 400 });
    }

    // D. RevenueTruthGate
    const rtResult = await RevenueTruthGate.evaluate({
      id: `inj-${randomUUID().slice(0,8)}`,
      title: issueData.title,
      sourceUrl: issueUrl,
      sourceDomain,
      rewardAmount: authResult.authoritativeAmount,
      description: issueData.body,
      fundingClass: authResult.fundingClass,
      providerBountyId: authResult.record?.providerBountyId || undefined,
    });

    if (!rtResult.solverAllowed) {
      return NextResponse.json({ error: 'RevenueTruthGate failed', details: rtResult }, { status: 400 });
    }

    // E. PayoutRailGate & ClaimProtocolGate
    const payoutResult = PayoutRailGate.checkReceivable(sourceDomain);
    if (!payoutResult.receivable) {
      return NextResponse.json({ error: 'PayoutRailGate failed', details: payoutResult }, { status: 400 });
    }

    const claimResult = ClaimProtocolGate.checkClaimProtocol(sourceDomain, fullText);
    if (!claimResult.claimExecutable) {
      return NextResponse.json({ error: 'ClaimProtocolGate failed', details: claimResult }, { status: 400 });
    }

    // F. Insert into opportunities
    const oppId = `opp-${randomUUID().slice(0,8)}`;
    const nowStr = new Date().toISOString();
    
    await db.execute(`
      INSERT INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        cash_required, negotiation_required, purchase_required, eligibility_status,
        automation_status, payout_method, payout_purpose_code, deadline, urgency, legitimacy_score,
        eligibility_score, payout_certainty, risk_score, expected_net_value,
        money_per_minute, priority_score, priority_tier, status, status_reason,
        funding_class, provider_bounty_id,
        first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      oppId, issueData.title, 'BOUNTY_SECURITY', issueUrl, sourceDomain, 'ISSUE', (issueData.body || '').slice(0, 400),
      authResult.authoritativeAmount, authResult.currency, authResult.authoritativeAmount, 3600,
      0, 0, 0, 'ELIGIBLE',
      'AUTOMATION_ALLOWED', payoutResult.configuredRail, 'P0802', null, 'NORMAL', 100,
      100, 100, 0, authResult.authoritativeAmount,
      authResult.authoritativeAmount / 60, 100, 'P1', 'READY', 'Injected manually',
      authResult.fundingClass, authResult.record?.providerBountyId || null,
      nowStr, nowStr, nowStr, nowStr
    ]);

    // G. Trigger ExecutionWorker
    const executionWorker = new ExecutionWorker();
    const execResult = await executionWorker.executeClaim(oppId, 'LIVE');

    return NextResponse.json({
      success: true,
      opportunityId: oppId,
      executionResult: execResult
    });
  } catch (err: any) {
    console.error('[Inject Route Error]', err);
    return NextResponse.json({ error: 'Internal server error', details: err.message }, { status: 500 });
  }
}
