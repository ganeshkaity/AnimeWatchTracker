"use client";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, ArrowLeft, CheckCircle2 } from 'lucide-react';

const AGE_VERIFIED_KEY = 'gs_adult_age_verified_v1';

export default function AdultAgeGate({ children }) {
  const router = useRouter();
  const [status, setStatus] = useState('checking'); // 'checking' | 'unverified' | 'verified'

  useEffect(() => {
    try {
      const ok = window.localStorage.getItem(AGE_VERIFIED_KEY) === 'true';
      setStatus(ok ? 'verified' : 'unverified');
    } catch {
      setStatus('unverified');
    }
  }, []);

  const handleConfirm = () => {
    try {
      window.localStorage.setItem(AGE_VERIFIED_KEY, 'true');
    } catch {}
    setStatus('verified');
  };

  const handleDecline = () => {
    try {
      window.localStorage.removeItem(AGE_VERIFIED_KEY);
    } catch {}
    router.replace('/');
  };

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-[#07090f] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl bg-[#0d121f] border border-white/10 p-6 space-y-4 animate-pulse">
          <div className="w-12 h-12 rounded-xl bg-white/10 mx-auto" />
          <div className="h-5 w-48 rounded bg-white/10 mx-auto" />
          <div className="h-12 w-full rounded bg-white/[0.06]" />
        </div>
      </div>
    );
  }

  if (status === 'unverified') {
    return (
      <div className="fixed inset-0 z-[120] min-h-screen w-full bg-[#07090f]/95 backdrop-blur-2xl flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#0e1422] border border-rose-500/35 shadow-[0_24px_80px_rgba(0,0,0,0.85)] p-6 sm:p-7 space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert size={28} />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[10px] font-black uppercase tracking-wider">
              Mature Content (18+)
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Age Verification Required
            </h1>
            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
              This section contains adult-only material. By continuing, you confirm that you are at least{' '}
              <strong className="text-white">18 years old</strong> (or the age of majority in your region) and consent to viewing mature content.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleDecline}
              className="flex-1 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 hover:text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Under 18 — Exit</span>
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-lg shadow-rose-900/40 transition cursor-pointer"
            >
              <CheckCircle2 size={15} />
              <span>I am 18+ — Continue</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
