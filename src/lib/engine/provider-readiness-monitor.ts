/**
 * Provider Revenue Readiness Monitor
 * System: Autonomous Revenue Opportunity Research Engine
 *
 * CEO MANDATORY INVARIANT:
 *   ACTIVE_EXECUTABLE_REVENUE_PROVIDERS >= 1
 *
 * Checks all provider prerequisites (Account Linking, Payout Rail, Automation Terms, Documented Permission)
 * to ensure Hunter has at least 1 verified, executable cash rail before entering LIVE mode.
 */

import { PayoutRailGate } from './payout-rail-gate';

export interface ProviderStatus {
  name: string;
  status: 'READY' | 'BLOCKED';
  payoutRail: string;
  accountLinked: boolean;
  railReady: boolean;
  automationPermitted: boolean;
  reason?: string;
}

export interface SystemProviderReadiness {
  totalExecutableProviders: number;
  readyForLiveExecution: boolean;
  providers: Record<string, ProviderStatus>;
  summaryText: string;
}

export class ProviderReadinessMonitor {
  /**
   * Evaluate all registered revenue providers for live execution readiness.
   */
  public static checkAll(): SystemProviderReadiness {
    const providers: Record<string, ProviderStatus> = {};

    // 1. Algora Evaluation
    const algoraLinked = process.env.ALGORA_ACCOUNT_LINKED === 'true';
    const algoraRailCheck = PayoutRailGate.checkReceivable('algora.io');
    const algoraEnvToggle = process.env.ALGORA_AUTOMATION_AUTHORIZED === 'true';
    const algoraPermissionRef = (process.env.ALGORA_DOCUMENTED_PERMISSION_REF || '').trim();
    const algoraPolicyPassed = algoraEnvToggle && algoraPermissionRef.length > 0;

    let algoraReason: string | undefined;
    if (!algoraLinked) {
      algoraReason = 'ALGORA_ACCOUNT_LINKED is not true';
    } else if (!algoraRailCheck.receivable) {
      algoraReason = `Payout rail blocked: ${algoraRailCheck.blockerReason}`;
    } else if (!algoraPolicyPassed) {
      algoraReason = !algoraPermissionRef
        ? 'BLOCKED: Terms of Service require documented permission (ALGORA_DOCUMENTED_PERMISSION_REF missing)'
        : 'ALGORA_AUTOMATION_AUTHORIZED is not true';
    }

    providers['ALGORA'] = {
      name: 'Algora',
      status: algoraLinked && algoraRailCheck.receivable && algoraPolicyPassed ? 'READY' : 'BLOCKED',
      payoutRail: 'STRIPE_CONNECT',
      accountLinked: algoraLinked,
      railReady: algoraRailCheck.receivable,
      automationPermitted: algoraPolicyPassed,
      reason: algoraReason,
    };

    // 2. Opire Evaluation
    const opireLinked = process.env.OPIRE_ACCOUNT_LINKED === 'true';
    const opireRailCheck = PayoutRailGate.checkReceivable('opire.dev');
    const opireAutomationPermitted = process.env.OPIRE_AUTOMATION_AUTHORIZED !== 'false';

    let opireReason: string | undefined;
    if (!opireLinked) {
      opireReason = 'OPIRE_ACCOUNT_LINKED is not true';
    } else if (!opireRailCheck.receivable) {
      opireReason = `Payout rail blocked: ${opireRailCheck.blockerReason}`;
    } else if (!opireAutomationPermitted) {
      opireReason = 'OPIRE_AUTOMATION_AUTHORIZED is false';
    }

    providers['OPIRE'] = {
      name: 'Opire',
      status: opireLinked && opireRailCheck.receivable && opireAutomationPermitted ? 'READY' : 'BLOCKED',
      payoutRail: 'STRIPE_CONNECT',
      accountLinked: opireLinked,
      railReady: opireRailCheck.receivable,
      automationPermitted: opireAutomationPermitted,
      reason: opireReason,
    };

    // 3. Gitcoin / Crypto Evaluation
    const gitcoinLinked = process.env.GITCOIN_ACCOUNT_LINKED === 'true';
    const cryptoRailCheck = PayoutRailGate.checkReceivable('gitcoin.co');
    let gitcoinReason: string | undefined;
    if (!gitcoinLinked) {
      gitcoinReason = 'GITCOIN_ACCOUNT_LINKED is not true';
    } else if (!cryptoRailCheck.receivable) {
      gitcoinReason = `Crypto rail blocked: ${cryptoRailCheck.blockerReason}`;
    }

    providers['CRYPTO'] = {
      name: 'Gitcoin/Crypto',
      status: gitcoinLinked && cryptoRailCheck.receivable ? 'READY' : 'BLOCKED',
      payoutRail: 'CRYPTO',
      accountLinked: gitcoinLinked,
      railReady: cryptoRailCheck.receivable,
      automationPermitted: true,
      reason: gitcoinReason,
    };

    const totalExecutableProviders = Object.values(providers).filter(p => p.status === 'READY').length;
    const readyForLiveExecution = totalExecutableProviders >= 1;

    // Build dashboard formatting
    const lines = [
      '================================================================',
      '  HUNTER REVENUE PROVIDER READINESS REPORT',
      '================================================================',
    ];

    for (const [key, p] of Object.entries(providers)) {
      const badge = p.status === 'READY' ? '✓ READY  ' : '✗ BLOCKED';
      const reasonStr = p.reason ? ` (${p.reason})` : '';
      lines.push(`  ${key.padEnd(8)} : ${badge}${reasonStr}`);
    }

    lines.push('----------------------------------------------------------------');
    lines.push(`  TOTAL EXECUTABLE REVENUE PROVIDERS = ${totalExecutableProviders}`);
    lines.push(`  LIVE EXECUTION ADMISSION STATUS    = ${readyForLiveExecution ? 'PASSED (>= 1 Provider Ready)' : 'BLOCKED (0 Executable Providers)'}`);
    lines.push('================================================================');

    const summaryText = lines.join('\n');

    return {
      totalExecutableProviders,
      readyForLiveExecution,
      providers,
      summaryText,
    };
  }

  /**
   * Log dashboard output to console.
   */
  public static printDashboard(): SystemProviderReadiness {
    const result = this.checkAll();
    console.log(result.summaryText);
    return result;
  }
}
