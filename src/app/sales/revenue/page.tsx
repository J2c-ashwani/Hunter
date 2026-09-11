'use client';

import React, { useEffect, useState } from 'react';
import { DollarSign, ArrowDownRight, ArrowUpRight, ShieldCheck } from 'lucide-react';

function RevenueCard({ title, amount, subtitle, type }: { title: string, amount: number, subtitle: string, type: 'positive' | 'negative' | 'neutral' }) {
  return (
    <div className="p-5 rounded-xl bg-[#111827] border border-slate-800 flex flex-col justify-between shadow-lg relative overflow-hidden">
      <div className={`absolute inset-0 bg-gradient-to-br opacity-5 pointer-events-none ${
        type === 'positive' ? 'from-emerald-500' : type === 'negative' ? 'from-rose-500' : 'from-blue-500'
      }`} />
      
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-slate-400">{title}</h3>
          {type === 'positive' ? <ArrowUpRight className="w-4 h-4 text-emerald-400" /> : type === 'negative' ? <ArrowDownRight className="w-4 h-4 text-rose-400" /> : <DollarSign className="w-4 h-4 text-blue-400" />}
        </div>
        <div className={`text-2xl font-bold tracking-tight ${
          type === 'positive' ? 'text-emerald-400' : type === 'negative' ? 'text-rose-400' : 'text-blue-400'
        }`}>
          ${amount.toFixed(2)}
        </div>
      </div>
      <div className="mt-4 text-[10px] uppercase font-mono text-slate-500">
        {subtitle}
      </div>
    </div>
  );
}

export default function RevenuePage() {
  const [data, setData] = useState<{ events: any[], summary: any }>({ events: [], summary: {} });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/sales/revenue')
      .then(res => res.json())
      .then(json => {
        setData({
          events: Array.isArray(json?.events) ? json.events : [],
          summary: json?.summary || {}
        });
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const summary = data?.summary || {};
  const events = Array.isArray(data?.events) ? data.events : [];

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 bg-[#090d16] min-h-screen text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <DollarSign className="w-7 h-7 text-blue-500" />
            Immutable Revenue Ledger
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Append-only log of confirmed payments, refunds, and chargebacks.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <RevenueCard 
          title="Gross Revenue" 
          amount={summary.gross_revenue || 0} 
          subtitle="Confirmed Receipts" 
          type="positive" 
        />
        <RevenueCard 
          title="Refunds" 
          amount={summary.refunds || 0} 
          subtitle="Issued to Customers" 
          type="negative" 
        />
        <RevenueCard 
          title="Chargebacks" 
          amount={summary.chargebacks || 0} 
          subtitle="Disputed transactions" 
          type="negative" 
        />
        <RevenueCard 
          title="Net Revenue" 
          amount={summary.net_revenue || 0} 
          subtitle="After reversals" 
          type="neutral" 
        />
      </div>

      <div className="bg-[#111827] rounded-xl border border-slate-800 overflow-hidden shadow-lg">
        <div className="px-6 py-5 border-b border-slate-800 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-bold text-slate-100">
            Event Log
          </h2>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900/50 text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <th className="px-6 py-3 font-medium">Verified At</th>
                <th className="px-6 py-3 font-medium">Type</th>
                <th className="px-6 py-3 font-medium">Product / Provider</th>
                <th className="px-6 py-3 font-medium">Tx ID</th>
                <th className="px-6 py-3 font-medium text-right">Net Usd</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">Loading ledger...</td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">No revenue events recorded.</td>
                </tr>
              ) : (
                events.map((ev: any) => (
                  <tr key={ev.id} className="hover:bg-slate-800/20 transition">
                    <td className="px-6 py-4 text-slate-400 font-mono text-xs">
                      {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : '—'}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-mono uppercase border ${
                        ev.event_type === 'CONFIRMED_REVENUE' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                        'bg-rose-500/10 text-rose-400 border-rose-500/20'
                      }`}>
                        {ev.event_type}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-300">
                      <div>{ev.product_id}</div>
                      <div className="text-xs text-slate-500">{ev.payment_provider}</div>
                    </td>
                    <td className="px-6 py-4 text-slate-500 font-mono text-xs">
                      {ev.transaction_id}
                    </td>
                    <td className={`px-6 py-4 text-right font-bold ${
                      (Number(ev.net_usd) || 0) > 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}>
                      {(Number(ev.net_usd) || 0) > 0 ? '+' : ''}{(Number(ev.net_usd) || 0).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
