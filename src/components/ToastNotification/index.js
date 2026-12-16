import React, { useEffect, useState } from 'react';
import { Toast } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { closeNotification } from 'store/notification/actions';
import { BsCheckCircle, BsXCircle } from 'react-icons/bs';
import { getTranslate } from 'react-localize-redux';
import { blockPageWhileOffline } from 'utils/offline';

const ToastNotification = () => {
  const localize = useSelector((state) => state.localize);
  const translate = getTranslate(localize);
  const dispatch = useDispatch();
  const notification = useSelector((state) => state.notification);
  const { message: messageNode, title, messageParams } = notification;

  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const translateOr = (id, fallback) => translate(id, null, { onMissingTranslation: () => fallback });

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      dispatch(closeNotification());
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [dispatch]);

  // Nothing but this message can be used until the connection is back
  useEffect(() => (isOffline ? blockPageWhileOffline() : undefined), [isOffline]);

  // While offline, the toast stays visible with the offline message until the connection is back.
  const color = isOffline ? 'danger' : notification.color;

  return (
    <Toast
      onClose={() => { dispatch(closeNotification()); }}
      show={isOffline || notification.show}
      autohide={!isOffline}
      className={`type-${color}`}
    >
      <Toast.Header closeButton={!isOffline}>
        {
          color === 'success' &&
          <BsCheckCircle size={22} className="me-2" />
        }
        {
          color === 'danger' &&
          <BsXCircle size={22} className="me-2" />
        }
        <strong className="me-auto">
          {isOffline
            ? translateOr('toast_title.no_internet_connection', 'No internet connection')
            : typeof title === 'object' ? title : translate(title)}
        </strong>
      </Toast.Header>
      <Toast.Body>
        {isOffline && translateOr('error_message.no_internet_connection', 'You are offline. Please check and reconnect your internet connection.')}
        {!isOffline && (
          typeof messageNode === 'object'
            ? messageNode
            : translate(messageNode || 'error_message.server_error', messageParams)
        )}
      </Toast.Body>
    </Toast>
  );
};

export default ToastNotification;
