'use client';

import React, { useEffect, useState } from 'react';
import { 
  Store, 
  Users, 
  DollarSign, 
  ShieldCheck,
  TrendingUp,
  Activity,
  ArrowRight
} from 'lucide-react';
import Link from 'next/link';

function SalesMetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  footerNote
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: any;
  footerNote: string;
}) {
  return (
    <div className="p-5 rounded-xl bg-[#111827] border border-slate-800 flex flex-col justify-between shadow-lg relative overflow-hidden group">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent pointer-events-none" />
      
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-300 tracking-wide">{title}</h3>
          <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
            <Icon className="w-5 h-5" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-white tracking-tight">{value}</span>
        </div>
        <p className="text-xs text-slate-400 mt-2">{subtitle}</p>
      </div>

      <div className="mt-5 pt-3 border-t border-slate-800/80">
        <p className="text-[10px] uppercase tracking-widest font-mono text-slate-500 font-semibold truncate">
          {footerNote}
        </p>
      </div>
    </div>
  );
}

export default function SalesDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // DEV INSTRUCTION: Do not begin by building the entire sales platform. 
  // The only business acceptance criterion is closing minimum 1 verified sale.

  useEffect(() => {
    fetch('/api/sales/analytics')
      .then(res => res.json())
      .then(json => {
        setData(json);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <div className="p-8 text-blue-400">Loading Commercial Sales Engine...</div>;
  }

  const metrics = data?.metrics || {};
  const revenue = data?.revenue || {};
  const recentEvents = data?.recentEvents || [];

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 bg-[#090d16] min-h-screen text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <Store className="w-7 h-7 text-blue-500" />
            Commercial Sales Engine
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Autonomous agent pipeline for direct software sales (TwinGenie & FSI Digital).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SalesMetricCard
          title="Prospect Pipeline"
          value={metrics.prospects_discovered || 0}
          subtitle={`${metrics.active_conversations || 0} Active Conversations`}
          icon={Users}
          footerNote={`${metrics.prospects_qualified || 0} Qualified / ${metrics.checkout_starts || 0} Intents`}
        />

        <SalesMetricCard
          title="Gross Revenue"
          value={`$${(revenue.gross_revenue || 0).toFixed(2)}`}
          subtitle={`${metrics.confirmed_sales || 0} Confirmed Sales`}
          icon={TrendingUp}
          footerNote="Processed via verified payment rails"
        />

        <SalesMetricCard
          title="Cost of Sales"
          value={`$${(revenue.fees || 0 + revenue.ai_cost || 0).toFixed(2)}`}
          subtitle="Rail Fees + Agent LLM Compute"
          icon={Activity}
          footerNote={`Fees: $${(revenue.fees || 0).toFixed(2)} | AI: $${(revenue.ai_cost || 0).toFixed(2)}`}
        />

        <SalesMetricCard
          title="Net Contribution"
          value={`$${(revenue.net_contribution || 0).toFixed(2)}`}
          subtitle="Gross Revenue - Total Costs"
          icon={DollarSign}
          footerNote="Net retained capital"
        />
      </div>

      <div className="bg-[#111827] rounded-xl border border-slate-800 overflow-hidden shadow-lg">
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-500" />
            Verified Revenue Ledger (Latest Events)
          </h2>
          <Link href="/sales/revenue" className="text-sm text-blue-400 hover:text-blue-300 font-medium">
            View Immutable Log &rarr;
          </Link>
        </div>
        
        {recentEvents.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No confirmed revenue events yet. 
            <br />
            Waiting for automated sales engine to close first inbound customer.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900/50 text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <th className="px-6 py-3 font-medium">Time</th>
                  <th className="px-6 py-3 font-medium">Product</th>
                  <th className="px-6 py-3 font-medium">Provider</th>
                  <th className="px-6 py-3 font-medium">Net Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 text-sm">
                {recentEvents.map((ev: any) => (
                  <tr key={ev.id} className="hover:bg-slate-800/20 transition">
                    <td className="px-6 py-4 text-slate-400 font-mono text-xs">
                      {new Date(ev.timestamp).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-200">
                      {ev.product_id}
                    </td>
                    <td className="px-6 py-4 text-slate-400">
                      {ev.payment_provider} <br />
                      <span className="text-[10px] text-slate-500 font-mono">{ev.transaction_id}</span>
                    </td>
                    <td className="px-6 py-4 font-bold text-blue-400">
                      +${(ev.net_usd || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
