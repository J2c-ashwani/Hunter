'use client';

import React, { useState, useEffect } from 'react';
import { OpportunityCard } from '@/components/OpportunityCard';
import { Opportunity, OpportunityCategory, OpportunityStatus, PriorityTier } from '@/types';
import { Search, Filter, ArrowUpDown, RefreshCw, Compass } from 'lucide-react';

const CATEGORIES: { label: string; value: string }[] = [
  { label: 'All Categories', value: '' },
  { label: 'Settlements & Unclaimed', value: 'SETTLEMENT_UNCLAIMED' },
  { label: 'Security & Bounties', value: 'BOUNTY_SECURITY' },
  { label: 'Promos & Rebates', value: 'REBATE_PROMOTION' },
  { label: 'Micro-Tasks', value: 'MICRO_TASK' },
  { label: 'Competitions & Prizes', value: 'COMPETITION_PRIZE' },
];

const STATUSES: { label: string; value: string }[] = [
  { label: 'All Statuses', value: '' },
  { label: 'Research Discovered', value: 'RESEARCH_DISCOVERED' },
  { label: 'Ready to Claim', value: 'READY' },
  { label: 'Human Required', value: 'HUMAN_REQUIRED' },
  { label: 'Payout Confirmed', value: 'PAYOUT_CONFIRMED' },
  { label: 'Scam Blocked', value: 'SCAM_SUSPECTED' },
  { label: 'Ineligible', value: 'INELIGIBLE' },
];

export default function OpportunitiesPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [sortBy, setSortBy] = useState('priority_score');
  const [isLoading, setIsLoading] = useState(true);

  const fetchOpps = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (selectedCategory) params.set('category', selectedCategory);
      if (selectedStatus) params.set('status', selectedStatus);
      if (sortBy) params.set('sortBy', sortBy);

      const res = await fetch(`/api/opportunities?${params.toString()}`);
      const data = await res.json();
      setOpportunities(data.opportunities || []);
    } catch (err) {
      console.error('Error loading opportunities:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOpps();
  }, [search, selectedCategory, selectedStatus, sortBy]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-400" />
            <span>Discovered Opportunities Directory</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Full repository of internet opportunities ingested, verified, and scored by economic yield.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchOpps}
            disabled={isLoading}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-emerald-400' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-xl bg-[#0f172a]/80 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles, terms, domains..."
            className="w-full bg-slate-950/80 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 font-mono text-xs"
          />
        </div>

        {/* Category Filter */}
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
        >
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        {/* Status Filter */}
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
        >
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        {/* Sort By */}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 font-mono"
        >
          <option value="priority_score">Sort: Highest Score (0-100)</option>
          <option value="money_per_minute">Sort: Highest $/Minute Rate</option>
          <option value="reward_amount">Sort: Largest Gross Reward ($)</option>
          <option value="created_at">Sort: Most Recently Discovered</option>
        </select>
      </div>

      {/* Opportunities Grid */}
      {opportunities.length === 0 ? (
        <div className="p-12 rounded-xl bg-slate-900/30 border border-slate-800 text-center space-y-2">
          <div className="text-slate-400 text-sm">No opportunities match the selected criteria.</div>
          <div className="text-xs text-slate-500 font-mono">
            Adjust search filters or trigger a live scan to ingest new candidates.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {opportunities.map((opp) => (
            <OpportunityCard key={opp.id} opportunity={opp} />
          ))}
        </div>
      )}
    </div>
  );
}
