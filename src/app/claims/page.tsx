'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle2, XCircle, Clock, ShieldCheck, FileCheck, RefreshCw } from 'lucide-react';

export default function ClaimsHistoryPage() {
  const [claims, setClaims] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchClaims = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/opportunities');
      const data = await res.json();
      // Collect claims across all opportunities or from direct DB
      const opps = data.opportunities || [];
      const claimedOpps = opps.filter(
        (o: any) => o.status === 'COMPLETED' || o.status === 'PAYOUT_PENDING' || o.status === 'PAYOUT_CONFIRMED'
      );
      setClaims(claimedOpps);
    } catch (err) {
      console.error('Error loading claims:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchClaims();
  }, []);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>Opportunity Claims & Execution Ledger</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit history of all executed claims with idempotency signatures, response evidence, and receipt codes.
          </p>
        </div>

        <button
          onClick={fetchClaims}
          disabled={isLoading}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-emerald-400' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Claims Table */}
      <div className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="p-4">Opportunity</th>
                <th className="p-4">Category</th>
                <th className="p-4">Reward</th>
                <th className="p-4">Status</th>
                <th className="p-4">Payout Rail</th>
                <th className="p-4">Last Verified</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {claims.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No claims executed yet.
                  </td>
                </tr>
              ) : (
                claims.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-900/40 transition">
                    <td className="p-4 font-sans font-medium text-slate-100 max-w-xs truncate">
                      {c.title}
                    </td>
                    <td className="p-4 text-slate-400 text-[11px]">{c.category}</td>
                    <td className="p-4 font-bold text-emerald-400">
                      ${(Number(c.rewardAmount) || 0).toFixed(2)} {c.rewardCurrency}
                    </td>
                    <td className="p-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-800/60">
                        {c.status}
                      </span>
                    </td>
                    <td className="p-4 text-slate-300">{c.payoutMethod}</td>
                    <td className="p-4 text-slate-500 text-[10px]">
                      {new Date(c.lastVerifiedAt).toLocaleString()}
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
