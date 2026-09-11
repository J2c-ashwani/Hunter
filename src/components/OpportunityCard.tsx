'use client';

import React from 'react';
import Link from 'next/link';
import { Opportunity } from '@/types';
import { StatusBadge, PriorityBadge } from './StatusBadge';
import { Clock, Zap, UserCheck } from 'lucide-react';

interface OpportunityCardProps {
  opportunity: Opportunity;
  onClaim?: (id: string) => void;
  onVerify?: (opp: Opportunity) => void;
  isClaiming?: boolean;
}

export function OpportunityCard({
  opportunity: opp,
  onClaim,
  onVerify,
  isClaiming = false,
}: OpportunityCardProps) {
  const requiresHuman = opp.status === 'HUMAN_REQUIRED' || opp.automationStatus === 'AUTOMATION_PROHIBITED';
  const isAutoReady = opp.status === 'READY' && opp.automationStatus === 'AUTOMATION_ALLOWED';

  return (
    <div className={`p-5 rounded-xl bg-[#0f172a]/80 border transition-all shadow-md flex flex-col justify-between group ${
      requiresHuman ? 'border-amber-500/40 hover:border-amber-500/70' : 'border-slate-800/80 hover:border-slate-700'
    }`}>
      <div>
        {/* Top bar: Category + Priority + Urgency */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <PriorityBadge tier={opp.priorityTier} />
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {(opp.category || 'OPPORTUNITY').replace(/_/g, ' ')}
            </span>
          </div>

          <StatusBadge status={opp.status} />
        </div>

        {/* Title */}
        <Link
          href={`/opportunities/${opp.id}`}
          className="font-bold text-slate-100 group-hover:text-emerald-400 transition-colors line-clamp-2 text-sm leading-snug mb-2"
        >
          {opp.title}
        </Link>

        {/* Description snippet */}
        <p className="text-xs text-slate-400 line-clamp-2 mb-4 leading-relaxed">
          {opp.description}
        </p>

        {/* Key Metrics Matrix: Reward, Time, $/min */}
        <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-950/60 border border-slate-800/80 mb-4 text-xs font-mono">
          <div>
            <div className="text-[10px] text-slate-500 uppercase">Reward</div>
            <div className="font-bold text-emerald-400 text-sm">
              ${(Number(opp.rewardAmount) || 0).toFixed(2)}
            </div>
          </div>

          <div>
            <div className="text-[10px] text-slate-500 uppercase">Time</div>
            <div className="text-slate-300 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-500" />
              {(Number(opp.estimatedTimeSeconds) || 0) < 60
                ? `${Number(opp.estimatedTimeSeconds) || 0}s`
                : `${((Number(opp.estimatedTimeSeconds) || 0) / 60).toFixed(1)}m`}
            </div>
          </div>

          <div>
            <div className="text-[10px] text-slate-500 uppercase">Rate</div>
            <div className="font-bold text-cyan-300">
              ${(Number(opp.moneyPerMinute) || 0).toFixed(2)}/m
            </div>
          </div>
        </div>
      </div>

      {/* Footer: Source + Actions */}
      <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3 text-xs">
        <div className="text-[11px] text-slate-500 truncate max-w-[140px]" title={opp.sourceDomain}>
          {opp.sourceDomain}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/opportunities/${opp.id}`}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition"
          >
            Dossier
          </Link>

          {requiresHuman ? (
            <button
              onClick={() => (onVerify ? onVerify(opp) : onClaim ? onClaim(opp.id) : null)}
              disabled={isClaiming}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-[0_0_10px_rgba(245,158,11,0.3)] transition disabled:opacity-50"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Verify & Claim</span>
            </button>
          ) : isAutoReady && onClaim ? (
            <button
              onClick={() => onClaim(opp.id)}
              disabled={isClaiming}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-[0_0_10px_rgba(16,185,129,0.3)] transition disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isClaiming ? 'Claiming...' : 'Claim'}</span>
            </button>
          ) : opp.status === 'RESEARCH_DISCOVERED' ? (
            <span className="text-[10px] font-mono px-2 py-1 rounded bg-slate-900 text-cyan-400 border border-cyan-800/40">
              Observation Only
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
