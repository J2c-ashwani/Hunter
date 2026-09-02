'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  Activity, 
  Search, 
  Target, 
  History, 
  Settings,
  Store,
  Users,
  Package,
  DollarSign,
  SlidersHorizontal,
  Shield
} from 'lucide-react';
import { clsx } from 'clsx';

const hunterNavigation = [
  { name: 'Live Dashboard', href: '/', icon: Activity },
  { name: 'Discovery Engine', href: '/discovery', icon: Search },
  { name: 'Ready Queue', href: '/ready', icon: Target },
  { name: 'Submitted PRs', href: '/claims', icon: Package },
  { name: 'Execution Rules', href: '/rules', icon: Shield },
  { name: 'Payout History', href: '/payouts', icon: History },
  { name: 'System Settings', href: '/settings', icon: Settings },
];

const salesNavigation = [
  { name: 'Sales Dashboard', href: '/sales', icon: Store },
  { name: 'Prospects', href: '/sales/prospects', icon: Users },
  { name: 'Products', href: '/sales/products', icon: Package },
  { name: 'Revenue', href: '/sales/revenue', icon: DollarSign },
  { name: 'Sales Settings', href: '/sales/settings', icon: SlidersHorizontal },
];

export function Navigation() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col h-full bg-[#090d16] border-r border-slate-800 w-64 p-4 text-slate-300 overflow-y-auto">
      <div className="mb-8 px-2">
        <h1 className="text-xl font-bold text-white tracking-tight">Hunter AI</h1>
        <p className="text-xs text-slate-500 mt-1">Zero-Touch Enterprise</p>
      </div>

      <div className="flex flex-col gap-6 flex-1">
        <div>
          <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 px-2">
            Core Operations
          </h2>
          <nav className="space-y-1">
            {hunterNavigation.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={clsx(
                    "flex items-center px-2 py-2 text-sm font-medium rounded-md group transition-colors",
                    isActive 
                      ? "bg-emerald-500/10 text-emerald-400" 
                      : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
                  )}
                >
                  <Icon className={clsx("mr-3 h-5 w-5", isActive ? "text-emerald-400" : "text-slate-500 group-hover:text-slate-400")} />
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 px-2">
            Commercial Sales
          </h2>
          <nav className="space-y-1">
            {salesNavigation.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={clsx(
                    "flex items-center px-2 py-2 text-sm font-medium rounded-md group transition-colors",
                    isActive 
                      ? "bg-blue-500/10 text-blue-400" 
                      : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
                  )}
                >
                  <Icon className={clsx("mr-3 h-5 w-5", isActive ? "text-blue-400" : "text-slate-500 group-hover:text-slate-400")} />
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}
