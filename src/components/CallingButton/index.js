import React, { useRef } from 'react';
import { isSupported } from 'twilio-video';
import PropTypes from 'prop-types';
import { Button, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { Translate } from 'react-localize-redux';
import { VscWarning } from 'react-icons/vsc';
import useMediaDeviceStatus, { DEVICE_STATUS } from './useMediaDeviceStatus';

const DEVICE_WARNINGS = {
  [DEVICE_STATUS.UNAVAILABLE]: 'error_message.video_call.unsupported_device',
  [DEVICE_STATUS.NEEDS_PERMISSION]: 'error_message.video_call.permission_denied',
  [DEVICE_STATUS.DENIED]: 'error_message.video_call.permission_denied'
};

// Clicking can't succeed in these states. NEEDS_PERMISSION stays clickable: the click asks for access again.
const DISABLED_STATUSES = [DEVICE_STATUS.CHECKING, DEVICE_STATUS.UNAVAILABLE, DEVICE_STATUS.DENIED];

// navigator.mediaDevices is undefined outside secure contexts (non-localhost HTTP) and in some old browsers or webviews.
const hasMediaDevices = () => typeof navigator.mediaDevices?.getUserMedia === 'function';

const CallingButton = ({ isVideo = false, disabled = false, onClick, children, ...props }) => {
  const isSupportedBrowser = isSupported && hasMediaDevices();
  const { status, verifyAccess } = useMediaDeviceStatus(isVideo, isSupportedBrowser);
  const isVerifying = useRef(false);

  // Starting a call tells the other side straight away, so check the media first: a call that then fails to open it
  // would ring them for nothing.
  const handleClick = async (event) => {
    // A second click while the first is being checked would start the call twice.
    if (isVerifying.current) {
      return;
    }
    isVerifying.current = true;
    try {
      if (await verifyAccess() === DEVICE_STATUS.AVAILABLE) {
        onClick?.(event);
      }
    } finally {
      isVerifying.current = false;
    }
  };

  const warning = isSupportedBrowser ? DEVICE_WARNINGS[status] : 'error_message.video_call.unsupported_browser';
  const isDisabled = disabled || !isSupportedBrowser || DISABLED_STATUSES.includes(status);
  const callingBtn = (
    <Button {...props} disabled={isDisabled} onClick={handleClick}>
      {children}
    </Button>
  );

  if (!warning) {
    return callingBtn;
  }

  return (
    <OverlayTrigger overlay={<Tooltip><Translate id={warning} /></Tooltip>}>
      {/* A disabled button can't take focus, so the wrapper does, letting keyboard users open the tooltip. */}
      <span className="d-inline-block btn-with-warning" tabIndex={isDisabled ? 0 : undefined}>
        {callingBtn}
        <span className="badge rounded-pill bg-warning">
          <VscWarning size={10} aria-hidden="true" />
          <span className="visually-hidden"><Translate id={warning} /></span>
        </span>
      </span>
    </OverlayTrigger>
  );
};

CallingButton.propTypes = {
  isVideo: PropTypes.bool,
  disabled: PropTypes.bool,
  onClick: PropTypes.func,
  children: PropTypes.node
};

export default CallingButton;
