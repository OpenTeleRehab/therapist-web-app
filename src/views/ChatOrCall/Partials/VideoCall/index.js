import React, { useState, useEffect } from 'react';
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

  return (
    <VideoCallContextProvider isVideoCall={isVideoCall}>
      {showIncomingCall && !callAccessToken && (
        <div className="calling">
          <CallingScreen
            isVideoOn={isVideoOn}
            isAudioOn={isAudioOn}
            setIsVideoOn={setIsVideoOn}
            setIsAudioOn={setIsAudioOn}
          />
        </div>
      )}

      {showAcceptedCall && callAccessToken && (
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
    </VideoCallContextProvider>
  );
};

VideoCall.propTypes = {
  roomName: PropTypes.string,
  isVideoCall: PropTypes.bool,
  onUpdateMessage: PropTypes.func,
  indicator: PropTypes.object
};

export default VideoCall;
