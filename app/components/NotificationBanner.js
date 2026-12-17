"use client";

import { useEffect } from 'react';
import { setupForegroundMessageListener, getNotificationPreferences } from '../utils/notifications';

async function showNativeSystemNotification(payload) {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  const title =
    payload?.notification?.title ||
    payload?.data?.title ||
    'New GaneshSpace Alert';
  const body =
    payload?.notification?.body ||
    payload?.data?.body ||
    payload?.data?.message ||
    '';
  const url =
    payload?.data?.url ||
    payload?.notification?.click_action ||
    payload?.fcmOptions?.link ||
    '/';
  const icon = payload?.notification?.icon || payload?.data?.icon || '/icons/icon-192x192.png';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon,
          badge: '/icons/icon-96x96.png',
          data: { url },
        });
        return;
      }
    }
  } catch (_) {}

  try {
    const notif = new Notification(title, { body, icon });
    if (url) {
      notif.onclick = () => {
        window.focus();
        window.location.href = url;
      };
    }
  } catch (_) {}
}

/**
 * NotificationBanner.js
 *
 * Routes foreground push notifications directly to native OS/browser
 * notifications without rendering any in-app popup or toast inside the page.
 */
export default function NotificationBanner() {
  useEffect(() => {
    let unsubscribe = () => {};

    setupForegroundMessageListener((payload) => {
      const prefs = getNotificationPreferences();
      if (!prefs.enabled) return;

      void showNativeSystemNotification(payload);

      if (prefs.sound && typeof window !== 'undefined' && window.AudioContext) {
        try {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587.33, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
          osc.start();
          osc.stop(ctx.currentTime + 0.3);
        } catch (_) {}
      }
    }).then((unsub) => {
      unsubscribe = unsub;
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  return null;
}

