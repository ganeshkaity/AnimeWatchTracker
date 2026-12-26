"use client";

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { useAuth } from '../context/AuthContext';
import { formatFirebaseAuthError, sanitizeRedirectPath } from '../lib/auth/authClient';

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

function LoginForm() {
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
    signInWithEmail,
    signInWithGoogle,
    sendPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState('signin'); // 'signin' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
    setNotice('');
    clearAuthError();

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Enter your email address to receive a password reset link.');
        return;
      }
      setBusy(true);
      try {
        await sendPasswordReset(email.trim());
        setNotice('Password reset link sent. Check your inbox and spam folder.');
      } catch (err) {
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await signInWithEmail(email, password);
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
    setNotice('');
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
          <p className="text-xs text-slate-400">Completing sign-in...</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {mode === 'forgot' ? 'Reset password' : 'Sign in'}
          </h1>
          <p className="text-sm text-slate-400">
            {mode === 'forgot'
              ? 'Enter the email associated with your GaneshSpace account.'
              : 'Access requires administrator approval after signing in.'}
          </p>
        </div>

        {error && (
          <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs leading-relaxed text-rose-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="border-l-2 border-emerald-500 pl-3 py-1 text-xs leading-relaxed text-emerald-300">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-medium text-slate-300">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-10 px-3 rounded-[4px] bg-[#0d1424] border border-white/15 focus:border-[#7c5cff] text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
            />
          </div>

          {mode === 'signin' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setMode('forgot');
                  }}
                  className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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
            </div>
          )}

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="w-full h-10 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy && <Loader2 size={15} className="animate-spin" />}
            <span>
              {mode === 'forgot'
                ? busy
                  ? 'Sending link...'
                  : 'Send reset link'
                : busy
                  ? 'Signing in...'
                  : 'Sign in'}
            </span>
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setNotice('');
                setMode('signin');
              }}
              className="w-full text-xs text-slate-400 hover:text-white transition-colors cursor-pointer py-1"
            >
              Return to sign in
            </button>
          )}
        </form>

        {mode === 'signin' && (
          <>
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
              <span>{googleBusy ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>
          </>
        )}

        <div className="pt-5 border-t border-white/10 text-xs text-slate-400 flex items-center justify-between gap-2">
          <span>Need an account?</span>
          <Link
            href={`/signup${redirectTarget !== '/' ? `?redirect=${encodeURIComponent(redirectTarget)}` : ''}`}
            className="font-semibold text-white hover:text-[#7c5cff] transition-colors"
          >
            Create account
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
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
      <LoginForm />
    </Suspense>
  );
}
