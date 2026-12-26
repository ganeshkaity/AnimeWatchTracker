"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { Lock, LogOut, ShieldAlert, Clock, X } from 'lucide-react';
import { auth, db, isFirebaseConfigured } from '../firebase';
import {
  getLocalSettings,
  getUserId,
  setLocalSettings,
  setUserId,
  subscribeVaultFromDB,
} from '../utils/localStore';
import { OWNER_UID, formatFirebaseAuthError, sanitizeRedirectPath } from '../lib/auth/authClient';

const AuthContext = createContext();

const GUEST_ACCESS = {
  isOwner: false,
  status: 'guest',
  isApproved: false,
  isAdmin: false,
  canWatch: false,
  canWrite: false,
};

const REDIRECT_META_KEY = 'gs_wa_auth_redirect_meta';

function isEffectivelyOffline() {
  if (typeof window === 'undefined') return false;
  const navOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  let manualOffline = false;
  try {
    manualOffline = window.localStorage.getItem('watchanime_manual_offline') === 'true';
  } catch {}
  return navOffline || manualOffline;
}

function isClientNetworkOrTimeoutError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  const code = String(err.code || '');
  if (name === 'AbortError' || name === 'TimeoutError') return true;
  if (code === 'auth/network-request-failed' || code === 'ERR_NETWORK') return true;
  const msg = String(err.message || '').toLowerCase();
  return msg.includes('failed to fetch') || msg.includes('network') || msg.includes('aborted') || msg.includes('timeout');
}

function dispatchAuthReverified(accessObj) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent('gs_auth_reverified', {
        detail: {
          canWrite: Boolean(accessObj?.canWrite),
          canWatch: Boolean(accessObj?.canWatch),
          status: accessObj?.status || 'guest',
        },
      })
    );
  } catch {}
}

function saveRedirectMeta(targetPath) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      REDIRECT_META_KEY,
      JSON.stringify({ targetPath: sanitizeRedirectPath(targetPath, '/'), ts: Date.now() })
    );
  } catch {}
}

function consumeRedirectMeta() {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.sessionStorage.getItem(REDIRECT_META_KEY);
    if (!raw) return '';
    window.sessionStorage.removeItem(REDIRECT_META_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed?.ts || Date.now() - parsed.ts > 10 * 60 * 1000) return '';
    return sanitizeRedirectPath(parsed.targetPath, '/');
  } catch {
    return '';
  }
}

export function useAuth() {
  return useContext(AuthContext);
}

