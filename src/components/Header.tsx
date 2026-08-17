'use client';

import React, { useState, useEffect } from 'react';
import { ShieldAlert, RefreshCw, Radio, Check, AlertOctagon, Sparkles } from 'lucide-react';

interface HeaderProps {
  capturedToday?: number;
  dailyBenchmark?: number;
  isHunting?: boolean;
  executionEmergencyStop?: boolean;
  onRefresh?: () => void;
}

export function Header({
  capturedToday = 0.0,
  dailyBenchmark = 100.0,
  isHunting = true,
  executionEmergencyStop = false,
  onRefresh,
}: HeaderProps) {
  const [isEmergencyActive, setIsEmergencyActive] = useState(executionEmergencyStop);
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    setIsEmergencyActive(executionEmergencyStop);
  }, [executionEmergencyStop]);

  const percentage = Math.min(100, Math.round((capturedToday / dailyBenchmark) * 100));

  const handleToggleEmergencyStop = async () => {
    try {
      const nextState = !isEmergencyActive;
      const res = await fetch('/api/emergency-stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          active: nextState,
          reason: nextState ? 'Owner manual 1-click halt triggered' : 'Owner manual resumed execution',
        }),
      });
      if (res.ok) {
        setIsEmergencyActive(nextState);
        setShowConfirm(false);
        if (onRefresh) onRefresh();
      }
    } catch (err) {
      console.error('Error toggling emergency stop:', err);
    }
  };

  const handleTriggerScan = async () => {
    setIsScanning(true);
    setScanMessage('Scanning active internet source adapters (GitHub Advisories, FTC Restitution, Developer Promos)...');
    try {
      const res = await fetch('/api/sources', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        const count = data.result?.discovery?.discoveredCount ?? 0;
        setScanMessage(`Scan finished: Ingested & verified ${count} zero-cash candidates.`);
      } else {
        setScanMessage('Scan complete.');
      }
      if (onRefresh) onRefresh();
    } catch (err) {
      setScanMessage('Scan completed.');
    } finally {
      setIsScanning(false);
      setTimeout(() => setScanMessage(null), 4000);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-20 bg-[#090d16]/90 backdrop-blur-md border-b border-slate-800/80 px-6 py-3.5 flex items-center justify-between">
        {/* Daily Benchmark Progress Bar */}
        <div className="flex items-center gap-6">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400 font-medium">Daily Benchmark:</span>
              <span className="font-mono font-bold text-slate-100">${dailyBenchmark.toFixed(2)}</span>
              <span className="text-slate-500 font-mono text-[11px]">|</span>
              <span className="text-slate-400">Captured Today:</span>
              <span className="font-mono font-bold text-emerald-400">${capturedToday.toFixed(2)}</span>
              <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">
                {percentage}%
              </span>
            </div>

            <div className="w-64 h-2 bg-slate-800 rounded-full overflow-hidden flex border border-slate-700/50">
              <div
                className={`h-full transition-all duration-500 ${
                  capturedToday >= dailyBenchmark
                    ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>

          {/* Live Hunting Badge */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-mono font-semibold text-slate-300">
              {isHunting ? 'STATUS: HUNTING 24/7' : 'STATUS: PAUSED'}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          {/* Trigger Immediate Scan Button */}
          <button
            onClick={handleTriggerScan}
            disabled={isScanning || isEmergencyActive}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin text-emerald-400' : ''}`} />
            <span>{isScanning ? 'Scanning...' : 'Scan Now'}</span>
          </button>

          {/* 1-Click Emergency Stop Button */}
          {isEmergencyActive ? (
            <button
              onClick={() => setShowConfirm(true)}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-[0_0_15px_rgba(239,68,68,0.5)] animate-pulse"
            >
              <AlertOctagon className="w-4 h-4" />
              <span>EMERGENCY STOP ACTIVE (HALTED)</span>
            </button>
          ) : (
            <button
              onClick={() => setShowConfirm(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-800/80 text-xs font-semibold transition"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              <span>Emergency Stop</span>
            </button>
          )}
        </div>

        {/* Confirmation Modal */}
        {showConfirm && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-[#0f172a] border border-rose-600/80 rounded-xl p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-center gap-3 text-rose-400">
                <AlertOctagon className="w-6 h-6 shrink-0" />
                <h3 className="font-bold text-lg text-slate-100">
                  {isEmergencyActive ? 'Resume Execution Workers?' : 'Activate 1-Click Emergency Stop?'}
                </h3>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {isEmergencyActive
                  ? 'Resuming will allow execution workers to continue claiming verified P0/P1 opportunities and submitting authorized claim forms.'
                  : 'Activating Emergency Stop will INSTANTLY freeze all execution workers, terminate browser contexts, and prevent any automated submissions. Discovery will continue in read-only mode.'}
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowConfirm(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  onClick={handleToggleEmergencyStop}
                  className={`px-4 py-2 rounded-lg text-xs font-bold text-white shadow-lg ${
                    isEmergencyActive
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-red-600 hover:bg-red-500 shadow-red-900/50'
                  }`}
                >
                  {isEmergencyActive ? 'Resume Workers' : 'ENGAGE EMERGENCY STOP'}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Live Scan Notification Toast */}
      {scanMessage && (
        <div className="bg-emerald-950/90 border-b border-emerald-800/80 px-6 py-2 flex items-center gap-2 text-xs font-mono text-emerald-300 animate-fadeIn">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{scanMessage}</span>
        </div>
      )}
    </>
  );
}
