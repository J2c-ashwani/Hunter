'use client';

import React, { useState, useEffect } from 'react';
import { OpportunityCard } from '@/components/OpportunityCard';
import { Opportunity } from '@/types';
import { Zap, RefreshCw, Sparkles, CheckCircle2 } from 'lucide-react';

export default function ReadyQueuePage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBatchExecuting, setIsBatchExecuting] = useState(false);

  const fetchReadyOpps = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/opportunities?status=READY&sortBy=priority_score');
      const data = await res.json();
      setOpportunities(data.opportunities || []);
    } catch (err) {
      console.error('Error fetching ready queue:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReadyOpps();
  }, []);

  const handleClaimSingle = async (id: string) => {
    try {
      const res = await fetch(`/api/opportunities/${id}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        fetchReadyOpps();
      }
    } catch (err) {
      console.error('Error claiming:', err);
    }
  };

  const handleExecuteAllP0 = async () => {
    setIsBatchExecuting(true);
    const p0Items = opportunities.filter((o) => o.priorityTier === 'P0');
    for (const item of p0Items) {
      await handleClaimSingle(item.id);
    }
    setIsBatchExecuting(false);
    fetchReadyOpps();
  };

  const totalReadyValue = opportunities.reduce((acc, o) => acc + o.rewardAmount, 0);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Zap className="w-5 h-5 text-emerald-400" />
            <span>Execution-Ready Opportunities Queue</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Verified, zero-cash opportunities meeting 100% eligibility criteria with automation clearance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchReadyOpps}
            disabled={isLoading}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-emerald-400' : ''}`} />
            <span>Refresh</span>
          </button>

          {opportunities.some((o) => o.priorityTier === 'P0') && (
            <button
              onClick={handleExecuteAllP0}
              disabled={isBatchExecuting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-950 transition disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isBatchExecuting ? 'Executing P0 Batch...' : 'Batch Execute P0'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Banner */}
      <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-800/40 flex items-center justify-between font-mono text-xs">
        <div className="flex items-center gap-2 text-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{opportunities.length} opportunities ready for execution</span>
        </div>
        <div className="text-slate-300">
          Total Queue Yield Value:{' '}
          <strong className="text-emerald-400 font-bold">${totalReadyValue.toFixed(2)} USD</strong>
        </div>
      </div>

      {/* Grid */}
      {opportunities.length === 0 ? (
        <div className="p-12 rounded-xl bg-slate-900/30 border border-slate-800 text-center space-y-2">
          <div className="text-slate-400 text-sm">No opportunities currently in ready status.</div>
          <div className="text-xs text-slate-500 font-mono">
            The autonomous discovery worker continuously ingests and prepares candidates 24/7.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {opportunities.map((opp) => (
            <OpportunityCard key={opp.id} opportunity={opp} onClaim={handleClaimSingle} />
          ))}
        </div>
      )}
    </div>
  );
}
