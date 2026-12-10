import React, { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useVideoCallContext } from '../../../../../context/VideoCallContext';
import { mutation } from '../../../../../store/rocketchat/mutations';
import PropTypes from 'prop-types';
import Spinner from 'react-bootstrap/Spinner';
import useTranslate from '../../../../../hooks/useTranslate';
import CallingControls from './CallingControls';

const CallingScreen = ({ isConnecting, isVideoOn, setIsVideoOn, isAudioOn, setIsAudioOn }) => {
  const translate = useTranslate();
  const dispatch = useDispatch();
  const callTimeout = useRef(null);
  const { authUserId, videoCall, selectedRoom } = useSelector(state => state.rocketchat);
  // missedMsg follows the kind of call it started as, which videoCall.status stops saying once it moves on from started.
  const { handleUpdateMessage, missedMsg } = useVideoCallContext();

  useEffect(() => {
    // An accepted call is no longer missed
    if (isConnecting) {
      return;
    }

    callTimeout.current = setTimeout(() => {
      // The call message this user sent never came back, so there is no call to mark missed. Close the screen rather
      // than leave it up for good.
      if (!videoCall) {
        dispatch(mutation.showIncomingCallSuccess(false));
        dispatch(mutation.setHasStartedCallSuccess(false));
        return;
      }

      handleUpdateMessage(videoCall._id, videoCall.rid, missedMsg);
    }, 60000);

    return () => {
      clearTimeout(callTimeout.current);
    };
  }, [videoCall, isConnecting]);

  return (
    <div className="incoming d-flex flex-column">
      <div className="incoming-participant text-center d-flex justify-content-center align-items-end h-50">
        <div className="incoming-participant-info">
          {videoCall && videoCall.u._id === authUserId ? (
            <h2>{selectedRoom?.name}</h2>
          ) : (
            <h2>{videoCall?.u?.name}</h2>
          )}
          {isConnecting ? (
            <Spinner animation="border" variant="light" role="status" />
          ) : (
            <p>{translate('video_call_starting')}</p>
          )}
        </div>
      </div>

      <CallingControls
        isConnecting={isConnecting}
        isVideoOn={isVideoOn}
        isAudioOn={isAudioOn}
        setIsVideoOn={setIsVideoOn}
        setIsAudioOn={setIsAudioOn}
      />
    </div>
  );
};

CallingScreen.propTypes = {
  isConnecting: PropTypes.bool,
  isVideoOn: PropTypes.bool,
  isAudioOn: PropTypes.bool,
  setIsVideoOn: PropTypes.func,
  setIsAudioOn: PropTypes.func
};

export default CallingScreen;
