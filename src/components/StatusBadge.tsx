import React from 'react';
import { OpportunityStatus, PriorityTier } from '@/types';
import { CheckCircle, AlertTriangle, Clock, XCircle, ShieldAlert, Sparkles, UserCheck } from 'lucide-react';

interface StatusBadgeProps {
  status: OpportunityStatus | string;
  className?: string;
}

export function StatusBadge({ status, className = '' }: StatusBadgeProps) {
  let badgeStyle = 'bg-slate-800 text-slate-300 border-slate-700';
  let Icon = Clock;
  let label = (status || 'UNKNOWN').replace(/_/g, ' ');

  switch (status) {
    case 'RESEARCH_DISCOVERED':
      badgeStyle = 'bg-cyan-950/80 text-cyan-300 border-cyan-700/60 shadow-[0_0_10px_rgba(6,182,212,0.15)]';
      Icon = Sparkles;
      label = 'RESEARCH CANDIDATE';
      break;
    case 'READY':
      badgeStyle = 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60 shadow-[0_0_12px_rgba(16,185,129,0.2)]';
      Icon = Sparkles;
      break;
    case 'HUMAN_REQUIRED':
      badgeStyle = 'bg-amber-950/80 text-amber-300 border-amber-600/70 animate-pulse-subtle';
      Icon = UserCheck;
      label = 'HUMAN ACTION REQUIRED';
      break;
    case 'PAYOUT_CONFIRMED':
    case 'COMPLETED':
      badgeStyle = 'bg-green-950/80 text-green-300 border-green-700/60';
      Icon = CheckCircle;
      break;
    case 'PAYOUT_PENDING':
    case 'EXECUTING':
    case 'VERIFYING':
      badgeStyle = 'bg-blue-950/80 text-blue-300 border-blue-700/60';
      Icon = Clock;
      break;
    case 'SCAM_SUSPECTED':
      badgeStyle = 'bg-rose-950/90 text-rose-300 border-rose-700/70';
      Icon = ShieldAlert;
      break;
    case 'REJECTED':
    case 'INELIGIBLE':
    case 'CASH_REQUIRED':
      badgeStyle = 'bg-red-950/80 text-red-300 border-red-800/60';
      Icon = XCircle;
      break;
    default:
      badgeStyle = 'bg-slate-900 text-slate-400 border-slate-800';
      Icon = Clock;
      break;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wider border ${badgeStyle} ${className}`}
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}

export function PriorityBadge({ tier }: { tier: PriorityTier | string }) {
  let tierStyle = 'bg-slate-800 text-slate-300 border-slate-700';

  switch (tier) {
    case 'P0':
      tierStyle = 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50 font-bold';
      break;
    case 'P1':
      tierStyle = 'bg-cyan-500/20 text-cyan-400 border-cyan-500/50';
      break;
    case 'P2':
      tierStyle = 'bg-blue-500/20 text-blue-400 border-blue-500/50';
      break;
    case 'P3':
      tierStyle = 'bg-amber-500/20 text-amber-400 border-amber-500/50';
      break;
    case 'P4':
      tierStyle = 'bg-slate-700 text-slate-400 border-slate-600';
      break;
    case 'P5':
    default:
      tierStyle = 'bg-red-500/10 text-red-400 border-red-500/30';
      break;
  }

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-semibold border ${tierStyle}`}>
      {tier}
    </span>
  );
}
