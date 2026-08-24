'use client';

import React, { useState, useEffect } from 'react';
import { Header } from '@/components/Header';
import { MetricCard } from '@/components/MetricCard';
import { OpportunityCard } from '@/components/OpportunityCard';
import { LiveHuntingTicker } from '@/components/LiveHuntingTicker';
import { HumanActionModal } from '@/components/HumanActionModal';
import { Opportunity } from '@/types';
import {
  DollarSign,
  Clock,
  CheckCircle,
  ShieldAlert,
  Zap,
  UserCheck,
  TrendingUp,
  ArrowRight,
  Flame,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';

export default function DashboardPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [ledgerSummary, setLedgerSummary] = useState<any>(null);
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);
  const [selectedHumanOpp, setSelectedHumanOpp] = useState<Opportunity | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<'RESEARCH' | 'READY'>('RESEARCH');

  const fetchData = async () => {
    try {
      const [oppsRes, ledgerRes, settingsRes, analyticsRes] = await Promise.all([
        fetch('/api/opportunities'),
        fetch('/api/ledger'),
        fetch('/api/settings'),
        fetch('/api/analytics'),
      ]);

      const oppsData = await oppsRes.json();
      const ledgerData = await ledgerRes.json();
      const settingsData = await settingsRes.json();
      const analyticsResData = await analyticsRes.json();

      setOpportunities(oppsData.opportunities || []);
      setLedgerSummary(ledgerData.summary || null);
      setSettings(settingsData.settings || null);
      setAnalyticsData(analyticsResData || null);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000); // 10s polling refresh
    return () => clearInterval(interval);
  }, [refreshKey]);

  const handleClaim = async (oppId: string) => {
    setIsClaiming(true);
    try {
      const targetOpp = opportunities.find((o) => o.id === oppId);
      
      // If already flagged as human required, open modal immediately
      if (targetOpp && (targetOpp.status === 'HUMAN_REQUIRED' || targetOpp.automationStatus === 'AUTOMATION_PROHIBITED')) {
        setSelectedHumanOpp(targetOpp);
        setIsClaiming(false);
        return;
      }

      const res = await fetch(`/api/opportunities/${oppId}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();

      if (data.requiresHumanAction || data.error?.includes('HUMAN ACTION REQUIRED')) {
        if (targetOpp) {
          setSelectedHumanOpp(targetOpp);
        }
        setRefreshKey((k) => k + 1);
      } else if (res.ok && data.success) {
        setRefreshKey((k) => k + 1);
      } else {
        alert(data.error || 'Execution failed.');
      }
    } catch (err) {
      console.error('Claim error:', err);
    } finally {
      setIsClaiming(false);
    }
  };

  const readyP0Opps = opportunities.filter(
    (o) => (o.status === 'READY' || o.status === 'ELIGIBLE' || o.status === 'HUMAN_REQUIRED') && 
           (o.priorityTier === 'P0' || o.priorityTier === 'P1')
  );
  const humanRequiredOpps = opportunities.filter(
    (o) => o.status === 'HUMAN_REQUIRED' || o.automationStatus === 'AUTOMATION_PROHIBITED'
  );
  const confirmedPayouts = opportunities.filter((o) => o.status === 'CONFIRMED_RECEIVED');
  const scamsIntercepted = opportunities.filter((o) => o.status === 'SCAM_SUSPECTED');

  const capturedToday = ledgerSummary?.confirmedReceivedUsd ?? 0.0;
  const pendingClearance = (ledgerSummary?.submittedValueUsd ?? 0.0) + (ledgerSummary?.pendingValueUsd ?? 0.0);
  const benchmark = settings?.dailyBenchmarkUsd ?? 100.0;
  const paypalCleared = ledgerSummary?.paypalClearedUsd ?? 0.0;
  const bankCleared = ledgerSummary?.bankClearedUsd ?? 0.0;

  const autoCapturedCount = opportunities.filter(
    (o) => o.status === 'CONFIRMED_RECEIVED' && o.automationStatus === 'AUTOMATION_ALLOWED'
  ).length;

  const autoRate =
    analyticsData?.funnelStats?.empiricalAutonomousRate !== undefined
      ? analyticsData.funnelStats.empiricalAutonomousRate
      : opportunities.length > 0
      ? Number(((autoCapturedCount / opportunities.length) * 100).toFixed(1))
      : 0.0;

  const researchCandidatesCount = opportunities.filter(
    (o) => o.status === 'RESEARCH_DISCOVERED' || o.automationStatus === 'RESEARCH_ONLY'
  ).length || opportunities.length;
  const qualifiedRevenueSourcesCount = 0; // Strictly 0 until a source passes 10-gate qualification
  const liveClaimsCount = opportunities.filter(
    (o) => o.status === 'SUBMITTED' || o.status === 'CONFIRMED_RECEIVED'
  ).length;
  const confirmedCash = ledgerSummary?.confirmedReceivedUsd ?? 0.0;

  return (
    <div className="flex flex-col min-h-full">
      <Header
        capturedToday={confirmedCash}
        dailyBenchmark={benchmark}
        isHunting={settings?.continuousHuntingEnabled}
        executionEmergencyStop={settings?.executionEmergencyStop}
        onRefresh={() => setRefreshKey((k) => k + 1)}
      />

      <div style={{ background: '#0f172a', color: '#38bdf8', padding: '12px 20px', textAlign: 'center', fontWeight: 'bold', fontSize: '13px', letterSpacing: '0.5px', borderBottom: '1px solid #1e293b' }}>
        🔬 14-DAY RESEARCH OBSERVATION WINDOW ACTIVE — Continuous hunting & scoring enabled. Live execution & payouts strictly disabled.
      </div>

      <div className="p-6 space-y-6 max-w-7xl mx-auto w-full">
        {/* Research Mode Mission Status */}
        <div className="p-4 rounded-xl bg-slate-900/60 border border-cyan-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-cyan-500/20 text-cyan-400 border border-cyan-500/40">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                  System Mode: 24/7 Autonomous Research Engine
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-700/60">
                  Observation Active
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Observing, verifying, scoring, and storing candidate opportunities without executing claims or creating synthetic cash.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-right">
            <div className="px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] font-mono text-slate-400">Execution Safety Gate</div>
              <div className="text-sm font-bold font-mono text-rose-400">LOCKED (0 Claims)</div>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] font-mono text-slate-400">Active Adapters</div>
              <div className="text-sm font-bold font-mono text-emerald-400">7 / 7 Polling</div>
            </div>
          </div>
        </div>

        {/* Human Action Exception Queue Alert Banner */}
        {humanRequiredOpps.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/50 flex items-center justify-between gap-4 shadow-lg animate-pulse-subtle">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <span>Exception Queue: {humanRequiredOpps.length} Opportunities Require Legal / KYC Action</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-900/60 text-amber-200 border border-amber-600/60">
                    HITL Gate
                  </span>
                </h4>
                <p className="text-xs text-slate-300">
                  Court restitution / sworn identity claims paused to prevent ToS violations. Review and 1-click authorize.
                </p>
              </div>
            </div>

            <Link
              href="/human-required"
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0 flex items-center gap-1.5 shadow-md shadow-amber-950 transition"
            >
              <span>Review & Authorize ({humanRequiredOpps.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Core Metric Cards: Research Candidates, Qualified Revenue Sources, Live Claims, Confirmed Cash */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Research Candidates"
            value={researchCandidatesCount}
            subtitle="Raw candidates observed across 7 feeds"
            icon={Flame}
            variant="cyan"
            footerNote="Status: RESEARCH_DISCOVERED ($0.00)"
          />

          <MetricCard
            title="Qualified Revenue Sources"
            value={qualifiedRevenueSourcesCount}
            subtitle="0 of 7 passed 10-gate qualification audit"
            icon={ShieldAlert}
            variant="purple"
            footerNote="Requires active paid program verification"
          />

          <MetricCard
            title="Live Claims"
            value={liveClaimsCount}
            subtitle="Execution emergency stop active"
            icon={Zap}
            variant="amber"
            footerNote="0 claims submitted to external portals"
          />

          <MetricCard
            title="Confirmed Cash"
            value={`$${confirmedCash.toFixed(2)}`}
            subtitle="Authentic payment rail receipts"
            icon={DollarSign}
            variant="emerald"
            footerNote={`PayPal: $${paypalCleared.toFixed(2)} • Bank: $${bankCleared.toFixed(2)}`}
          />
        </div>

        {/* 2-Column Main Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Opportunity Pipeline with Tab Switcher */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-cyan-400" />
                  <span>Opportunity Stream</span>
                </h2>
                <div className="flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs font-mono">
                  <button
                    onClick={() => setActiveTab('RESEARCH')}
                    className={`px-3 py-1 rounded-md font-medium transition ${
                      activeTab === 'RESEARCH'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Research Feed ({researchCandidatesCount})
                  </button>
                  <button
                    onClick={() => setActiveTab('READY')}
                    className={`px-3 py-1 rounded-md font-medium transition ${
                      activeTab === 'READY'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Ready to Claim ({readyP0Opps.length})
                  </button>
                </div>
              </div>

              <Link
                href="/opportunities"
                className="text-xs text-cyan-400 hover:text-cyan-300 font-mono flex items-center gap-1"
              >
                <span>Directory ({opportunities.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {activeTab === 'RESEARCH' ? (
              opportunities.length === 0 ? (
                <div className="p-8 rounded-xl bg-slate-900/40 border border-slate-800 text-center space-y-2">
                  <div className="text-slate-400 text-sm">No research candidates discovered yet.</div>
                  <div className="text-xs text-slate-500 font-mono">
                    24/7 background worker is actively scanning all 8 adapters...
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {opportunities.slice(0, 8).map((opp) => (
                    <OpportunityCard
                      key={opp.id}
                      opportunity={opp}
                      onClaim={handleClaim}
                      onVerify={(targetOpp) => setSelectedHumanOpp(targetOpp)}
                      isClaiming={isClaiming}
                    />
                  ))}
                </div>
              )
            ) : (
              readyP0Opps.length === 0 ? (
                <div className="p-8 rounded-xl bg-slate-900/40 border border-slate-800 text-center space-y-2">
                  <div className="text-amber-400 text-sm font-semibold">Zero Autonomous Claims Permitted</div>
                  <div className="text-xs text-slate-400">
                    Execution emergency stop and live execution locks are active. No opportunities are permitted into automated claim execution during research mode.
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {readyP0Opps.map((opp) => (
                    <OpportunityCard
                      key={opp.id}
                      opportunity={opp}
                      onClaim={handleClaim}
                      onVerify={(targetOpp) => setSelectedHumanOpp(targetOpp)}
                      isClaiming={isClaiming}
                    />
                  ))}
                </div>
              )
            )}
          </div>

          {/* Right 1 Col: Live Telemetry Feed & Payout Records */}
          <div className="space-y-6">
            <LiveHuntingTicker />

            {/* Confirmed Payouts Snippet */}
            <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  <span>Recent Confirmed Payouts</span>
                </h3>
                <Link
                  href="/payouts"
                  className="text-[11px] text-emerald-400 hover:text-emerald-300 font-mono flex items-center gap-1"
                >
                  <span>Ledger →</span>
                </Link>
              </div>

              {confirmedPayouts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 font-mono">
                  No confirmed payouts recorded yet today.
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {confirmedPayouts.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/80 flex items-center justify-between text-xs font-mono"
                    >
                      <div className="truncate max-w-[160px]">
                        <div className="text-slate-200 font-bold truncate">{p.title}</div>
                        <div className="text-[10px] text-slate-500">
                          {p.payoutMethod} • Verified
                        </div>
                      </div>
                      <div className="font-bold text-emerald-400 text-sm">
                        +${p.rewardAmount.toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Human Action Modal */}
      {selectedHumanOpp && (
        <HumanActionModal
          opportunity={selectedHumanOpp}
          isOpen={Boolean(selectedHumanOpp)}
          onClose={() => setSelectedHumanOpp(null)}
          onSuccess={() => {
            setSelectedHumanOpp(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
