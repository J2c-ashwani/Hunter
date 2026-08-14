'use client';

import React, { useState, useEffect } from 'react';
import { OpportunityCard } from '@/components/OpportunityCard';
import { HumanActionModal } from '@/components/HumanActionModal';
import { Opportunity } from '@/types';
import { Zap, RefreshCw, Sparkles, CheckCircle2 } from 'lucide-react';

export default function ReadyQueuePage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [selectedHumanOpp, setSelectedHumanOpp] = useState<Opportunity | null>(null);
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
    const targetOpp = opportunities.find((o) => o.id === id);
    if (targetOpp && (targetOpp.status === 'HUMAN_REQUIRED' || targetOpp.automationStatus === 'AUTOMATION_PROHIBITED')) {
      setSelectedHumanOpp(targetOpp);
      return;
    }

    try {
      const res = await fetch(`/api/opportunities/${id}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (data.requiresHumanAction || data.error?.includes('HUMAN ACTION REQUIRED')) {
        if (targetOpp) {
          setSelectedHumanOpp(targetOpp);
        }
        fetchReadyOpps();
      } else if (res.ok && data.success) {
        fetchReadyOpps();
      } else {
        alert(data.error || 'Execution failed.');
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

  const totalReadyValue = opportunities.reduce((acc, o) => acc + (Number(o.rewardAmount) || 0), 0);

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
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 transition"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          {opportunities.length > 0 && (
            <button
              onClick={handleExecuteAllP0}
              disabled={isBatchExecuting}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-950 transition disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isBatchExecuting ? 'Batch Executing...' : 'Execute All P0 (Dry Run)'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-400 font-medium">Ready in Queue</span>
          <span className="text-lg font-bold font-mono text-slate-100">{opportunities.length}</span>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-400 font-medium">Total Queue Value</span>
          <span className="text-lg font-bold font-mono text-emerald-400">${totalReadyValue.toFixed(2)} USD</span>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-400 font-medium">Highest Tier</span>
          <span className="text-lg font-bold font-mono text-cyan-300">
            {opportunities[0]?.priorityTier || 'N/A'}
          </span>
        </div>
      </div>

      {/* Opportunity Grid */}
      {opportunities.length === 0 ? (
        <div className="p-12 rounded-xl bg-slate-900/30 border border-slate-800 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-slate-600 mx-auto" />
          <div className="text-slate-300 font-bold text-sm">Ready Queue Empty</div>
          <div className="text-xs text-slate-500 font-mono">
            All discovered opportunities have either been claimed or routed to HITL.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {opportunities.map((opp) => (
            <OpportunityCard
              key={opp.id}
              opportunity={opp}
              onClaim={handleClaimSingle}
              onVerify={(targetOpp) => setSelectedHumanOpp(targetOpp)}
            />
          ))}
        </div>
      )}

      {/* Human Action Modal */}
      {selectedHumanOpp && (
        <HumanActionModal
          opportunity={selectedHumanOpp}
          isOpen={Boolean(selectedHumanOpp)}
          onClose={() => setSelectedHumanOpp(null)}
          onSuccess={() => {
            setSelectedHumanOpp(null);
            fetchReadyOpps();
          }}
        />
      )}
    </div>
  );
}
