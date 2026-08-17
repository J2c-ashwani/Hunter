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

  return (
    <div className="flex flex-col min-h-full">
      <Header
        capturedToday={capturedToday}
        dailyBenchmark={benchmark}
        isHunting={settings?.continuousHuntingEnabled}
        executionEmergencyStop={settings?.executionEmergencyStop}
        onRefresh={() => setRefreshKey((k) => k + 1)}
      />

      <div style={{ background: '#1a1a2e', color: '#e94560', padding: '12px 20px', textAlign: 'center', fontWeight: 'bold', fontSize: '14px', letterSpacing: '0.5px', borderBottom: '2px solid #e94560' }}>
        ⚠️ RESEARCH MODE — No live execution. No revenue sources verified. System is observing and scoring opportunities only.
      </div>

      <div className="p-6 space-y-6 max-w-7xl mx-auto w-full">
        {/* Autonomous-First Mission Status & Live Cash Matrix */}
        <div className="p-4 rounded-xl bg-slate-900/60 border border-emerald-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                  Mission Mode: Autonomous-First Research Engine
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/60">
                  Zero-Touch Active
                </span>
              </div>
              <p className="text-xs text-slate-300">
                The agent automatically executes, claims, and reconciles every permitted opportunity without human intervention.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-right">
            <div className="px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] font-mono text-slate-400">Autonomous Research Rate</div>
              <div className="text-sm font-bold font-mono text-emerald-400">{autoRate}%</div>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800">
              <div className="text-[10px] font-mono text-slate-400">Auto-Completed Today</div>
              <div className="text-sm font-bold font-mono text-slate-100">{autoCapturedCount} ops</div>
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

        {/* Core Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Captured Today (Cleared)"
            value={`$${capturedToday.toFixed(2)}`}
            subtitle={`${((capturedToday / benchmark) * 100).toFixed(0)}% of $${benchmark} target`}
            icon={DollarSign}
            variant="emerald"
            progress={(capturedToday / benchmark) * 100}
            footerNote={`PayPal: $${paypalCleared.toFixed(2)} • Bank: $${bankCleared.toFixed(2)}`}
          />

          <MetricCard
            title="Pending Clearance"
            value={`$${pendingClearance.toFixed(2)}`}
            subtitle="Awaiting payment rail settlement"
            icon={Clock}
            variant="amber"
          />

          <MetricCard
            title="Autonomous Velocity"
            value={`${autoCapturedCount} ops`}
            subtitle="Executed in 0 clicks"
            icon={Zap}
            variant="cyan"
          />

          <MetricCard
            title="Scams Blocked"
            value={scamsIntercepted.length}
            subtitle="Advance-fee traps intercepted"
            icon={ShieldAlert}
            variant="purple"
          />
        </div>

        {/* 2-Column Main Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: High Priority Queue */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-emerald-400" />
                  <span>High-Priority Opportunity Queue (P0 / P1)</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Pre-verified, zero-cash opportunities ranked by highest Money-per-Minute ($/min).
                </p>
              </div>

              <Link
                href="/opportunities"
                className="text-xs text-emerald-400 hover:text-emerald-300 font-mono flex items-center gap-1"
              >
                <span>View All ({opportunities.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {readyP0Opps.length === 0 ? (
              <div className="p-8 rounded-xl bg-slate-900/40 border border-slate-800 text-center space-y-2">
                <div className="text-slate-400 text-sm">No P0/P1 opportunities in queue.</div>
                <div className="text-xs text-slate-500 font-mono">
                  Continuous 24/7 discovery worker is actively polling all source adapters...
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
