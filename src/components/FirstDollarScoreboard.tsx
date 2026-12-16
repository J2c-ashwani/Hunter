'use client';

import React from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  GitPullRequest,
  ShieldCheck,
  Zap,
  DollarSign,
  AlertCircle,
  Coins
} from 'lucide-react';
import type { FirstDollarScoreboardData } from '@/app/api/first-dollar/route';

interface Props {
  data: FirstDollarScoreboardData | null;
  loading?: boolean;
}

export function FirstDollarScoreboard({ data, loading }: Props) {
  const sb = data || {
    authenticPayableFound: 0,
    liveAttemptsStarted: 0,
    brainSuccessfullySolved: 0,
    testsAndSafetyPassed: 0,
    realPrsCreated: 0,
    maintainerResponses: 0,
    prsMerged: 0,
    payoutsConfirmedUsd: 0,
    bankReceivedUsd: 0,
    realizedCashUsd: 0,
    prToMergeConversionRate: 0,
    expectedPipelineValueUsd: 0,
    realCashPerAutonomousHour: 0,
    aiBurnTodayUsd: 0,
    aiBurnMonthUsd: 0,
    aiBurnAllTimeUsd: 0,
    dailyBurnCapUsd: 2.0,
    monthlyBurnCapUsd: 15.0,
    netProfitLossUsd: 0,
    burnCapReached: false,
    totalAiCallsToday: 0,
  };

  const netPnl = Number(sb.netProfitLossUsd || 0);
  const netPositive = netPnl >= 0;

  return (
    <div className="rounded-2xl bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-emerald-500/40 p-6 shadow-2xl space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 tracking-wider uppercase">
              Revenue Maximization
            </span>
            <span className="text-xs font-mono text-slate-400">
              Zero-Trust Cash Capture Engine
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-slate-100 mt-1">
            FIRST-DOLLAR SCOREBOARD
          </h2>
        </div>

        {/* ONLY PRIMARY KPI */}
        <div className="px-5 py-3 rounded-xl bg-slate-950 border-2 border-emerald-500/60 flex items-center gap-3 shadow-lg shadow-emerald-950/40">
          <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400">
              Only Primary KPI: Realized Cash
            </div>
            <div className="text-2xl font-black font-mono text-emerald-400">
              ${(Number(sb.realizedCashUsd) || 0).toFixed(2)} USD
            </div>
          </div>
        </div>
      </div>

      {/* Revenue Maximization Metrics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-950/90 border border-slate-800">
        <div className="flex items-center justify-between px-3 py-1.5 border-r border-slate-800/80">
          <span className="text-xs text-slate-400 font-mono">Risk-Adjusted Pipeline Estimate — Not Revenue:</span>
          <span className="text-sm font-mono font-bold text-amber-400">
            ${(sb.expectedPipelineValueUsd || 0).toFixed(2)} USD
          </span>
        </div>
        <div className="flex items-center justify-between px-3 py-1.5 border-r border-slate-800/80">
          <span className="text-xs text-slate-400 font-mono">PR → Merge Conversion Rate:</span>
          <span className="text-sm font-mono font-bold text-cyan-400">
            {(sb.prToMergeConversionRate || 0).toFixed(1)}%
          </span>
        </div>
        <div className="flex items-center justify-between px-3 py-1.5">
          <span className="text-xs text-slate-400 font-mono">Real Cash / Autonomous Hour:</span>
          <span className="text-sm font-mono font-bold text-emerald-400">
            ${(sb.realCashPerAutonomousHour || 0).toFixed(2)}/hr
          </span>
        </div>
      </div>

      {/* Paid API Burn vs. Revenue Guardrail Bar */}
      <div className={`grid grid-cols-1 sm:grid-cols-4 gap-3 p-3.5 rounded-xl border ${sb.burnCapReached ? 'bg-rose-950/30 border-rose-500/60' : 'bg-slate-950/90 border-slate-800'}`}>
        <div className="flex flex-col justify-between px-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Generated (Realized Cash)</span>
          <span className="text-base font-mono font-bold text-emerald-400 mt-0.5">
            +${(Number(sb.realizedCashUsd) || 0).toFixed(2)} USD
          </span>
        </div>
        <div className="flex flex-col justify-between px-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">AI Burn Today ({sb.totalAiCallsToday || 0} calls)</span>
          <span className={`text-base font-mono font-bold mt-0.5 ${sb.burnCapReached ? 'text-rose-400' : 'text-amber-400'}`}>
            ${(Number(sb.aiBurnTodayUsd) || 0).toFixed(4)} / ${(Number(sb.dailyBurnCapUsd) || 2).toFixed(2)} cap
          </span>
        </div>
        <div className="flex flex-col justify-between px-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">AI Burn Month / All-Time</span>
          <span className="text-base font-mono font-bold text-slate-200 mt-0.5">
            ${(Number(sb.aiBurnMonthUsd) || 0).toFixed(4)} / ${(Number(sb.aiBurnAllTimeUsd) || 0).toFixed(4)}
          </span>
        </div>
        <div className="flex flex-col justify-between px-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Net P&amp;L (Generated − Burned)</span>
          <span className={`text-base font-mono font-black mt-0.5 ${netPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
            {netPositive ? '+' : '-'}${Math.abs(netPnl).toFixed(4)} USD
          </span>
        </div>
      </div>

      {/* 8-Step Conversion Pipeline Funnel */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {/* Step 1: Authentic Payable Found */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            1. Authentic Payable Found
          </div>
          <div className="text-xl font-bold font-mono text-cyan-400 mt-2">
            {sb.authenticPayableFound}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">Issue-proof verified</div>
        </div>

        {/* Step 2: Live Attempts Started */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            2. Live Attempts Started
          </div>
          <div className="text-xl font-bold font-mono text-amber-400 mt-2">
            {sb.liveAttemptsStarted}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">Sandbox executed</div>
        </div>

        {/* Step 3: Brain Solved */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            3. Brain Solved
          </div>
          <div className="text-xl font-bold font-mono text-indigo-400 mt-2">
            {sb.brainSuccessfullySolved}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">AI patch created</div>
        </div>

        {/* Step 4: Tests & Safety Passed */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            4. Tests & Safety Passed
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-2">
            {sb.testsAndSafetyPassed}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">0 regressions, &lt;250 lines</div>
        </div>

        {/* Step 5: REAL PRs Created */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            5. REAL PRs Created
          </div>
          <div className="text-xl font-bold font-mono text-purple-400 mt-2">
            {sb.realPrsCreated}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">External GitHub PRs</div>
        </div>

        {/* Step 6: Maintainer Responses */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            6. Maintainer Responses
          </div>
          <div className="text-xl font-bold font-mono text-sky-400 mt-2">
            {sb.maintainerResponses}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">Review feedback</div>
        </div>

        {/* Step 7: PRs Merged */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            7. PRs Merged
          </div>
          <div className="text-xl font-bold font-mono text-teal-400 mt-2">
            {sb.prsMerged}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">Accepted upstream</div>
        </div>

        {/* Step 8: Payouts Confirmed */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-mono text-slate-400 leading-tight">
            8. Payouts Confirmed
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-2">
            ${(Number(sb.payoutsConfirmedUsd) || 0).toFixed(2)}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">Verified on rail</div>
        </div>
      </div>

      {/* Accounting Purity Footer */}
      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 flex flex-col md:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Accounting Rule:</strong> Revenue remains $0.00 until BANK_RECEIVED is reconciled from official payment rail. No synthetic entries.
          </span>
        </div>
        <div className="font-mono text-emerald-400 font-bold shrink-0">
          BANK_RECEIVED: ${(Number(sb.bankReceivedUsd) || 0).toFixed(2)} USD
        </div>
      </div>
    </div>
  );
}
