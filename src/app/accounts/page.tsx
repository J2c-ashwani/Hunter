'use client';

import React, { useState, useEffect } from 'react';
import { OwnerProfile } from '@/types';
import { User, ShieldCheck, CreditCard, Lock, CheckCircle2, AlertCircle, Save } from 'lucide-react';

export default function AccountsPage() {
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const fetchOwner = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/accounts');
      const data = await res.json();
      setOwner(data.owner);
    } catch (err) {
      console.error('Error fetching owner:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOwner();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!owner) return;
    setIsSaving(true);
    setSaveMessage(null);

    try {
      const res = await fetch('/api/accounts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(owner),
      });

      if (res.ok) {
        setSaveMessage('Owner profile and compliance configuration updated successfully.');
        setTimeout(() => setSaveMessage(null), 4000);
      }
    } catch (err) {
      console.error('Error saving profile:', err);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading || !owner) {
    return (
      <div className="p-12 text-center text-slate-400 font-mono text-xs">
        Loading Owner Profile & Security Vault...
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <User className="w-5 h-5 text-emerald-400" />
          <span>Authorized Owner Profile & Compliance Vault</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Single authorized operator profile. Strict security rules prohibit account farming or manufactured identities.
        </p>
      </div>

      {/* Compliance Information Card */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 space-y-1">
          <div className="font-bold text-slate-200">
            PayPal International Export Compliance (RBI / India Regulatory Model)
          </div>
          <p className="text-slate-400 leading-relaxed">
            PayPal requirements for international receipt compliance are configured with verified PAN on file, linked Indian bank account for automatic end-of-day balance sweep, and export Purpose Code <strong className="text-slate-200">P0802</strong> (Software / IT / Reward Services).
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile Details */}
        <div className="p-6 rounded-xl bg-[#0f172a] border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-slate-200 border-b border-slate-800 pb-2">
            Owner Identity & Jurisdictions
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
            <div>
              <label className="block text-slate-400 mb-1">Full Legal Name</label>
              <input
                type="text"
                value={owner.fullName}
                onChange={(e) => setOwner({ ...owner, fullName: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Authorized Email</label>
              <input
                type="email"
                value={owner.email}
                onChange={(e) => setOwner({ ...owner, email: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Country</label>
              <input
                type="text"
                value={owner.country}
                onChange={(e) => setOwner({ ...owner, country: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Region / State</label>
              <input
                type="text"
                value={owner.region}
                onChange={(e) => setOwner({ ...owner, region: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Payout Rails Configuration */}
        <div className="p-6 rounded-xl bg-[#0f172a] border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-slate-200 border-b border-slate-800 pb-2">
            Verified Payout Destinations & Purpose Codes
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
            <div>
              <label className="block text-slate-400 mb-1">PayPal Verified Email</label>
              <input
                type="email"
                value={owner.paypalEmail || ''}
                onChange={(e) => setOwner({ ...owner, paypalEmail: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">RBI Export Purpose Code</label>
              <input
                type="text"
                value={owner.purposeCode || 'P0802'}
                onChange={(e) => setOwner({ ...owner, purposeCode: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Linked Bank (PayPal Auto-Sweep)</label>
              <input
                type="text"
                disabled
                value={owner.bankRoutingDetailsMasked || 'Managed directly inside your PayPal account'}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-slate-400 cursor-not-allowed"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Payouts are received by PayPal and auto-swept to your linked bank account automatically.
              </span>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Verified Platform Handles</label>
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                {owner.verifiedPlatforms.map((p) => (
                  <span
                    key={p}
                    className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px]"
                  >
                    ✓ {p}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {saveMessage && (
          <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{saveMessage}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950 transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Saving Vault...' : 'Save Profile & Rails'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
