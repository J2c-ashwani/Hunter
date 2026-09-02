'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle2, GitPullRequest, ExternalLink, RefreshCw, Clock } from 'lucide-react';

export default function ClaimsHistoryPage() {
  const [claims, setClaims] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchClaims = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/claims');
      const data = await res.json();
      setClaims(data.claims || []);
    } catch (err) {
      console.error('Error loading claims:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchClaims();
    const interval = setInterval(fetchClaims, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>Opportunity Claims & Live Pull Requests</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit history of all executed bounties with live Pull Request links, commit SHAs, and escrow statuses.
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
                <th className="p-4">Pull Request</th>
                <th className="p-4">Reward</th>
                <th className="p-4">Status</th>
                <th className="p-4">Commit SHA</th>
                <th className="p-4">Submitted At</th>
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
                    <td className="p-4">
                      {c.github_pr_url ? (
                        <a
                          href={c.github_pr_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-purple-950/60 text-purple-300 hover:text-purple-100 hover:bg-purple-900/80 border border-purple-800/60 transition"
                        >
                          <GitPullRequest className="w-3.5 h-3.5" />
                          <span>PR #{c.github_pr_number || 'View'}</span>
                          <ExternalLink className="w-3 h-3 ml-0.5 opacity-70" />
                        </a>
                      ) : (
                        <span className="text-slate-500 italic">No PR Link</span>
                      )}
                    </td>
                    <td className="p-4 font-bold text-emerald-400">
                      ${Number(c.reward_amount || 0).toFixed(2)} USD
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        c.execution_status === 'SUBMITTED' || c.execution_status === 'SUCCESS'
                          ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800/60'
                          : c.execution_status === 'FAILED'
                          ? 'bg-rose-950/70 text-rose-300 border-rose-800/60'
                          : 'bg-amber-950/70 text-amber-300 border-amber-800/60'
                      }`}>
                        {c.execution_status}
                      </span>
                    </td>
                    <td className="p-4 text-slate-400 text-[11px] font-mono">
                      {c.commit_sha ? c.commit_sha.slice(0, 7) : '—'}
                    </td>
                    <td className="p-4 text-slate-500 text-[10px]">
                      {c.executed_at ? new Date(c.executed_at).toLocaleString() : '—'}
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
