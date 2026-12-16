import { initializeApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import axios from 'utils/axios';

const FIREBASE_CONFIG = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID
};
const VAPID_KEY = process.env.REACT_APP_FIREBASE_VAPID_KEY;

// This browser's id among the user's devices, which the service keeps one token for
const DEVICE_ID_KEY = 'push_device_id';

// The messages `public/firebase-messaging-sw.js` posts to the tabs
const PUSH_MESSAGE_TYPE = 'push';
const OPEN_MESSAGE_TYPE = 'open';
export const APPOINTMENT_EVENT = 'appointment';
export const TRANSFER_EVENT = 'transfer';
export const REFERRAL_ASSIGNMENT_EVENT = 'referral_assignment';
export const ACTIVITY_COMPLETION_EVENT = 'activity_completion';

let messagingPromise;

// Null when the env doesn't configure Firebase or the browser can't receive pushes
const loadMessaging = () => {
  if (!messagingPromise) {
    const isConfigured = Object.values(FIREBASE_CONFIG).every(Boolean) && !!VAPID_KEY;

    messagingPromise = (isConfigured ? isSupported() : Promise.resolve(false))
      .then(supported => supported ? getMessaging(initializeApp(FIREBASE_CONFIG)) : null)
      .catch(() => null);
  }

  return messagingPromise;
};

const getDeviceId = () => {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);

  if (!deviceId) {
    deviceId = `web-${crypto.randomUUID()}`;
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }

  return deviceId;
};

// Asks for the permission, then sends this browser's token to the therapist service, which pushes to it
export const registerPushNotifications = async () => {
  const messaging = await loadMessaging();

  if (!messaging || await Notification.requestPermission() !== 'granted') {
    return;
  }

  try {
    const token = await getToken(messaging, { vapidKey: VAPID_KEY });

    await axios.post('/auth/create-firebase-token', { firebase_token: token, device_id: getDeviceId() });
  } catch (e) {
    console.error('Push notification registration failed', e);
  }
};

// On logout: the token stops working, so the next user of this browser doesn't get the pushes. Their own login
// registers a new one.
export const unregisterPushNotifications = async () => {
  const messaging = await loadMessaging();

  if (messaging && Notification.permission === 'granted') {
    await deleteToken(messaging).catch(() => {});
  }
};

// Calls `onPush` with the data of each push the service worker received; returns the unsubscribe function
export const listenToPushNotifications = (onPush) => {
  if (!('serviceWorker' in navigator)) {
    return () => {};
  }

  const listener = (event) => {
    if (event.data?.type === PUSH_MESSAGE_TYPE) {
      onPush(event.data.data);
    } else if (event.data?.type === OPEN_MESSAGE_TYPE && window.location.pathname + window.location.search !== event.data.path) {
      window.location.assign(event.data.path);
    }
  };

  navigator.serviceWorker.addEventListener('message', listener);
  // The worker controls no page, so its messages wait in a queue until this starts them
  navigator.serviceWorker.startMessages();

  return () => navigator.serviceWorker.removeEventListener('message', listener);
};
