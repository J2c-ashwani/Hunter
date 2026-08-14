'use client';

import React, { useState } from 'react';
import { Opportunity } from '@/types';
import { UserCheck, ShieldCheck, AlertCircle, ExternalLink, Lock, FileSignature, X } from 'lucide-react';

interface HumanActionModalProps {
  opportunity: Opportunity;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function HumanActionModal({
  opportunity: opp,
  isOpen,
  onClose,
  onSuccess,
}: HumanActionModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [agreePerjury, setAgreePerjury] = useState(false);
  const [agreeZeroCost, setAgreeZeroCost] = useState(false);
  const [agreePurposeCode, setAgreePurposeCode] = useState(false);
  const [digitalSignature, setDigitalSignature] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isFormComplete =
    agreePerjury &&
    agreeZeroCost &&
    agreePurposeCode &&
    digitalSignature.trim().length >= 3;

  const handleSubmitAction = async () => {
    if (!isFormComplete) {
      setError('You must complete all three acknowledgements and enter your digital signature.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/opportunities/${opp.id}/human-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionType: 'DELIBERATE_OWNER_LEGAL_DECLARATION',
          digitalSignature,
          swornDeclarationAgreed: agreePerjury,
          zeroCostConfirmed: agreeZeroCost,
          purposeCodeAcknowledged: agreePurposeCode,
          purposeCode: opp.payoutPurposeCode || 'P0802',
          timestamp: new Date().toISOString(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit human verification.');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error submitting action.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-md">
      <div className="bg-[#0f172a] border border-amber-500/60 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3 text-amber-400">
            <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/30">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
                <span>Deliberate Owner Verification & Sign-off</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60">
                  Step {step} of 2
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                {opp.humanActionRequiredReason || 'Legal Sworn Declaration / Identity Confirmation'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 1 ? (
          /* STEP 1: Payload & Submission Data Review */
          <div className="space-y-4 text-xs font-mono">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="font-sans font-bold text-slate-200">Opportunity Target:</span>
                <span className="text-emerald-400 font-bold text-sm">
                  ${opp.rewardAmount.toFixed(2)} {opp.rewardCurrency}
                </span>
              </div>

              <div className="font-sans text-slate-300 font-semibold">{opp.title}</div>
              <div className="text-slate-400 text-[11px] font-sans leading-relaxed">
                {opp.description}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                <div>
                  <span className="text-slate-500">Payout Method:</span>{' '}
                  <span className="text-slate-300 font-semibold">{opp.payoutMethod}</span>
                </div>
                <div>
                  <span className="text-slate-500">RBI Purpose Code:</span>{' '}
                  <span className="text-amber-300 font-bold">
                    {opp.payoutPurposeCode || 'P0802'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Execution Time:</span>{' '}
                  <span className="text-slate-300">~{opp.estimatedTimeSeconds}s</span>
                </div>
                <div>
                  <span className="text-slate-500">Cash Investment:</span>{' '}
                  <span className="text-emerald-400 font-bold">$0.00 (Zero)</span>
                </div>
              </div>

              {/* Direct External Portal Link */}
              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between font-sans">
                <span className="text-slate-400 text-[11px]">Official Source Portal:</span>
                <a
                  href={opp.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-500/40 text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <span>Open {opp.sourceDomain} Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-amber-950/30 border border-amber-800/40 text-[11px] text-amber-300 leading-relaxed font-sans flex items-start gap-2.5">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                <strong>Deliberate Consent Protection:</strong> The system strictly prohibits automated submission for legal declarations, tax certifications, or court restitution claims. Please review the official portal above before proceeding to the digital sign-off.
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-lg shadow-amber-950 transition"
              >
                Proceed to Sworn Sign-off →
              </button>
            </div>
          </div>
        ) : (
          /* STEP 2: Explicit Legal Declarations & Digital Signature */
          <div className="space-y-4 text-xs font-sans">
            <div className="space-y-2.5">
              <label className="flex items-start gap-3 p-3 rounded-lg bg-slate-950/80 border border-slate-800 cursor-pointer hover:bg-slate-900 transition">
                <input
                  type="checkbox"
                  checked={agreePerjury}
                  onChange={(e) => setAgreePerjury(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded bg-slate-800 border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <div className="text-slate-300 text-xs leading-snug">
                  <strong className="text-slate-100 block mb-0.5">
                    1. Sworn Statement of Legitimacy
                  </strong>
                  I declare under penalty of perjury and terms of service that I am the bona fide claimant, that all personal details on file are accurate, and that no false representation is being made.
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-lg bg-slate-950/80 border border-slate-800 cursor-pointer hover:bg-slate-900 transition">
                <input
                  type="checkbox"
                  checked={agreeZeroCost}
                  onChange={(e) => setAgreeZeroCost(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded bg-slate-800 border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <div className="text-slate-300 text-xs leading-snug">
                  <strong className="text-slate-100 block mb-0.5">
                    2. Zero-Cost & Spending Verification
                  </strong>
                  I acknowledge that this opportunity requires $0 cash investment, and I authorize the autonomous agent to transmit this pre-filled claim on my behalf.
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-lg bg-slate-950/80 border border-slate-800 cursor-pointer hover:bg-slate-900 transition">
                <input
                  type="checkbox"
                  checked={agreePurposeCode}
                  onChange={(e) => setAgreePurposeCode(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded bg-slate-800 border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <div className="text-slate-300 text-xs leading-snug">
                  <strong className="text-slate-100 block mb-0.5">
                    3. Cross-Border Remittance Classification
                  </strong>
                  I acknowledge cross-border payment routing to my verified PayPal / linked bank account under Purpose Code <span className="font-mono font-bold text-amber-300">{opp.payoutPurposeCode || 'P0802'}</span>.
                </div>
              </label>
            </div>

            {/* Digital Signature Input */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <label className="block text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <FileSignature className="w-4 h-4 text-amber-400" />
                <span>Type Full Name as Digital Signature:</span>
              </label>
              <input
                type="text"
                value={digitalSignature}
                onChange={(e) => setDigitalSignature(e.target.value)}
                placeholder="e.g. Ashwani Kumar"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-100 font-mono text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-950/70 border border-red-800 text-xs text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                ← Back to Data Review
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs hover:bg-slate-700"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSubmitAction}
                  disabled={!isFormComplete || isSubmitting}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-lg shadow-amber-950 flex items-center gap-2 transition disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isSubmitting ? 'Transmitting Claim...' : 'Authorize & Transmit Claim'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
