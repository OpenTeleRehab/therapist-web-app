import React from 'react';
import PropTypes from 'prop-types';
import { Button } from 'react-bootstrap';
import scssColors from 'scss/custom.scss';

// Counts come from the API or Rocket.Chat and may be missing; treat anything odd as 0.
export const toCount = (value) => Math.max(0, Math.round(Number(value) || 0));

export const formatCount = (count) => (count > 99 ? '99+' : String(count));

// Clickable icon + count badge in the patient list's notification column.
const NotificationButton = ({ icon: Icon, count, label, onClick }) => {
  const value = toCount(count);
  if (value === 0) {
    return null;
  }

  return (
    <Button className="text-decoration-none p-0 d-inline-flex align-items-center" variant="link" aria-label={label} onClick={onClick}>
      <Icon className="chat-icon me-1" size={20} color={scssColors.primary} aria-hidden="true"/>
      <sup aria-hidden="true">{formatCount(value)}</sup>
    </Button>
  );
};

NotificationButton.propTypes = {
  icon: PropTypes.elementType.isRequired,
  count: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  label: PropTypes.string.isRequired,
  onClick: PropTypes.func.isRequired
};

export default NotificationButton;
