"use client";

import { useEffect } from 'react';
import {
  isPushSupported,
  getNotificationPermission,
  registerDevicePushToken,
  getCurrentDeviceToken,
} from '../utils/notifications';
import { useAuth } from '../context/AuthContext';

/**
 * AutoPushPrompt.js
 *
 * Silently handles native browser push notification permission and device token
 * registration without displaying any in-app modal popup inside the web UI.
 */
export default function AutoPushPrompt() {
  const { currentUser, isApproved } = useAuth();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isApproved) return;
    if (!isPushSupported()) return;

    const currentPermission = getNotificationPermission();
    const existingToken = getCurrentDeviceToken();

    if (currentPermission === 'granted' && existingToken) {
      return;
    }

    if (currentPermission === 'granted' && !existingToken) {
      void registerDevicePushToken(currentUser?.uid);
      return;
    }

    if (currentPermission === 'denied') {
      return;
    }

    const initialTimer = setTimeout(async () => {
      try {
        if (Notification.permission === 'default') {
          const result = await Notification.requestPermission();
          if (result === 'granted') {
            await registerDevicePushToken(currentUser?.uid);
          }
        }
      } catch (_) {}
    }, 1500);

    const handleFirstGesture = async () => {
      if (Notification.permission === 'default' && !getCurrentDeviceToken()) {
        try {
          const res = await Notification.requestPermission();
          if (res === 'granted') {
            await registerDevicePushToken(currentUser?.uid);
          }
        } catch (_) {}
      }
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true });

    return () => {
      clearTimeout(initialTimer);
      window.removeEventListener('pointerdown', handleFirstGesture);
    };
  }, [currentUser?.uid, isApproved]);

  return null;
}

