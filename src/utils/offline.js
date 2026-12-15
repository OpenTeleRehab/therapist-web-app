import axios from 'axios';

// Rejects requests before they are sent while the browser is offline.
// The error is a cancel (so `isCancel` and the 'canceled' message checks skip it)
// and carries `response.data` like a failed API response, since services read `e.response.data`.
const rejectWhenOffline = (config) => {
  if (!navigator.onLine) {
    const error = new axios.CanceledError(undefined, undefined, config);
    error.response = { data: { success: false, message: error.message } };
    return Promise.reject(error);
  }
  return config;
};

export const blockRequestsWhenOffline = (instance) => {
  instance.interceptors.request.use(rejectWhenOffline);
  return instance;
};
