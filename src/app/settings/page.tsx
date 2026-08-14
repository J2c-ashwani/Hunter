'use client';

import React, { useState, useEffect } from 'react';
import { SystemSettings } from '@/types';
import { Settings, ShieldAlert, Zap, Sliders, CheckCircle2, Save } from 'lucide-react';

export default function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const fetchSettings = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      setSettings(data.settings);
    } catch (err) {
      console.error('Error fetching settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setIsSaving(true);
    setMessage(null);

    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });

      if (res.ok) {
        setMessage('System settings and safety switches updated successfully.');
        setTimeout(() => setMessage(null), 4000);
      }
    } catch (err) {
      console.error('Error saving settings:', err);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading || !settings) {
    return (
      <div className="p-12 text-center text-slate-400 font-mono text-xs">
        Loading System Settings & Operator Controls...
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <Settings className="w-5 h-5 text-emerald-400" />
          <span>Operator Settings & Autonomous Safety Controls</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Configure 24/7 worker intervals, live execution authorizations, and performance benchmarks.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Safety & Execution Mode Switches */}
        <div className="p-6 rounded-xl bg-[#0f172a] border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-slate-200 border-b border-slate-800 pb-2">
            Execution Mode & Safety Boundaries
          </h2>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:bg-slate-900 transition">
              <div>
                <span className="font-bold text-slate-200 block mb-0.5">Dry-Run Simulation Mode</span>
                <span className="text-slate-400 text-[11px]">
                  When active, claims are simulated without submitting external HTTP write requests.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.dryRunMode}
                onChange={(e) => setSettings({ ...settings, dryRunMode: e.target.checked })}
                className="w-5 h-5 rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:bg-slate-900 transition">
              <div>
                <span className="font-bold text-slate-200 block mb-0.5">
                  Live Execution Clearance (External Submissions)
                </span>
                <span className="text-slate-400 text-[11px]">
                  Permits the execution worker to submit authorized claim forms for Tier B opportunities.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.liveExecutionEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, liveExecutionEnabled: e.target.checked })
                }
                className="w-5 h-5 rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:bg-slate-900 transition">
              <div>
                <span className="font-bold text-slate-200 block mb-0.5">
                  Continuous 24/7 Background Hunting Daemon
                </span>
                <span className="text-slate-400 text-[11px]">
                  Keep worker processes active indefinitely, polling sources around the clock.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.continuousHuntingEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, continuousHuntingEnabled: e.target.checked })
                }
                className="w-5 h-5 rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
            </label>
          </div>
        </div>

        {/* Economic Benchmarks & Timing */}
        <div className="p-6 rounded-xl bg-[#0f172a] border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-slate-200 border-b border-slate-800 pb-2">
            Performance Benchmarks & Execution Parameters
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
            <div>
              <label className="block text-slate-400 mb-1">Daily Benchmark Target ($ USD)</label>
              <input
                type="number"
                step="5"
                value={settings.dailyBenchmarkUsd}
                onChange={(e) =>
                  setSettings({ ...settings, dailyBenchmarkUsd: parseFloat(e.target.value) || 100 })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Target benchmark, not a cap. Hunting continues indefinitely after benchmark.
              </span>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Polling Interval (Seconds)</label>
              <input
                type="number"
                step="30"
                value={settings.scanIntervalSeconds}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    scanIntervalSeconds: parseInt(e.target.value, 10) || 120,
                  })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Source adapter polling frequency (Default: 120s).
              </span>
            </div>
          </div>
        </div>

        {message && (
          <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{message}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950 transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
