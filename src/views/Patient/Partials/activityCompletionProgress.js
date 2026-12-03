import React from 'react';
import PropTypes from 'prop-types';
import { ProgressBar } from 'react-bootstrap';

export const getCompletionVariant = (percent) => {
  if (percent >= 80) {
    return 'success';
  }
  if (percent >= 50) {
    return 'warning';
  }
  return 'danger';
};

const ActivityCompletionProgress = ({ percent, translate }) => {
  const value = Math.min(100, Math.max(0, Math.round(Number(percent) || 0)));
  const label = `${translate('common.completed_activities')}: ${value}%`;

  return (
    <div className="activity-completion-progress d-flex align-items-center">
      <ProgressBar className="activity-completion-progress-bar">
        <ProgressBar now={value} variant={getCompletionVariant(value)} aria-label={label}/>
      </ProgressBar>
      <small className="activity-completion-progress-value ms-1">{value}%</small>
    </div>
  );
};

ActivityCompletionProgress.propTypes = {
  percent: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  translate: PropTypes.func.isRequired
};

export default ActivityCompletionProgress;
