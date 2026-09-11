'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { StatusBadge, PriorityBadge } from '@/components/StatusBadge';
import { HumanActionModal } from '@/components/HumanActionModal';
import { Opportunity, OpportunityEvidence } from '@/types';
import {
  ArrowLeft,
  ExternalLink,
  ShieldCheck,
  Zap,
  UserCheck,
  Clock,
  DollarSign,
  AlertTriangle,
  FileText,
  Key,
  Database,
  History,
} from 'lucide-react';
import Link from 'next/link';

export default function OpportunityDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [opp, setOpp] = useState<Opportunity | null>(null);
  const [evidence, setEvidence] = useState<OpportunityEvidence | null>(null);
  const [claims, setClaims] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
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
      setClaims(data.claims || []);
      setAuditLogs(data.auditLogs || []);
    } catch (err) {
      console.error('Error fetching dossier:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchDossier();
  }, [id]);

  const handleClaim = async () => {
    if (!opp) return;
    setIsClaiming(true);
    try {
      const res = await fetch(`/api/opportunities/${opp.id}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok) {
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
          {opp.status === 'READY' && (
            <button
              onClick={handleClaim}
              disabled={isClaiming}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950 transition disabled:opacity-50"
            >
              <Zap className="w-4 h-4" />
              <span>{isClaiming ? 'Executing Claim...' : 'Execute Claim Now'}</span>
            </button>
          )}

          {opp.status === 'HUMAN_REQUIRED' && (
            <button
              onClick={() => setShowHumanModal(true)}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-amber-950 transition"
            >
              <UserCheck className="w-4 h-4" />
              <span>Resolve Human Action</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Dossier Header */}
      <div className="p-6 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <PriorityBadge tier={opp.priorityTier} />
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {(opp.category || 'OPPORTUNITY').replace(/_/g, ' ')}
            </span>
          </div>

          <StatusBadge status={opp.status} />
        </div>

        <h1 className="text-xl font-bold text-slate-100 leading-snug">{opp.title}</h1>

        <p className="text-xs text-slate-300 leading-relaxed">{opp.description}</p>

        {/* Source link */}
        <div className="flex items-center gap-2 text-xs font-mono text-slate-400 pt-2 border-t border-slate-800/80">
          <span>Source:</span>
          <a
            href={opp.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-400 hover:underline flex items-center gap-1 truncate max-w-lg"
          >
            <span>{opp.sourceUrl}</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
        </div>
      </div>

      {/* Financial & Scoring Breakdown Matrix */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono">
        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="text-[10px] text-slate-500 uppercase">Gross Reward</div>
          <div className="text-lg font-bold text-emerald-400">${(Number(opp.rewardAmount) || 0).toFixed(2)}</div>
          <div className="text-[10px] text-slate-400">{opp.payoutMethod}</div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="text-[10px] text-slate-500 uppercase">Execution Time</div>
          <div className="text-lg font-bold text-slate-200">{opp.estimatedTimeSeconds}s</div>
          <div className="text-[10px] text-slate-400">~{((Number(opp.estimatedTimeSeconds) || 0) / 60).toFixed(1)} mins</div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="text-[10px] text-slate-500 uppercase">Money / Minute</div>
          <div className="text-lg font-bold text-cyan-400">${(Number(opp.moneyPerMinute) || 0).toFixed(2)}/min</div>
          <div className="text-[10px] text-slate-400">Expected net rate</div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="text-[10px] text-slate-500 uppercase">Priority Score</div>
          <div className="text-lg font-bold text-emerald-400">{opp.priorityScore}/100</div>
          <div className="text-[10px] text-slate-400">Tier: {opp.priorityTier}</div>
        </div>
      </div>

      {/* Deep Verification & Cryptographic Evidence Snapshot */}
      {evidence && (
        <div className="p-5 rounded-xl bg-[#0f172a]/70 border border-slate-800 space-y-3">
          <h3 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            <span>Verified Terms Snapshot & Proof Evidence</span>
          </h3>

          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">
            {evidence.termsSnapshotText}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-900/40 border border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400">Eligibility Citations:</div>
              <ul className="space-y-1 text-slate-300 list-disc list-inside text-[11px]">
                {evidence.eligibilityCitations.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="p-3 rounded-lg bg-slate-900/40 border border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400">Automation Authorization:</div>
              <ul className="space-y-1 text-slate-300 list-disc list-inside text-[11px]">
                {evidence.automationPermissionCitations.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="text-[10px] font-mono text-slate-500 pt-2 flex items-center gap-2">
            <Key className="w-3 h-3 text-slate-600" />
            <span>SHA-256 Provenance Hash: {evidence.sha256Hash}</span>
          </div>
        </div>
      )}

      {/* Claims Execution History */}
      <div className="p-5 rounded-xl bg-[#0f172a]/70 border border-slate-800 space-y-3">
        <h3 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-300 flex items-center gap-2">
          <History className="w-4 h-4 text-emerald-400" />
          <span>Execution & Claim History</span>
        </h3>

        {claims.length === 0 ? (
          <div className="text-xs text-slate-500 py-3 text-center">
            No claim attempts recorded for this opportunity yet.
          </div>
        ) : (
          <div className="space-y-2">
            {claims.map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between text-xs font-mono"
              >
                <div>
                  <div className="text-slate-200 font-bold">
                    Mode: {c.execution_mode} • Status: {c.execution_status}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Receipt: {c.receipt_reference || 'N/A'} • Idempotency: {c.idempotency_key.slice(0, 16)}...
                  </div>
                </div>
                <div className="text-slate-400 text-[11px]">
                  {new Date(c.executed_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Human Action Modal */}
      {showHumanModal && opp && (
        <HumanActionModal
          opportunity={opp}
          isOpen={showHumanModal}
          onClose={() => setShowHumanModal(false)}
          onSuccess={() => {
            setShowHumanModal(false);
            fetchDossier();
          }}
        />
      )}
    </div>
  );
}
