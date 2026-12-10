import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import { VideoCallContextProvider } from '../../../../context/VideoCallContext';
import { CALL_STATUS } from '../../../../variables/rocketchat';
import PropTypes from 'prop-types';
import Room from './_Partials/Room';
import CallingScreen from './_Partials/CallingScreen';

const VideoCall = () => {
  const {
    callAccessToken,
    videoCall,
    showIncomingCall,
    showAcceptedCall
  } = useSelector(state => state.rocketchat);
  const [isVideoOn, setIsVideoOn] = useState(undefined);
  // The kind of call it started as. Unlike isVideoOn it doesn't follow the camera, and unlike videoCall.status it
  // outlasts the call being accepted.
  const [isVideoCall, setIsVideoCall] = useState(false);
  const [isAudioOn, setIsAudioOn] = useState(true);
  const [selectedTranscriptingLanguage, setSelectedTranscriptingLanguage] = useState('en-US');

  useEffect(() => {
    // Only a call that is starting sets these. Once it is in progress the user controls the camera, and a started
    // message then, such as an invitation from the call, must not switch it behind the call screen's back.
    if (callAccessToken) {
      return;
    }
    if (videoCall && videoCall.status === CALL_STATUS.AUDIO_STARTED) {
      setIsVideoOn(false);
      setIsVideoCall(false);
    }
    if (videoCall && videoCall.status === CALL_STATUS.VIDEO_STARTED) {
      setIsVideoOn(true);
      setIsVideoCall(true);
    }
    // callAccessToken is left out on purpose: it only gates this, and these are only set by a new started message.
    // There is no eslint-disable here because react-hooks/exhaustive-deps isn't enabled (see .eslintrc.json), and a
    // directive naming it fails lint with "Definition for rule ... was not found".
  }, [videoCall]);

  const showRoom = showAcceptedCall && callAccessToken;
  // Accepted, but still fetching the access token: the calling screen stays up instead of the page behind showing
  const showCalling = !showRoom && ((showIncomingCall && !callAccessToken) || showAcceptedCall);
  const isCallShown = !!(showRoom || showCalling);

  // The call is rendered outside #root, so making #root inert keeps the page behind from being clicked or focused
  useEffect(() => {
    if (!isCallShown) {
      return;
    }

    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    document.body.classList.add('in-call');

    return () => {
      root?.removeAttribute('inert');
      document.body.classList.remove('in-call');
    };
  }, [isCallShown]);

  return createPortal(
    <VideoCallContextProvider isVideoCall={isVideoCall}>
      {showCalling && (
        <div className="calling">
          <CallingScreen
            isConnecting={showAcceptedCall}
            isVideoOn={isVideoOn}
            isAudioOn={isAudioOn}
            setIsVideoOn={setIsVideoOn}
            setIsAudioOn={setIsAudioOn}
          />
        </div>
      )}

      {showRoom && (
        <div className="calling">
          <Room
            callAccessToken={callAccessToken}
            isVideoOn={isVideoOn}
            isVideoCall={isVideoCall}
            isAudioOn={isAudioOn}
            selectedTranscriptingLanguage={selectedTranscriptingLanguage}
            setIsVideoOn={setIsVideoOn}
            setIsAudioOn={setIsAudioOn}
            setSelectedTranscriptingLanguage={setSelectedTranscriptingLanguage}
          />
        </div>
      )}
    </VideoCallContextProvider>,
    document.body
  );
};

VideoCall.propTypes = {
  roomName: PropTypes.string,
  isVideoCall: PropTypes.bool,
  onUpdateMessage: PropTypes.func,
  indicator: PropTypes.object
};

export default VideoCall;
