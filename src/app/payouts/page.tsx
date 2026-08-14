'use client';

import React, { useState, useEffect } from 'react';
import { MetricCard } from '@/components/MetricCard';
import { LedgerSummary, LedgerEntry } from '@/types';
import {
  WalletCards,
  DollarSign,
  Clock,
  CheckCircle,
  Download,
  RefreshCw,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';

export default function PayoutLedgerPage() {
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchLedger = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/ledger');
      const data = await res.json();
      setSummary(data.summary);
      setEntries(data.entries || []);
    } catch (err) {
      console.error('Error fetching ledger:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();
  }, []);

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const headers = ['ID', 'Timestamp', 'Bucket', 'Gross', 'Fees', 'Net USD', 'Payout Rail', 'Reference', 'Notes'];
    const rows = entries.map((e) => [
      e.id,
      e.timestamp,
      e.bucket,
      e.grossAmount,
      e.fees,
      e.netUsdEquivalent,
      e.payoutMethod,
      e.transactionReference || '',
      `"${e.notes || ''}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `financial_ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <WalletCards className="w-5 h-5 text-emerald-400" />
            <span>Double-Entry Financial Ledger & Payouts</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Immutable financial records distinguishing pending reward claims from verified cleared funds.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchLedger}
            disabled={isLoading}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-emerald-400' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportCsv}
            disabled={entries.length === 0}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Confirmed Received"
          value={`$${(summary?.confirmedReceivedUsd || 0).toFixed(2)}`}
          subtitle="Real cleared money in account"
          icon={CheckCircle}
          variant="emerald"
        />

        <MetricCard
          title="Pending Clearance"
          value={`$${(summary?.pendingValueUsd || 0).toFixed(2)}`}
          subtitle="Submitted claims awaiting settlement"
          icon={Clock}
          variant="blue"
        />

        <MetricCard
          title="Total Discovered Value"
          value={`$${(summary?.discoveredValueUsd || 0).toFixed(2)}`}
          subtitle="Total verified zero-cash pool"
          icon={DollarSign}
          variant="default"
        />

        <MetricCard
          title="Transaction Fees Paid"
          value={`$${(summary?.totalFeesUsd || 0).toFixed(2)}`}
          subtitle="Rail processing deductions"
          icon={CreditCard}
          variant="rose"
        />
      </div>

      {/* Double-Entry Ledger Table */}
      <div className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden shadow-lg space-y-2">
        <div className="p-4 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between">
          <span className="text-xs font-bold font-mono text-slate-200 uppercase tracking-wider">
            Ledger Transaction Entries ({entries.length})
          </span>
          <span className="text-[11px] text-slate-500 font-mono">
            Zero Cash Guarantee Enforced
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="p-3.5">Timestamp</th>
                <th className="p-3.5">Bucket</th>
                <th className="p-3.5">Gross</th>
                <th className="p-3.5">Fees</th>
                <th className="p-3.5">Net USD</th>
                <th className="p-3.5">Payout Rail</th>
                <th className="p-3.5">Reference ID</th>
                <th className="p-3.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    No ledger entries recorded yet.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-900/40 transition">
                    <td className="p-3.5 text-slate-500 text-[10px]">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          entry.bucket === 'RECEIVED_CONFIRMED'
                            ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                            : entry.bucket === 'PENDING_VALUE'
                            ? 'bg-blue-950/80 text-blue-300 border border-blue-800'
                            : 'bg-slate-900 text-slate-400 border border-slate-800'
                        }`}
                      >
                        {entry.bucket}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-300">${entry.grossAmount.toFixed(2)}</td>
                    <td className="p-3.5 text-rose-400">${entry.fees.toFixed(2)}</td>
                    <td className="p-3.5 font-bold text-emerald-400">
                      ${entry.netUsdEquivalent.toFixed(2)}
                    </td>
                    <td className="p-3.5 text-slate-300">{entry.payoutMethod}</td>
                    <td className="p-3.5 text-slate-400 text-[10px]">
                      {entry.transactionReference || '—'}
                    </td>
                    <td className="p-3.5 text-slate-400 text-[11px] font-sans max-w-xs truncate">
                      {entry.notes || '—'}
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
