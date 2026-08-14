'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Opportunity, OpportunityEvidence } from '@/types';
import { StatusBadge, PriorityBadge } from '@/components/StatusBadge';
import { HumanActionModal } from '@/components/HumanActionModal';
import {
  ArrowLeft,
  Clock,
  DollarSign,
  ShieldCheck,
  ShieldAlert,
  Zap,
  UserCheck,
  ExternalLink,
  Lock,
  Calendar,
  Layers,
  FileCheck,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';

export default function OpportunityDossierPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [opp, setOpp] = useState<Opportunity | null>(null);
  const [evidence, setEvidence] = useState<OpportunityEvidence | null>(null);
  const [claim, setClaim] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isClaiming, setIsClaiming] = useState(false);
  const [showHumanModal, setShowHumanModal] = useState(false);

  const fetchDossier = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/opportunities/${id}`);
      if (!res.ok) throw new Error('Not found');
      const data = await res.json();
      setOpp(data.opportunity);
      setEvidence(data.evidence);
      setClaim(data.claim);
    } catch (err) {
      console.error('Error loading dossier:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchDossier();
  }, [id]);

  const handleClaim = async () => {
    if (!opp) return;
    if (opp.status === 'HUMAN_REQUIRED' || opp.automationStatus === 'AUTOMATION_PROHIBITED') {
      setShowHumanModal(true);
      return;
    }
    setIsClaiming(true);
    try {
      const res = await fetch(`/api/opportunities/${opp.id}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (data.requiresHumanAction || data.error?.includes('HUMAN ACTION REQUIRED')) {
        setShowHumanModal(true);
        fetchDossier();
      } else if (res.ok && data.success) {
        fetchDossier();
      } else {
        alert(data.error || 'Claim failed.');
      }
    } catch (err) {
      console.error('Claim error:', err);
    } finally {
      setIsClaiming(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-12 text-center text-slate-400 font-mono text-xs">
        Loading Opportunity Dossier #{id}...
      </div>
    );
  }

  if (!opp) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="text-slate-200 font-bold">Opportunity Not Found</div>
        <Link
          href="/opportunities"
          className="text-xs text-emerald-400 hover:underline font-mono inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to opportunities
        </Link>
      </div>
    );
  }

  const requiresHuman = opp.status === 'HUMAN_REQUIRED' || opp.automationStatus === 'AUTOMATION_PROHIBITED';

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition font-mono"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Feed</span>
        </button>

        <div className="flex items-center gap-2">
          {requiresHuman ? (
            <button
              onClick={() => setShowHumanModal(true)}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg shadow-amber-950 transition"
            >
              <UserCheck className="w-4 h-4" />
              <span>Resolve Human Action & Verify</span>
            </button>
          ) : opp.status === 'READY' ? (
            <button
              onClick={handleClaim}
              disabled={isClaiming}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950 transition disabled:opacity-50"
            >
              <Zap className="w-4 h-4" />
              <span>{isClaiming ? 'Executing Claim...' : 'Execute Claim Now'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Main Dossier Header */}
      <div className="p-6 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <PriorityBadge tier={opp.priorityTier} />
            <span className="text-xs font-mono px-2.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {opp.category.replace(/_/g, ' ')}
            </span>
          </div>

          <StatusBadge status={opp.status} />
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-100 mb-2 leading-snug">{opp.title}</h1>
          <p className="text-xs text-slate-300 leading-relaxed font-sans">{opp.description}</p>
        </div>

        {/* Financial Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800/80 text-xs font-mono">
          <div>
            <div className="text-[10px] text-slate-500 uppercase">Gross Reward</div>
            <div className="text-lg font-bold text-emerald-400">
              ${opp.rewardAmount.toFixed(2)} {opp.rewardCurrency}
            </div>
          </div>

          <div>
            <div className="text-[10px] text-slate-500 uppercase">Execution Rate</div>
            <div className="text-lg font-bold text-cyan-300">
              ${opp.moneyPerMinute.toFixed(2)}/m
            </div>
          </div>

          <div>
            <div className="text-[10px] text-slate-500 uppercase">Est. Time</div>
            <div className="text-slate-300 flex items-center gap-1 mt-1">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {opp.estimatedTimeSeconds < 60
                  ? `${opp.estimatedTimeSeconds} sec`
                  : `${(opp.estimatedTimeSeconds / 60).toFixed(1)} min`}
              </span>
            </div>
          </div>

          <div>
            <div className="text-[10px] text-slate-500 uppercase">Payout Method</div>
            <div className="text-slate-200 font-semibold mt-1">
              {opp.payoutMethod}
            </div>
          </div>
        </div>

        {/* Source link */}
        <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800/80">
          <div className="text-slate-400 flex items-center gap-1.5">
            <span>Discovered on:</span>
            <span className="font-mono text-slate-200 font-bold">{opp.sourceDomain}</span>
            <span className="text-slate-500">({opp.sourceType})</span>
          </div>

          <a
            href={opp.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-blue-400 hover:text-blue-300 font-mono inline-flex items-center gap-1 hover:underline"
          >
            <span>Open Official Portal</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Human Action Warning Box if needed */}
      {requiresHuman && (
        <div className="p-5 rounded-xl bg-amber-950/40 border border-amber-500/50 space-y-3">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Action Paused: Human-in-the-Loop Required</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {opp.humanActionRequiredReason || 'This opportunity requires explicit owner identity verification or sworn legal declaration.'}
          </p>
          <div className="p-3 rounded-lg bg-slate-950 border border-amber-800/40 text-xs font-mono text-amber-300">
            Instructions: {opp.humanActionInstructions || 'Please open the verification modal, review the official portal, and digitally sign the declaration.'}
          </div>
          <div className="pt-2 flex items-center gap-3">
            <button
              onClick={() => setShowHumanModal(true)}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-950 transition"
            >
              <UserCheck className="w-4 h-4" />
              <span>Complete Verification Now</span>
            </button>
            <a
              href={opp.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <span>Visit {opp.sourceDomain} Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Verification & Evidence Dossier */}
      {evidence && (
        <div className="p-6 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2 font-mono uppercase tracking-wider">
            <FileCheck className="w-4 h-4 text-emerald-400" />
            <span>Cryptographic Evidence & Terms Snapshot</span>
          </h2>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 leading-relaxed font-mono">
              {evidence.termsSnapshotText}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 pt-2">
              <div>SHA-256 Digest: <span className="text-slate-400">{evidence.sha256Hash}</span></div>
              <div>Captured: <span className="text-slate-400">{new Date(evidence.capturedAt).toLocaleString()}</span></div>
            </div>
          </div>
        </div>
      )}

      {/* Human Action Modal */}
      <HumanActionModal
        opportunity={opp}
        isOpen={showHumanModal}
        onClose={() => setShowHumanModal(false)}
        onSuccess={() => {
          setShowHumanModal(false);
          fetchDossier();
        }}
      />
    </div>
  );
}
