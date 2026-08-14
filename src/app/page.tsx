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
      const res = await fetch(`/api/opportunities/${oppId}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok) {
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
    (o) => (o.status === 'READY' || o.status === 'ELIGIBLE') && (o.priorityTier === 'P0' || o.priorityTier === 'P1')
  );
  const humanRequiredOpps = opportunities.filter((o) => o.status === 'HUMAN_REQUIRED');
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
        emergencyStop={settings?.emergencyStop}
        onRefresh={() => setRefreshKey((k) => k + 1)}
      />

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
                  Mission Mode: Autonomous-First Cash Capture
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
              <div className="text-[10px] font-mono text-slate-400">Autonomous Capture Rate</div>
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
                    Hard Boundary
                  </span>
                </h4>
                <p className="text-xs text-slate-300">
                  Legitimate reward detected but requires deliberate owner sworn statement or physical biometric verification.
                </p>
              </div>
            </div>

            <Link
              href="/human-required"
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 flex items-center gap-1.5 transition"
            >
              <span>Review Exception Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Top 4 Performance Matrix Cards (Pure Real-Time Calculated Values) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Captured Today (Cleared)"
            value={`$${capturedToday.toFixed(2)}`}
            subtitle={`PayPal: $${paypalCleared.toFixed(2)} | Bank: $${bankCleared.toFixed(2)}`}
            delta={
              benchmark > 0
                ? `${((capturedToday / benchmark) * 100).toFixed(0)}% of $${benchmark.toFixed(0)} target`
                : '$0 target'
            }
            isPositive={capturedToday > 0}
            icon={DollarSign}
            variant="emerald"
          />

          <MetricCard
            title="Pending Clearance"
            value={`$${pendingClearance.toFixed(2)}`}
            subtitle="Auto-reconciling in background"
            icon={Clock}
            variant="blue"
          />

          <MetricCard
            title="Auto-Captured (Zero-Touch)"
            value={autoCapturedCount}
            subtitle="Completed with 0 clicks"
            icon={Zap}
            variant="amber"
          />

          <MetricCard
            title="Scams Blocked"
            value={scamsIntercepted.length}
            subtitle="Advance-fee traps intercepted"
            icon={ShieldAlert}
            variant="rose"
          />
        </div>

        {/* Main Grid: Left = Ready Opportunities, Right = Live Telemetry & Verified Payouts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: High Priority Opportunities Queue */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-emerald-400" />
                  <span>High-Priority Opportunity Queue (P0 / P1)</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Pre-verified, zero-cash opportunities ranked by highest Money-per-Minute ($/min).
                </p>
              </div>

              <Link
                href="/opportunities"
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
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
            <div className="p-4 rounded-xl bg-[#0f172a]/70 border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  <span>Recent Confirmed Payouts</span>
                </h4>
                <Link
                  href="/payouts"
                  className="text-[11px] text-emerald-400 hover:underline font-mono"
                >
                  Ledger →
                </Link>
              </div>

              {confirmedPayouts.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center font-mono">
                  No confirmed payouts recorded yet today.
                </div>
              ) : (
                <div className="space-y-2">
                  {confirmedPayouts.slice(0, 3).map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/60 flex items-center justify-between text-xs font-mono"
                    >
                      <div>
                        <div className="text-slate-200 font-medium truncate max-w-[180px]">
                          {p.title}
                        </div>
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
