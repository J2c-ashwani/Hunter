'use client';

import React, { useState, useEffect } from 'react';
import { Radio, RefreshCw, CheckCircle, AlertTriangle, ShieldCheck, Activity } from 'lucide-react';

export default function SourcesPage() {
  const [adapters, setAdapters] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);

  const fetchAdapters = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/sources');
      const data = await res.json();
      setAdapters(data.adapters || []);
    } catch (err) {
      console.error('Error fetching adapters:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAdapters();
  }, []);

  const handleScanAll = async () => {
    setIsScanning(true);
    try {
      await fetch('/api/sources', { method: 'POST' });
      fetchAdapters();
    } catch (err) {
      console.error('Error triggering scan:', err);
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Radio className="w-5 h-5 text-emerald-400" />
            <span>Configured Opportunity Source Adapters</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            24/7 continuous polling adapters with token-bucket rate limiters and automatic circuit breakers.
          </p>
        </div>

        <button
          onClick={handleScanAll}
          disabled={isScanning}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-950 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          <span>{isScanning ? 'Scanning Adapters...' : 'Trigger Full Cycle Scan'}</span>
        </button>
      </div>

      {/* Adapters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {adapters.map((ad) => {
          const isActive = ad.status === 'ACTIVE';

          return (
            <div
              key={ad.id}
              className="p-5 rounded-xl bg-[#0f172a] border border-slate-800 space-y-4 shadow-md flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                    {ad.category}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                      isActive
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                        : 'bg-rose-950 text-rose-300 border-rose-800'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                    {ad.status}
                  </span>
                </div>

                <h3 className="font-bold text-slate-100 text-sm">{ad.name}</h3>
                <div className="text-xs font-mono text-slate-400 flex items-center gap-2">
                  <span>Domain:</span>
                  <span className="text-slate-200">{ad.source_domain}</span>
                </div>
              </div>

              {/* Metrics */}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono">
                <div>
                  <div className="text-[10px] text-slate-500">Rate Limit</div>
                  <div className="text-slate-300">{ad.rate_limit_per_minute} req/m</div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">Total Found</div>
                  <div className="font-bold text-cyan-400">{ad.total_opportunities_found} opps</div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">Total Yield</div>
                  <div className="font-bold text-emerald-400">${(Number(ad.total_yield_usd) || 0).toFixed(2)}</div>
                </div>
              </div>

              {/* Scan Telemetry */}
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-slate-950/60 border border-slate-800/60 text-xs font-mono">
                <div>
                  <div className="text-[10px] text-slate-500">Last Scan Status</div>
                  <div className={`font-bold ${
                    ad.last_scan_status === 'SUCCESS' ? 'text-emerald-400' :
                    ad.last_scan_status === 'ERROR' ? 'text-rose-400' :
                    ad.last_scan_status === 'CIRCUIT_OPEN' ? 'text-amber-400' :
                    'text-slate-500'
                  }`}>
                    {ad.last_scan_status || 'NEVER_RUN'}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">Candidates Found</div>
                  <div className="font-bold text-cyan-300">{ad.last_scan_candidates_found ?? '—'}</div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">Scan Duration</div>
                  <div className="text-slate-300">{ad.last_scan_duration_ms ? `${ad.last_scan_duration_ms}ms` : '—'}</div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">Last Scanned</div>
                  <div className="text-slate-300">{ad.last_scanned_at ? new Date(ad.last_scanned_at).toLocaleString() : 'Never'}</div>
                </div>
              </div>

              {/* Error display if last scan failed */}
              {ad.last_scan_status === 'ERROR' && ad.last_scan_error && (
                <div className="p-2 rounded-lg bg-rose-950/40 border border-rose-800/60 text-[10px] font-mono text-rose-300 truncate">
                  Error: {ad.last_scan_error}
                </div>
              )}

              <div className="pt-1 text-[10px] font-mono text-slate-500 flex items-center justify-between">
                <span>Consecutive Failures: {ad.consecutive_failures}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
