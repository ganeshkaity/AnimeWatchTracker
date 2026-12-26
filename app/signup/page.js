"use client";

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Eye, EyeOff, Loader2, X } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { useAuth } from '../context/AuthContext';
import {
  evaluatePasswordStrength,
  formatFirebaseAuthError,
  sanitizeRedirectPath,
} from '../lib/auth/authClient';

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 2.7 14.7 1.8 12 1.8 6.4 1.8 1.9 6.3 1.9 11.9S6.4 22 12 22c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.2H12z"
      />
      <path
        fill="#34A853"
        d="M3.2 16.4l3.2-2.4c.9 2 2.9 3.6 5.6 3.6 2 0 3.5-.7 4.6-1.7l3 2.3C17.8 20.1 15.2 21.8 12 21.8c-4.1 0-7.5-2.3-8.8-5.4z"
      />
      <path
        fill="#FBBC05"
        d="M1.9 11.9c0-1.6.4-3.1 1.3-4.5l3.2 2.5c-.3.6-.4 1.3-.4 2s.1 1.4.4 2L3.2 16.4c-.9-1.4-1.3-2.9-1.3-4.5z"
      />
      <path
        fill="#4285F4"
        d="M12 5.8c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 2.7 14.7 1.8 12 1.8c-4.1 0-7.5 2.3-8.8 5.6l3.2 2.5c.8-2.4 3-4.1 5.6-4.1z"
      />
    </svg>
  );
}

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = sanitizeRedirectPath(searchParams?.get('redirect') || '/', '/');

  const {
    authUser,
    authLoading,
    redirectPending,
    authError,
    isApproved,
    clearAuthError,
    signUpWithEmail,
    signInWithGoogle,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');

  const rules = useMemo(() => evaluatePasswordStrength(password), [password]);
  const allRulesValid = rules.every((r) => r.ok);

  useEffect(() => {
    if (authError) setError(authError);
  }, [authError]);

  useEffect(() => {
    if (authLoading || redirectPending || !authUser) return;
    if (isApproved) {
      router.replace(redirectTarget);
    } else {
      router.replace('/pending');
    }
  }, [authLoading, redirectPending, authUser, isApproved, redirectTarget, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearAuthError();

    if (!displayName.trim()) {
      setError('Enter your name.');
      return;
    }
    if (!allRulesValid) {
      setError('Meet all password requirements before creating your account.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await signUpWithEmail(email, password, displayName.trim());
      if (res?.access?.isApproved) {
        router.replace(redirectTarget);
      } else {
        router.replace('/pending');
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    clearAuthError();
    setGoogleBusy(true);
    try {
      const res = await signInWithGoogle(redirectTarget);
      if (res?.redirecting) return;
      if (res?.access?.isApproved) {
        router.replace(redirectTarget);
      } else {
        router.replace('/pending');
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  if (redirectPending) {
    return (
      <AuthShell>
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <Loader2 size={20} className="animate-spin text-[#7c5cff]" />
          <p className="text-xs text-slate-400">Completing sign-up...</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Create account
          </h1>
          <p className="text-sm text-slate-400">
            New accounts remain pending until an administrator grants Watch or Write access.
          </p>
        </div>

        {error && (
          <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs leading-relaxed text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="signup-name" className="block text-xs font-medium text-slate-300">
              Full name
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="w-full h-10 px-3 rounded-[4px] bg-[#0d1424] border border-white/15 focus:border-[#7c5cff] text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="block text-xs font-medium text-slate-300">
              Email address
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-10 px-3 rounded-[4px] bg-[#0d1424] border border-white/15 focus:border-[#7c5cff] text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-password" className="block text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a password"
                className="w-full h-10 pl-3 pr-10 rounded-[4px] bg-[#0d1424] border border-white/15 focus:border-[#7c5cff] text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>

            {password.length > 0 && (
              <ul className="pt-1.5 space-y-1 text-[11px]">
                {rules.map((rule) => (
                  <li
                    key={rule.key}
                    className={`flex items-center gap-1.5 ${rule.ok ? 'text-emerald-400' : 'text-rose-400'}`}
                  >
                    {rule.ok ? <Check size={12} /> : <X size={12} />}
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-confirm" className="block text-xs font-medium text-slate-300">
              Confirm password
            </label>
            <input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full h-10 px-3 rounded-[4px] bg-[#0d1424] border border-white/15 focus:border-[#7c5cff] text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="w-full h-10 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy && <Loader2 size={15} className="animate-spin" />}
            <span>{busy ? 'Creating account...' : 'Create account'}</span>
          </button>
        </form>

        <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.12em] text-slate-500">
          <div className="flex-1 h-px bg-white/10" />
          <span>or</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy || googleBusy}
          className="w-full h-10 rounded-[4px] bg-transparent hover:bg-white/[0.04] border border-white/15 hover:border-white/30 text-sm font-medium text-white flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
        >
          {googleBusy ? <Loader2 size={15} className="animate-spin" /> : <GoogleMark />}
          <span>{googleBusy ? 'Connecting to Google...' : 'Sign up with Google'}</span>
        </button>

        <div className="pt-5 border-t border-white/10 text-xs text-slate-400 flex items-center justify-between gap-2">
          <span>Already have an account?</span>
          <Link
            href={`/login${redirectTarget !== '/' ? `?redirect=${encodeURIComponent(redirectTarget)}` : ''}`}
            className="font-semibold text-white hover:text-[#7c5cff] transition-colors"
          >
            Sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <AuthShell>
          <div className="py-16 flex justify-center">
            <Loader2 size={20} className="animate-spin text-[#7c5cff]" />
          </div>
        </AuthShell>
      }
    >
      <SignupForm />
    </Suspense>
  );
}
