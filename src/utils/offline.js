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

export const blockPageWhileOffline = () => {
  const blocked = new Set();
  const block = (element) => {
    if (element !== backdrop && !element.inert) {
      element.inert = true;
      blocked.add(element);
    }
  };

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop show';
  backdrop.style.setProperty('z-index', '1075', 'important');

  [...document.body.children].forEach(block);
  document.body.appendChild(backdrop);

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => mutation.addedNodes.forEach((node) => node instanceof HTMLElement && block(node)));
  });
  observer.observe(document.body, { childList: true });

  return () => {
    observer.disconnect();
    backdrop.remove();
    blocked.forEach((element) => { element.inert = false; });
  };
};
