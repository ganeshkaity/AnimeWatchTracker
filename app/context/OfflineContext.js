"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { db } from '../firebase';
import { fullSync, pullFromFirestore } from '../utils/syncEngine';
import { useAuth } from './AuthContext';

const OfflineContext = createContext({
  isOffline: false,
  isManualOffline: false,
  isSyncing: false,
  lastSyncedAt: null,
  setManualOffline: () => {},
  syncNow: async () => {},
});

export function useOffline() {
  return useContext(OfflineContext);
}

export function OfflineProvider({ children }) {
  const { canWrite } = useAuth();
  const [networkOnline, setNetworkOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isManualOffline, setIsManualOffline] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('watchanime_manual_offline') === 'true';
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const syncTimeoutRef = useRef(null);
  const canWriteRef = useRef(Boolean(canWrite));
  const liveReverifiedRef = useRef(false);
  const isSyncingRef = useRef(false);

  useEffect(() => {
    canWriteRef.current = Boolean(canWrite);
  }, [canWrite]);

  // Computed: effectively offline if either network is down or manual mode is on
  const isOffline = !networkOnline || isManualOffline;

  // Network event listeners
  useEffect(() => {
    const handleOnline = () => setNetworkOnline(true);
    const handleOffline = () => {
      liveReverifiedRef.current = false;
      setNetworkOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Persist manual offline preference and notify AuthContext
  const handleSetManualOffline = useCallback((val) => {
    const nextVal = Boolean(val);
    if (nextVal) {
      liveReverifiedRef.current = false;
    }
    setIsManualOffline(nextVal);
    if (typeof window !== 'undefined') {
      localStorage.setItem('watchanime_manual_offline', nextVal ? 'true' : 'false');
      window.dispatchEvent(
        new CustomEvent('watchanime_manual_offline_changed', {
          detail: { manualOffline: nextVal },
        })
      );
    }
  }, []);

  // Sync function (never pushes writes unless live auth re-verification confirmed canWrite)
  const syncNow = useCallback(async ({ forceCanWrite = null, readOnly = false } = {}) => {
    if (!networkOnline || isManualOffline) return;
    if (!db) return;
    if (isSyncingRef.current) return;

    const allowedWrite = !readOnly && (forceCanWrite !== null ? Boolean(forceCanWrite) : (liveReverifiedRef.current && canWriteRef.current));

    isSyncingRef.current = true;
    setIsSyncing(true);
    try {
      if (allowedWrite) {
        await fullSync(db);
      } else {
        // Guests / pending / unverified / read-only users only pull public catalog data and never push writes
        await pullFromFirestore(db);
      }
      setLastSyncedAt(new Date());
    } catch (err) {
      console.error('Sync error:', err);
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [networkOnline, isManualOffline]);

  // Wait for live auth re-verification before flushing queued dirty writes on reconnect
  useEffect(() => {
    if (!networkOnline || isManualOffline) {
      liveReverifiedRef.current = false;
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }
      return undefined;
    }

    const handleAuthReverified = (e) => {
      liveReverifiedRef.current = true;
      const verifiedCanWrite = Boolean(e?.detail?.canWrite);
      canWriteRef.current = verifiedCanWrite;
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }
      void syncNow({ forceCanWrite: verifiedCanWrite, readOnly: !verifiedCanWrite });
    };

    window.addEventListener('gs_auth_reverified', handleAuthReverified);

    // Safe read-only fallback if no Firebase re-verification event fires within 3s (e.g. guests)
    syncTimeoutRef.current = setTimeout(() => {
      if (!liveReverifiedRef.current) {
        void syncNow({ readOnly: true });
      }
    }, 3000);

    return () => {
      window.removeEventListener('gs_auth_reverified', handleAuthReverified);
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }
    };
  }, [networkOnline, isManualOffline, syncNow]);

  const value = {
    isOffline,
    isManualOffline,
    isSyncing,
    lastSyncedAt,
    setManualOffline: handleSetManualOffline,
    syncNow: () => syncNow(),
  };

  return (
    <OfflineContext.Provider value={value}>
      {children}
    </OfflineContext.Provider>
  );
}
