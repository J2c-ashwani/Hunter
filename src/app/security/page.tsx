'use client';

import React, { useState, useEffect } from 'react';
import { Shield, ShieldAlert, Lock, AlertOctagon, RefreshCw, KeyRound, Terminal } from 'lucide-react';

export default function SecurityPage() {
  const [events, setEvents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchSecurity = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/security');
      const data = await res.json();
      setEvents(data.events || []);
    } catch (err) {
      console.error('Error fetching security events:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSecurity();
  }, []);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-400" />
            <span>Zero-Trust Security & Threat Defense Center</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Active perimeter defenses: Prompt-injection fortress, DOM sanitization, scam traps, and credential isolation.
          </p>
        </div>

        <button
          onClick={fetchSecurity}
          disabled={isLoading}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-emerald-400' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Security Architecture Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-5 rounded-xl bg-[#0f172a] border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 font-bold">
            <Lock className="w-4 h-4" />
            <span>Zero Outbound Spending</span>
          </div>
          <p className="text-slate-400 leading-relaxed font-mono text-[11px]">
            Hardcoded policy: The autonomous agent possesses 0 authorized spending tokens. Cannot buy, subscribe, deposit, or wire funds.
          </p>
        </div>

        <div className="p-5 rounded-xl bg-[#0f172a] border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-cyan-400 font-bold">
            <Terminal className="w-4 h-4" />
            <span>Prompt Injection Shield</span>
          </div>
          <p className="text-slate-400 leading-relaxed font-mono text-[11px]">
            External web content is parsed in isolated DOM sandboxes. Instructions like "transfer funds" are treated as untrusted payload text.
          </p>
        </div>

        <div className="p-5 rounded-xl bg-[#0f172a] border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            <KeyRound className="w-4 h-4" />
            <span>Destination Immutability</span>
          </div>
          <p className="text-slate-400 leading-relaxed font-mono text-[11px]">
            Owner payout rails are strictly read-only and immutable. No script or opportunity payload can alter payment routing.
          </p>
        </div>
      </div>

      {/* Security Threat Interceptions Log */}
      <div className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden shadow-lg space-y-2">
        <div className="p-4 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between">
          <span className="text-xs font-bold font-mono text-slate-200 uppercase tracking-wider">
            Intercepted Security Events ({events.length})
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
            Perimeter Secure
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="p-3.5">Timestamp</th>
                <th className="p-3.5">Severity</th>
                <th className="p-3.5">Event Type</th>
                <th className="p-3.5">Domain</th>
                <th className="p-3.5">Threat Mitigation Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    No threat events detected. Perimeter nominal.
                  </td>
                </tr>
              ) : (
                events.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-900/40 transition">
                    <td className="p-3.5 text-slate-500 text-[10px] whitespace-nowrap">
                      {new Date(e.timestamp).toLocaleString()}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          e.severity === 'CRITICAL' || e.severity === 'HIGH'
                            ? 'bg-rose-950 text-rose-300 border border-rose-800'
                            : 'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}
                      >
                        {e.severity}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-200 font-bold">{e.eventType}</td>
                    <td className="p-3.5 text-slate-400 text-[11px]">{e.sourceDomain || 'internal'}</td>
                    <td className="p-3.5 text-slate-300 font-sans text-[11px] max-w-md">
                      {e.details}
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
