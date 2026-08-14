'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Compass,
  Zap,
  UserCheck,
  CheckCircle2,
  WalletCards,
  User,
  Radio,
  BarChart3,
  ScrollText,
  Shield,
  Settings,
  Flame,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/opportunities', label: 'All Opportunities', icon: Compass },
  { href: '/ready', label: 'Ready to Claim', icon: Zap, highlight: true },
  { href: '/human-required', label: 'Human Action Required', icon: UserCheck, alert: true },
  { href: '/claims', label: 'Claim History', icon: CheckCircle2 },
  { href: '/payouts', label: 'Payout Ledger', icon: WalletCards },
  { href: '/accounts', label: 'Owner Profile', icon: User },
  { href: '/sources', label: 'Source Adapters', icon: Radio },
  { href: '/analytics', label: '30-Day Experiment', icon: BarChart3 },
  { href: '/audit', label: 'Audit Logs', icon: ScrollText },
  { href: '/security', label: 'Zero-Trust Security', icon: Shield },
  { href: '/settings', label: 'Settings & Controls', icon: Settings },
];

export function Navigation() {
  const pathname = usePathname();

  return (
    <aside className="w-64 bg-[#0d1322] border-r border-slate-800/80 flex flex-col h-screen sticky top-0 z-30 select-none">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-800/80 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold shadow-[0_0_15px_rgba(16,185,129,0.15)]">
          <Flame className="w-5 h-5" />
        </div>
        <div>
          <div className="font-bold text-sm text-slate-100 tracking-wide flex items-center gap-1.5">
            RESILIENT PASTEUR
            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-mono px-1.5 py-0.2 rounded border border-emerald-500/30">
              v1.0
            </span>
          </div>
          <div className="text-[11px] text-slate-400 font-mono">Zero-Cash Hunter</div>
        </div>
      </div>

      {/* Nav Items */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500">
          Core Operations
        </div>
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 font-semibold border border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.1)]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-emerald-400' : item.alert ? 'text-amber-400' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
              {item.highlight && (
                <span className="ml-auto w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* 24/7 Status Indicator Footer */}
      <div className="p-4 border-t border-slate-800/80 bg-slate-950/40">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-slate-400 text-[11px]">Daemon State</span>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            24/7 ACTIVE
          </span>
        </div>
        <div className="text-[10px] text-slate-500 font-mono">
          Strict Zero-Cash: <span className="text-slate-300 font-bold">$0.00 spend</span>
        </div>
      </div>
    </aside>
  );
}
