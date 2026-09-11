'use client';

import React, { useEffect, useState } from 'react';
import { Package, Check, X, ShieldAlert } from 'lucide-react';

export default function ProductsPage() {
  const [data, setData] = useState<{ products: any[], facts: any[] }>({ products: [], facts: [] });
  const [loading, setLoading] = useState(true);

  const fetchProducts = () => {
    fetch('/api/sales/products')
      .then(res => res.json())
      .then(json => {
        setData({
          products: Array.isArray(json?.products) ? json.products : [],
          facts: Array.isArray(json?.facts) ? json.facts : []
        });
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleAction = async (factId: string, action: 'approve' | 'reject') => {
    try {
      await fetch('/api/sales/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ factId, action })
      });
      fetchProducts();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 bg-[#090d16] min-h-screen text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <Package className="w-7 h-7 text-blue-500" />
            Product Catalog
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Software products to sell and AI knowledge base fact approvals.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-[#111827] border border-slate-800 flex flex-col gap-4">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-100">TwinGenie</h3>
              <p className="text-sm text-slate-400">Digital Twin Platform</p>
            </div>
            <span className="px-2 py-1 rounded text-xs font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
              PRELAUNCH
            </span>
          </div>
          <div className="text-xs text-slate-500 font-mono">
            No active sales allowed yet.
          </div>
        </div>

        <div className="p-6 rounded-xl bg-[#111827] border border-slate-800 flex flex-col gap-4 relative overflow-hidden">
          <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-100">FSI Digital</h3>
              <p className="text-sm text-slate-400">Software Agency Services</p>
            </div>
            <span className="px-2 py-1 rounded text-xs font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              ACTIVE
            </span>
          </div>
          <div className="text-xs text-slate-500 font-mono">
            Ready for inbound & outbound autonomous sales.
          </div>
        </div>
      </div>

      <div className="bg-[#111827] rounded-xl border border-slate-800 overflow-hidden shadow-lg mt-8">
        <div className="px-6 py-5 border-b border-slate-800 flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-amber-500" />
          <h2 className="text-base font-bold text-slate-100">
            Knowledge Base Fact Approvals
          </h2>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900/50 text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <th className="px-6 py-3 font-medium">Fact / Content</th>
                <th className="px-6 py-3 font-medium w-32">Source</th>
                <th className="px-6 py-3 font-medium w-32">Status</th>
                <th className="px-6 py-3 font-medium text-right w-40">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-slate-500">Loading knowledge facts...</td>
                </tr>
              ) : (!data?.facts || data.facts.length === 0) ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-slate-500">No facts found.</td>
                </tr>
              ) : (
                (data.facts || []).map((fact: any) => (
                  <tr key={fact.id} className="hover:bg-slate-800/20 transition">
                    <td className="px-6 py-4">
                      <div className="text-slate-300 whitespace-pre-wrap text-xs">{fact.content}</div>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500 font-mono">
                      {fact.source_type}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-mono uppercase border ${
                        fact.approval_status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                        fact.approval_status === 'REJECTED' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                        'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      }`}>
                        {fact.approval_status || 'PENDING'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {(!fact.approval_status || fact.approval_status === 'CRAWLED' || fact.approval_status === 'PENDING') && (
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={() => handleAction(fact.id, 'approve')}
                            className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded transition"
                            title="Approve"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleAction(fact.id, 'reject')}
                            className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded transition"
                            title="Reject"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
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
