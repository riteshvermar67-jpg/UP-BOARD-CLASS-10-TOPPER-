import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging';
import { app } from '../firebase.ts';

export interface FcmSupportStatus {
  supported: boolean;
  configured: boolean;
  permission: NotificationPermission | 'unsupported';
  reason?: 'browser_unsupported' | 'sw_unsupported' | 'missing_vapid_key' | 'permission_denied';
}

export function getVapidKey(): string {
  const raw = (import.meta.env as Record<string, unknown>).VITE_FIREBASE_VAPID_KEY;
  return typeof raw === 'string' ? raw.trim() : '';
}

export async function inspectFcmCapability(): Promise<FcmSupportStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      supported: false,
      configured: Boolean(getVapidKey()),
      permission: 'unsupported',
      reason: 'browser_unsupported',
    };
  }
  if (!('serviceWorker' in navigator)) {
    return {
      supported: false,
      configured: Boolean(getVapidKey()),
      permission: Notification.permission,
      reason: 'sw_unsupported',
    };
  }
  const fcmSupported = await isSupported().catch(() => false);
  const vapidKey = getVapidKey();
  if (!fcmSupported) {
    return {
      supported: false,
      configured: Boolean(vapidKey),
      permission: Notification.permission,
      reason: 'browser_unsupported',
    };
  }
  if (!vapidKey) {
    return {
      supported: true,
      configured: false,
      permission: Notification.permission,
      reason: 'missing_vapid_key',
    };
  }
  if (Notification.permission === 'denied') {
    return {
      supported: true,
      configured: true,
      permission: 'denied',
      reason: 'permission_denied',
    };
  }
  return {
    supported: true,
    configured: true,
    permission: Notification.permission,
  };
}

export async function registerStudentFcmPush(): Promise<{
  ok: boolean;
  token?: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const cap = await inspectFcmCapability();
  if (!cap.supported) {
    return {
      ok: false,
      errorCode: cap.reason || 'browser_unsupported',
      errorMessage: 'यह ब्राउज़र या एम्बेडेड व्यू पुश नोटिफिकेशन को सपोर्ट नहीं करता। इन-ऐप नोटिफिकेशन बेल सक्रिय है।',
    };
  }
  if (!cap.configured) {
    return {
      ok: false,
      errorCode: 'missing_vapid_key',
      errorMessage: 'Firebase Web Push VAPID कुंजी (VITE_FIREBASE_VAPID_KEY) कॉन्फ़िगर नहीं है। इन-ऐप नोटिफिकेशन और Firestore सिंक पूरी तरह सक्रिय हैं।',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      errorCode: 'permission_denied',
      errorMessage: 'ब्राउज़र नोटिफिकेशन अनुमति अस्वीकृत या बंद है। ब्राउज़र सेटिंग्स से अनुमति चालू करें।',
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/firebase-cloud-messaging-push-scope',
    });
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: getVapidKey(),
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return {
        ok: false,
        errorCode: 'empty_token',
        errorMessage: 'FCM डिवाइस टोकन प्राप्त नहीं हो सका।',
      };
    }
    return { ok: true, token };
  } catch (err) {
    return {
      ok: false,
      errorCode: 'fcm_init_failed',
      errorMessage: err instanceof Error ? err.message : 'FCM registration failed.',
    };
  }
}

export async function subscribeForegroundFcmMessages(
  onPayload: (payload: MessagePayload) => void
): Promise<(() => void) | null> {
  const supported = await isSupported().catch(() => false);
  if (!supported || !getVapidKey()) return null;
  try {
    const messaging = getMessaging(app);
    return onMessage(messaging, onPayload);
  } catch {
    return null;
  }
}
