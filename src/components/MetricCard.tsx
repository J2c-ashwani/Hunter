import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  delta?: string;
  isPositive?: boolean;
  icon: LucideIcon;
  variant?: 'default' | 'emerald' | 'amber' | 'blue' | 'rose';
}

export function MetricCard({
  title,
  value,
  subtitle,
  delta,
  isPositive = true,
  icon: Icon,
  variant = 'default',
}: MetricCardProps) {
  let borderStyle = 'border-slate-800/80';
  let iconStyle = 'bg-slate-800 text-slate-400';
  let valueStyle = 'text-slate-100';

  if (variant === 'emerald') {
    borderStyle = 'border-emerald-900/40 hover:border-emerald-700/60';
    iconStyle = 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
    valueStyle = 'text-emerald-400';
  } else if (variant === 'amber') {
    borderStyle = 'border-amber-900/40 hover:border-amber-700/60';
    iconStyle = 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
    valueStyle = 'text-amber-300';
  } else if (variant === 'blue') {
    borderStyle = 'border-blue-900/40 hover:border-blue-700/60';
    iconStyle = 'bg-blue-500/10 text-blue-400 border border-blue-500/20';
    valueStyle = 'text-blue-300';
  } else if (variant === 'rose') {
    borderStyle = 'border-rose-900/40 hover:border-rose-700/60';
    iconStyle = 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
    valueStyle = 'text-rose-300';
  }

  return (
    <div
      className={`p-4 rounded-xl bg-[#0f172a]/70 border ${borderStyle} transition-all duration-200 hover:shadow-lg flex flex-col justify-between`}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-slate-400">{title}</span>
        <div className={`p-2 rounded-lg ${iconStyle}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>

      <div>
        <div className={`text-2xl font-bold font-mono tracking-tight ${valueStyle}`}>
          {value}
        </div>
        {(subtitle || delta) && (
          <div className="flex items-center gap-2 mt-1 text-[11px]">
            {delta && (
              <span
                className={`font-semibold font-mono ${
                  isPositive ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {delta}
              </span>
            )}
            {subtitle && <span className="text-slate-500">{subtitle}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
