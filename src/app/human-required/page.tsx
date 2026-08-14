'use client';

import React, { useState, useEffect } from 'react';
import { OpportunityCard } from '@/components/OpportunityCard';
import { HumanActionModal } from '@/components/HumanActionModal';
import { Opportunity } from '@/types';
import { UserCheck, ShieldAlert, CheckCircle2, ArrowRight } from 'lucide-react';

export default function HumanRequiredPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [selectedOpp, setSelectedOpp] = useState<Opportunity | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchHumanOpps = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/opportunities?status=HUMAN_REQUIRED');
      const data = await res.json();
      setOpportunities(data.opportunities || []);
    } catch (err) {
      console.error('Error fetching human required opps:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHumanOpps();
  }, []);

  const totalValue = opportunities.reduce((acc, o) => acc + o.rewardAmount, 0);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-amber-400" />
          <span>Human Action Required Center (HITL Gate)</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          High-value legitimate opportunities that strictly require human confirmation, KYC declaration, or OTP validation before execution.
        </p>
      </div>

      {/* Safety Guarantee Banner */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 space-y-1">
          <div className="font-bold text-slate-200">Compliance & Anti-Fraud Guarantee</div>
          <p className="text-slate-400 leading-relaxed">
            The autonomous agent will never attempt to bypass CAPTCHA, submit forged documents, or manufacture false identities. Any opportunity requiring personal sworn consent is safely routed here for explicit 1-click owner verification.
          </p>
        </div>
      </div>

      {/* Grid */}
      {opportunities.length === 0 ? (
        <div className="p-12 rounded-xl bg-slate-900/30 border border-slate-800 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-75" />
          <div className="text-slate-200 font-bold text-sm">All Human Actions Cleared!</div>
          <div className="text-xs text-slate-500 font-mono">
            No opportunities currently paused awaiting owner identity declaration.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {opportunities.map((opp) => (
            <div
              key={opp.id}
              className="p-5 rounded-xl bg-[#0f172a] border border-amber-500/40 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-emerald-400 font-bold text-sm">
                    ${(Number(opp.rewardAmount) || 0).toFixed(2)} USD
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-700/60">
                    {opp.humanActionRequiredReason || 'KYC / DECLARATION'}
                  </span>
                </div>

                <h3 className="font-bold text-slate-100 text-sm leading-snug">{opp.title}</h3>
                <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">
                  {opp.description}
                </p>

                <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] text-amber-300 font-mono">
                  Instructions: {opp.humanActionInstructions}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
                <span className="text-[10px] text-slate-500 font-mono">{opp.sourceDomain}</span>
                <button
                  onClick={() => setSelectedOpp(opp)}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-amber-950 transition"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Verify & Claim</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {selectedOpp && (
        <HumanActionModal
          opportunity={selectedOpp}
          isOpen={Boolean(selectedOpp)}
          onClose={() => setSelectedOpp(null)}
          onSuccess={() => {
            setSelectedOpp(null);
            fetchHumanOpps();
          }}
        />
      )}
    </div>
  );
}
