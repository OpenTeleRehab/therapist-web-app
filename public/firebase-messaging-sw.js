/* eslint-disable no-restricted-globals */
// Shows the pushes the therapist service sends to this browser (registered by `utils/pushNotifications`) and tells the
// open tabs, so they reload what changed. Firebase registers this file under its own scope, which
// `serviceWorker.unregister()` in `index.js` doesn't reach.
const APPOINTMENT_EVENT = 'appointment';
const APPOINTMENT_PATH = '/appointment';
// The pages the other pushes open (`ROUTES.PATIENT_TRANSFER`, `ROUTES.PATIENT_REFERRAL`)
const PATHS = {
  transfer: '/patient?tab=transfer',
  referral_assignment: '/patient?tab=referral'
};
// A patient completed activities: no notification while a tab is visible, which refreshes its patient list
const ACTIVITY_COMPLETION_EVENT = 'activity_completion';
const PATIENT_PATH = '/patient';
// The messages to the tabs (`utils/pushNotifications`)
const PUSH_MESSAGE_TYPE = 'push';
const OPEN_MESSAGE_TYPE = 'open';

// UTC: `YYYY-MM-DD HH:mm:ss` from the therapist service, ISO 8601 (`2026-11-03T09:36:00.000000Z`) from the patient
// service
const formatUtc = (value) => {
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);

  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

const notificationFor = (payload) => {
  const data = payload.data || {};

  if (data.event_type === APPOINTMENT_EVENT) {
    const start = data.start_date ? formatUtc(data.start_date) : '';
    const end = data.end_date ? formatUtc(data.end_date) : '';

    return {
      title: data.title || '',
      body: start && end ? `${start} - ${end}` : start,
      path: APPOINTMENT_PATH
    };
  }

  // Chat, transfer and referral pushes carry their own text; a push must show something, or the browser shows a
  // generic notice
  if (payload.notification && payload.notification.title) {
    return { title: payload.notification.title, body: payload.notification.body || '', path: PATHS[data.event_type] || '/' };
  }

  return null;
};

const postToTabs = (clients, data) => {
  clients.forEach((client) => client.postMessage({ type: PUSH_MESSAGE_TYPE, data }));
};

// Patients may complete many activities a day: the tabs refresh quietly, and without one in sight a notification per
// patient replaces that patient's previous one (`tag`)
const handleActivityCompletion = (data) => self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  .then((clients) => {
    postToTabs(clients, data);

    if (clients.some((client) => client.visibilityState === 'visible')) {
      return undefined;
    }

    return self.registration.showNotification(data.title || '', {
      body: data.body || '',
      icon: '/logo192.png',
      tag: `${ACTIVITY_COMPLETION_EVENT}-${data.patient_id}`,
      data: { path: PATIENT_PATH }
    });
  });

self.addEventListener('push', (event) => {
  let payload;

  try {
    payload = event.data ? event.data.json() : null;
  } catch (e) {
    payload = null;
  }

  if (payload && payload.data && payload.data.event_type === ACTIVITY_COMPLETION_EVENT) {
    event.waitUntil(handleActivityCompletion(payload.data));

    return;
  }

  const notification = payload && notificationFor(payload);

  if (!notification) {
    return;
  }

  event.waitUntil(Promise.all([
    self.registration.showNotification(notification.title, {
      body: notification.body,
      icon: '/logo192.png',
      data: { path: notification.path }
    }),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => postToTabs(clients, payload.data || {}))
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const path = (event.notification.data && event.notification.data.path) || '/';

  // This worker's scope controls no page, so it can't navigate a tab itself: the focused tab opens the path
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const client = clients.find((item) => new URL(item.url).origin === self.location.origin);

    if (client) {
      client.postMessage({ type: OPEN_MESSAGE_TYPE, path });

      return client.focus();
    }

    return self.clients.openWindow(path);
  }));
});
