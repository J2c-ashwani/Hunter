'use client';

import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, Save, AlertTriangle } from 'lucide-react';

export default function SalesSettingsPage() {
  const [settings, setSettings] = useState<any>({
    fsi_digital_enabled: false,
    sales_mode: 'SALES_DRY_RUN',
    max_daily_prospects: 10,
    max_daily_ai_spend_usd: 5,
    follow_up_enabled: false
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/sales/settings')
      .then(res => res.json())
      .then(json => {
        if (json.settings) {
          setSettings(json.settings);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch('/api/sales/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
    } catch (err) {
      console.error(err);
    }
    setSaving(false);
  };

  if (loading) return <div className="p-8 text-slate-400">Loading settings...</div>;

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-8 bg-[#090d16] min-h-screen text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <SlidersHorizontal className="w-7 h-7 text-blue-500" />
            Sales Controls
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Configure agent operating limits, modes, and product availability.
          </p>
        </div>
        <button 
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-sm font-bold flex items-center gap-2 transition"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <div className="bg-[#111827] rounded-xl border border-slate-800 overflow-hidden shadow-lg p-6 space-y-8">
        
        {/* Operating Mode */}
        <div>
          <h2 className="text-lg font-bold text-slate-100 mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            Agent Operating Mode
          </h2>
          <div className="space-y-3">
            {[
              { id: 'SALES_DRY_RUN', label: 'Dry Run', desc: 'No live sales. Conversations end before payment.' },
              { id: 'SALES_INBOUND_LIVE', label: 'Inbound Only', desc: 'Sells only to users who initiate chat on the website.' },
              { id: 'SALES_LIVE', label: 'Full Autonomous Live', desc: 'Outbound emails and inbound chat active.' }
            ].map(mode => (
              <label key={mode.id} className="flex items-start gap-3 p-4 border border-slate-800 rounded-lg hover:bg-slate-800/20 cursor-pointer">
                <input 
                  type="radio" 
                  name="sales_mode" 
                  value={mode.id}
                  checked={settings.sales_mode === mode.id}
                  onChange={(e) => setSettings({...settings, sales_mode: e.target.value})}
                  className="mt-1"
                />
                <div>
                  <div className="font-bold text-slate-200">{mode.label}</div>
                  <div className="text-xs text-slate-500 mt-1">{mode.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-800 pt-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Limits */}
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-slate-100">Operating Limits</h2>
            
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Max Daily Prospects</label>
              <input 
                type="number" 
                value={settings.max_daily_prospects}
                onChange={(e) => setSettings({...settings, max_daily_prospects: parseInt(e.target.value) || 0})}
                className="w-full bg-slate-900 border border-slate-700 rounded p-2.5 text-white text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">Maximum outbound targets per day.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Daily AI Budget (USD)</label>
              <input 
                type="number" 
                value={settings.max_daily_ai_spend_usd}
                onChange={(e) => setSettings({...settings, max_daily_ai_spend_usd: parseFloat(e.target.value) || 0})}
                className="w-full bg-slate-900 border border-slate-700 rounded p-2.5 text-white text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">Hard cap on LLM inference costs.</p>
            </div>
          </div>

          {/* Product & Toggles */}
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-slate-100">Products & Features</h2>

            <label className="flex items-center justify-between p-3 border border-slate-800 rounded-lg">
              <div>
                <div className="font-bold text-slate-200 text-sm">FSI Digital Status</div>
                <div className="text-xs text-slate-500">Allow agent to sell agency services.</div>
              </div>
              <input 
                type="checkbox" 
                checked={settings.fsi_digital_enabled}
                onChange={(e) => setSettings({...settings, fsi_digital_enabled: e.target.checked})}
                className="w-5 h-5 rounded border-slate-700 text-blue-500 focus:ring-blue-500 bg-slate-900"
              />
            </label>

            <div className="flex items-center justify-between p-3 border border-slate-800 rounded-lg opacity-60">
              <div>
                <div className="font-bold text-slate-200 text-sm">TwinGenie Status</div>
                <div className="text-xs text-slate-500">Platform is currently in pre-launch.</div>
              </div>
              <span className="text-xs font-mono font-bold text-amber-500">PRELAUNCH</span>
            </div>

            <label className="flex items-center justify-between p-3 border border-slate-800 rounded-lg">
              <div>
                <div className="font-bold text-slate-200 text-sm">Follow-up Enabled</div>
                <div className="text-xs text-slate-500">Agent can proactively email dormant leads.</div>
              </div>
              <input 
                type="checkbox" 
                checked={settings.follow_up_enabled}
                onChange={(e) => setSettings({...settings, follow_up_enabled: e.target.checked})}
                className="w-5 h-5 rounded border-slate-700 text-blue-500 focus:ring-blue-500 bg-slate-900"
              />
            </label>
          </div>

        </div>
      </div>
    </div>
  );
}