function AccessRequiredModal({ modalState, onClose, authUser, accessStatus, onSignOut }) {
  const pathname = usePathname() || '/';
  if (!modalState?.open) return null;

  const { required = 'write', actionLabel = 'perform this action' } = modalState;
  const redirectHref = `/login?redirect=${encodeURIComponent(pathname)}`;
  const signupHref = `/signup?redirect=${encodeURIComponent(pathname)}`;

  const isGuest = !authUser;
  const isPending = authUser && accessStatus === 'pending';
  const isRejected = authUser && accessStatus === 'rejected';

  const heading = isGuest
    ? 'Sign in required'
    : isPending
      ? 'Approval pending'
      : isRejected
        ? 'Access revoked'
        : required === 'admin'
          ? 'Administrator access required'
          : required === 'write'
            ? 'Write permission required'
            : 'Watch permission required';

  const description = isGuest
    ? `Browsing the library is open to everyone. Sign in and request administrator approval to ${actionLabel.toLowerCase()}.`
    : isPending
      ? `Your account (${authUser.email || authUser.displayName}) is signed in, but remains pending until an administrator grants access from the Admin Panel.`
      : isRejected
        ? `Access for ${authUser.email || authUser.displayName} has been revoked by an administrator. You can still browse public library pages.`
        : required === 'admin'
          ? `Your account does not have administrator privileges to ${actionLabel.toLowerCase()}.`
          : required === 'write'
            ? `Your account is approved, but Write permission has not been granted yet. Ask an administrator to enable Write access in Admin Panel -> Permissions.`
            : `Your account is approved, but Watch permission has not been granted yet. Ask an administrator to enable Watch access in Admin Panel -> Permissions.`;

  const Icon = isPending ? Clock : isRejected || !isGuest ? ShieldAlert : Lock;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gs-access-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#0b1120] border border-white/15 rounded-[4px] p-6 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon size={18} className="text-[#7c5cff] shrink-0" />
            <h2 id="gs-access-modal-title" className="text-base font-semibold tracking-tight text-white">
              {heading}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-300">
          {description}
        </p>

        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-[4px] border border-white/15 text-xs font-medium text-slate-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            Close
          </button>

          {isGuest ? (
            <>
              <Link
                href={signupHref}
                onClick={onClose}
                className="px-3.5 py-2 rounded-[4px] border border-white/20 text-xs font-medium text-white hover:bg-white/5 transition-colors"
              >
                Create Account
              </Link>
              <Link
                href={redirectHref}
                onClick={onClose}
                className="px-4 py-2 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white transition-colors"
              >
                Sign In
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/pending"
                onClick={onClose}
                className="px-3.5 py-2 rounded-[4px] border border-white/20 text-xs font-medium text-white hover:bg-white/5 transition-colors"
              >
                View Access Status
              </Link>
              <button
                type="button"
                onClick={async () => {
                  onClose();
                  await onSignOut();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-rose-500/40 text-xs font-medium text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <LogOut size={13} />
                Sign Out
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function AuthProvider({ children }) {
  // Backward-compatible library owner context so unauthenticated visitors can browse the public catalog
  const [librarySettings, setLibrarySettings] = useState(() => {
    const localSettings = getLocalSettings();
    return {
      vlcPath: localSettings.vlcPath || '',
      defaultPlayer: localSettings.defaultPlayer || 'ask',
    };
  });
  const [loading, setLoading] = useState(true);

  // Real authenticated Firebase user + live permission record from server
  const [authUser, setAuthUser] = useState(null);
  const [access, setAccess] = useState(GUEST_ACCESS);
  const [accessRecord, setAccessRecord] = useState(null);
  const [sessionSource, setSessionSource] = useState('guest');
  const [offlineVerified, setOfflineVerified] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [redirectPending, setRedirectPending] = useState(false);
  const [authError, setAuthError] = useState('');
  const [accessModal, setAccessModal] = useState({ open: false, required: 'write', actionLabel: '' });
  const pendingDisplayNameRef = useRef('');
  const syncingSessionRef = useRef(false);

  const [isConfigured] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isFirebaseConfigured();
  });

  const clearAuthError = useCallback(() => setAuthError(''), []);

  const verifyLocalSession = useCallback(async ({ offlineMode = false, preferLive = false } = {}) => {
    try {
      const url = preferLive ? '/api/auth/me?refresh=1' : '/api/auth/me';
      const headers = offlineMode ? { 'x-gs-offline-mode': '1' } : undefined;
      const res = await fetch(url, { cache: 'no-store', headers });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.authenticated) {
        const nextAccess = data.access || GUEST_ACCESS;
        setAuthUser(data.user);
        setAccess(nextAccess);
        setAccessRecord(data.record || null);
        setSessionSource(data.sessionSource || (offlineMode ? 'offline-cookie' : 'live'));
        setOfflineVerified(Boolean(data.offlineVerified));
        if (!offlineMode && !data.offlineVerified && (data.sessionSource === 'live' || data.sessionSource === 'cache')) {
          dispatchAuthReverified(nextAccess);
        }
        return data;
      }
      setAuthUser(null);
      setAccess(GUEST_ACCESS);
      setAccessRecord(null);
      setSessionSource('guest');
      setOfflineVerified(false);
      if (!offlineMode) {
        dispatchAuthReverified(GUEST_ACCESS);
      }
      return {
        authenticated: false,
        user: null,
        access: GUEST_ACCESS,
        record: null,
        sessionSource: 'guest',
        offlineVerified: false,
      };
    } catch {
      return null;
    }
  }, []);

  const syncServerSession = useCallback(async (fbUser, displayNameOverride = '') => {
    if (!fbUser) {
      if (isEffectivelyOffline()) {
        const offlineData = await verifyLocalSession({ offlineMode: true });
        if (offlineData) return offlineData;
      }
      setAuthUser(null);
      setAccess(GUEST_ACCESS);
      setAccessRecord(null);
      setSessionSource('guest');
      setOfflineVerified(false);
      return { authenticated: false, user: null, access: GUEST_ACCESS, record: null };
    }

    if (isEffectivelyOffline()) {
      const offlineData = await verifyLocalSession({ offlineMode: true });
      if (offlineData) return offlineData;
      return { authenticated: false, user: null, access: GUEST_ACCESS, record: null };
    }

    syncingSessionRef.current = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify({
          idToken,
          displayName: displayNameOverride || pendingDisplayNameRef.current || fbUser.displayName || '',
        }),
      });
      pendingDisplayNameRef.current = '';
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        const nextAccess = data.access || GUEST_ACCESS;
        setAuthUser(data.user);
        setAccess(nextAccess);
        setAccessRecord(data.record || null);
        setSessionSource(data.sessionSource || 'live');
        setOfflineVerified(Boolean(data.offlineVerified));
        dispatchAuthReverified(nextAccess);
        return data;
      }

      // Explicit invalid/revoked token — clear cookie and never fall back to offline cookie
      if (res.status === 401) {
        try {
          await fetch('/api/auth/session', { method: 'DELETE', cache: 'no-store' });
        } catch {}
        setAuthUser(null);
        setAccess(GUEST_ACCESS);
        setAccessRecord(null);
        setSessionSource('guest');
        setOfflineVerified(false);
        dispatchAuthReverified(GUEST_ACCESS);
        if (data?.error) setAuthError(data.error);
        return { authenticated: false, user: null, access: GUEST_ACCESS, record: null };
      }

      // Offline / 503 service unavailable -> verify existing signed cookie locally
      if (res.status === 503 || data?.code === 'OFFLINE') {
        const offlineData = await verifyLocalSession({ offlineMode: true });
        if (offlineData?.authenticated) return offlineData;
      }

      // Fallback minimal state if server session call failed temporarily (stay pending/locked, never grant access)
      const fallbackUser = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'User'),
        photoURL: fbUser.photoURL || '',
        providers: (fbUser.providerData || []).map((p) => p?.providerId).filter(Boolean),
      };
      const isOwner = fbUser.uid === OWNER_UID;
      const fallbackAccess = isOwner
        ? { isOwner: true, status: 'approved', isApproved: true, isAdmin: true, canWatch: true, canWrite: true }
        : { isOwner: false, status: 'pending', isApproved: false, isAdmin: false, canWatch: false, canWrite: false };
      setAuthUser(fallbackUser);
      setAccess(fallbackAccess);
      setAccessRecord(null);
      setSessionSource(isOwner ? 'offline-cookie' : 'offline-unverified');
      setOfflineVerified(isOwner);
      if (!isOwner && data?.error) {
        setAuthError(data.error);
      }
      return { authenticated: true, user: fallbackUser, access: fallbackAccess, record: null };
    } catch (err) {
      pendingDisplayNameRef.current = '';
      if (isClientNetworkOrTimeoutError(err)) {
        const offlineData = await verifyLocalSession({ offlineMode: true });
        if (offlineData?.authenticated) return offlineData;
        if (offlineData && !offlineData.authenticated) return offlineData;
      }

      const fallbackUser = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'User'),
        photoURL: fbUser.photoURL || '',
        providers: (fbUser.providerData || []).map((p) => p?.providerId).filter(Boolean),
      };
      const isOwner = fbUser.uid === OWNER_UID;
      const fallbackAccess = isOwner
        ? { isOwner: true, status: 'approved', isApproved: true, isAdmin: true, canWatch: true, canWrite: true }
        : { isOwner: false, status: 'pending', isApproved: false, isAdmin: false, canWatch: false, canWrite: false };
      setAuthUser(fallbackUser);
      setAccess(fallbackAccess);
      setAccessRecord(null);
      setSessionSource(isOwner ? 'offline-cookie' : 'offline-unverified');
      setOfflineVerified(isOwner);
      return { authenticated: true, user: fallbackUser, access: fallbackAccess, record: null };
    } finally {
      clearTimeout(timer);
      syncingSessionRef.current = false;
    }
  }, [verifyLocalSession]);

  const refreshAccess = useCallback(async ({ preferLive = false } = {}) => {
    try {
      if (isEffectivelyOffline()) {
        return await verifyLocalSession({ offlineMode: true });
      }
      if (auth?.currentUser) {
        return await syncServerSession(auth.currentUser);
      }
      return await verifyLocalSession({ offlineMode: false, preferLive });
    } catch {
      return null;
    }
  }, [syncServerSession, verifyLocalSession]);

  // 1. Initialize shared read-only library context immediately (never writes to Firestore on boot)
  useEffect(() => {
    const ownerUid = getUserId();
    const localSettings = getLocalSettings();
    setLibrarySettings({
      vlcPath: localSettings.vlcPath || '',
      defaultPlayer: localSettings.defaultPlayer || 'ask',
    });

    if (db && ownerUid) {
      getDoc(doc(db, 'users', ownerUid))
        .then((snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const merged = {
              vlcPath: data.vlcPath || localSettings.vlcPath || '',
              defaultPlayer: data.defaultPlayer || localSettings.defaultPlayer || 'ask',
            };
            setLocalSettings(merged);
            setLibrarySettings(merged);
          }
        })
        .catch(() => {
          // Offline — keep local settings
        });
    }

    setLoading(false);
    const unsubVault = subscribeVaultFromDB(ownerUid);
    return () => {
      unsubVault();
    };
  }, []);

  // 2. Listen to real Firebase Auth state + handle Google redirect results
  useEffect(() => {
    if (!auth) {
      refreshAccess().finally(() => setAuthLoading(false));
      return undefined;
    }

    let cancelled = false;

    const handleRedirect = async () => {
      try {
        const res = await getRedirectResult(auth);
        if (res?.user && !cancelled) {
          setRedirectPending(true);
          const sessionData = await syncServerSession(res.user);
          const target = consumeRedirectMeta();
          if (target && typeof window !== 'undefined') {
            if (sessionData?.access?.isApproved) {
              window.location.replace(target);
            } else {
              window.location.replace('/pending');
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(formatFirebaseAuthError(err));
        }
      } finally {
        if (!cancelled) setRedirectPending(false);
      }
    };

    void handleRedirect();

    const unsub = onIdTokenChanged(auth, async (fbUser) => {
      if (cancelled) return;
      if (fbUser) {
        await syncServerSession(fbUser);
      } else if (isEffectivelyOffline()) {
        await verifyLocalSession({ offlineMode: true });
      } else {
        setAuthUser(null);
        setAccess(GUEST_ACCESS);
        setAccessRecord(null);
        setSessionSource('guest');
        setOfflineVerified(false);
        dispatchAuthReverified(GUEST_ACCESS);
      }
      if (!cancelled) setAuthLoading(false);
    });

    const handleOnlineReconnect = () => {
      if (!cancelled && !isEffectivelyOffline()) {
        void refreshAccess({ preferLive: true });
      }
    };

    const handleManualOfflineChanged = (e) => {
      if (cancelled) return;
      if (e?.detail?.manualOffline) {
        void verifyLocalSession({ offlineMode: true });
      } else if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        void refreshAccess({ preferLive: true });
      }
    };

    window.addEventListener('online', handleOnlineReconnect);
    window.addEventListener('watchanime_manual_offline_changed', handleManualOfflineChanged);

    return () => {
      cancelled = true;
      unsub();
      window.removeEventListener('online', handleOnlineReconnect);
      window.removeEventListener('watchanime_manual_offline_changed', handleManualOfflineChanged);
    };
  }, [syncServerSession, refreshAccess, verifyLocalSession]);

  const signInWithEmail = useCallback(async (email, password) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    setAuthError('');
    const cred = await signInWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
    return syncServerSession(cred.user);
  }, [syncServerSession]);

  const signUpWithEmail = useCallback(async (email, password, displayName = '') => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    setAuthError('');
    const cleanName = String(displayName || '').trim();
    pendingDisplayNameRef.current = cleanName;
    const cred = await createUserWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    }
    return syncServerSession(cred.user, cleanName);
  }, [syncServerSession]);

  const signInWithGoogle = useCallback(async (redirectPath = '/') => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    setAuthError('');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const cred = await signInWithPopup(auth, provider);
      return await syncServerSession(cred.user);
    } catch (popupErr) {
      const code = popupErr?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        saveRedirectMeta(redirectPath);
        setRedirectPending(true);
        await signInWithRedirect(auth, provider);
        return { redirecting: true };
      }
      throw popupErr;
    }
  }, [syncServerSession]);

  const sendPasswordReset = useCallback(async (email) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    await sendPasswordResetEmail(auth, String(email || '').trim());
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError('');
    try {
      await fetch('/api/auth/session', { method: 'DELETE', cache: 'no-store' });
    } catch {}
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    setAuthUser(null);
    setAccess(GUEST_ACCESS);
    setAccessRecord(null);
    setSessionSource('guest');
    setOfflineVerified(false);
  }, []);

  const openAccessModal = useCallback(({ required = 'write', actionLabel = 'perform this action' } = {}) => {
    setAccessModal({ open: true, required, actionLabel });
  }, []);

  const closeAccessModal = useCallback(() => {
    setAccessModal((prev) => ({ ...prev, open: false }));
  }, []);

  const requireWatch = useCallback((actionLabel = 'watch or open media') => {
    if (access.canWatch) return true;
    openAccessModal({ required: 'watch', actionLabel });
    return false;
  }, [access.canWatch, openAccessModal]);

  const requireWrite = useCallback((actionLabel = 'modify library data') => {
    if (access.canWrite) return true;
    openAccessModal({ required: 'write', actionLabel });
    return false;
  }, [access.canWrite, openAccessModal]);

  const requireAdmin = useCallback((actionLabel = 'access the Admin Panel') => {
    if (access.isAdmin) return true;
    openAccessModal({ required: 'admin', actionLabel });
    return false;
  }, [access.isAdmin, openAccessModal]);

  const updateVlcPath = useCallback(async (vlcPath) => {
    if (!access.canWrite) {
      openAccessModal({ required: 'write', actionLabel: 'change player settings' });
      return false;
    }
    const settings = getLocalSettings();
    setLocalSettings({ ...settings, vlcPath });
    setLibrarySettings((prev) => ({ ...prev, vlcPath }));

    if (db) {
      try {
        await setDoc(doc(db, 'users', OWNER_UID), { vlcPath }, { merge: true });
      } catch {}
    }
    return true;
  }, [access.canWrite, openAccessModal]);

  const updateDefaultPlayer = useCallback(async (defaultPlayer) => {
    if (!access.canWrite) {
      openAccessModal({ required: 'write', actionLabel: 'change default player' });
      return false;
    }
    const settings = getLocalSettings();
    setLocalSettings({ ...settings, defaultPlayer });
    setLibrarySettings((prev) => ({ ...prev, defaultPlayer }));

    if (db) {
      try {
        await setDoc(doc(db, 'users', OWNER_UID), { defaultPlayer }, { merge: true });
      } catch {}
    }
    return true;
  }, [access.canWrite, openAccessModal]);

  const updateUserIdManually = useCallback((newUid) => {
    if (!access.isAdmin) {
      openAccessModal({ required: 'admin', actionLabel: 'change workspace ID' });
      return;
    }
    setUserId(newUid);
    window.location.reload();
  }, [access.isAdmin, openAccessModal]);

  // Backward-compatible library owner object so existing read-only pages keep showing the catalog
  const currentUser = useMemo(
    () => ({
      uid: OWNER_UID,
      displayName: authUser?.displayName || 'GaneshSpace Library',
      vlcPath: librarySettings.vlcPath,
      defaultPlayer: librarySettings.defaultPlayer,
    }),
    [authUser?.displayName, librarySettings.vlcPath, librarySettings.defaultPlayer]
  );

  const value = useMemo(
    () => ({
      // Backward-compatible library properties
      currentUser,
      libraryOwnerUid: OWNER_UID,
      loading,
      isConfigured,
      updateVlcPath,
      updateDefaultPlayer,
      updateUserIdManually,

      // Real authentication & RBAC permission state
      authUser,
      authLoading,
      redirectPending,
      authError,
      clearAuthError,
      access,
      accessRecord,
      sessionSource,
      offlineVerified,
      accessStatus: authUser ? access.status : 'guest',
      isAuthenticated: Boolean(authUser),
      isOwner: Boolean(access.isOwner),
      isApproved: Boolean(access.isApproved),
      isAdmin: Boolean(access.isAdmin),
      canWatch: Boolean(access.canWatch),
      canWrite: Boolean(access.canWrite),
      canAccessAdmin: Boolean(access.isAdmin),

      // Auth actions
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      sendPasswordReset,
      signOutUser,
      refreshAccess,

      // Permission guard helpers
      openAccessModal,
      closeAccessModal,
      requireWatch,
      requireWrite,
      requireAdmin,
    }),
    [
      currentUser,
      loading,
      isConfigured,
      updateVlcPath,
      updateDefaultPlayer,
      updateUserIdManually,
      authUser,
      authLoading,
      redirectPending,
      authError,
      clearAuthError,
      access,
      accessRecord,
      sessionSource,
      offlineVerified,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      sendPasswordReset,
      signOutUser,
      refreshAccess,
      openAccessModal,
      closeAccessModal,
      requireWatch,
      requireWrite,
      requireAdmin,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AccessRequiredModal
        modalState={accessModal}
        onClose={closeAccessModal}
        authUser={authUser}
        accessStatus={authUser ? access.status : 'guest'}
        onSignOut={signOutUser}
      />
    </AuthContext.Provider>
  );
}
