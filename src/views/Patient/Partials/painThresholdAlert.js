import React from 'react';
import PropTypes from 'prop-types';
import { TiWarning } from 'react-icons/ti';
import scssColors from 'scss/custom.scss';
import { formatCount, toCount } from './notificationButton';

// total_pain_threshold counts exercises over the patient's last 3 active days whose
// reported pain level is above the admin-configured pain threshold limit.
const PainThresholdAlert = ({ count, translate }) => {
  const value = toCount(count);
  if (value === 0) {
    return null;
  }

  const label = translate('patient.pain_threshold_alert', { count: value });

  return (
    <span className="btn btn-link text-decoration-none p-0 d-inline-flex align-items-center" role="img" aria-label={label}>
      <TiWarning className="chat-icon me-1" size={24} color={scssColors.orange} aria-hidden="true"/>
      <sup aria-hidden="true">{formatCount(value)}</sup>
    </span>
  );
};

PainThresholdAlert.propTypes = {
  count: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  translate: PropTypes.func.isRequired
};

export default PainThresholdAlert;
