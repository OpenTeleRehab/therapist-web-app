import React, { useEffect, useRef, useState } from 'react';
import { connect, createLocalVideoTrack, createLocalAudioTrack, LocalDataTrack } from 'twilio-video';
import { useDispatch, useSelector } from 'react-redux';
import { useVideoCallContext } from '../../../../../context/VideoCallContext';
import { mutation } from '../../../../../store/rocketchat/mutations';
import PropTypes from 'prop-types';
import { FaUserCircle } from 'react-icons/fa';
import { IoTimerOutline } from 'react-icons/io5';
import Participant from './Participant';
import CallingControls from './CallingControls';
import CallingScreen from './CallingScreen';
import LocalParticipant from './LocalParticipant';
import ParticipantInvitation from './ParticipantInvitation';
import { showErrorNotification } from '../../../../../store/notification/actions';
import { languages } from '../../../../../variables/webApiAvailableLanguages';
import Select from 'react-select';
import { getTranslate } from 'react-localize-redux';
import Spinner from 'react-bootstrap/Spinner';
import { formatCallDuration } from '../../../../../utils/general';

const Room = ({
  callAccessToken,
  isVideoOn,
  isVideoCall,
  isAudioOn,
  selectedTranscriptingLanguage,
  setIsVideoOn,
  setIsAudioOn,
  setSelectedTranscriptingLanguage
}) => {
  const dispatch = useDispatch();
  const isActive = useRef(true);
  const timerRef = useRef(null);
  const callStartRef = useRef(null);
  const aloneSinceRef = useRef(null);
  const hasHadParticipantRef = useRef(false);
  const { handleDeclineCall } = useVideoCallContext();
  const localize = useSelector((state) => state.localize);
  const { authUserId, videoCall, selectedRoom } = useSelector(state => state.rocketchat);
  const translate = getTranslate(localize);
  const { handleAddParticipants, handleAddRoom } = useVideoCallContext();
  const [room, setRoom] = useState();
  const [participants, setParticipants] = useState([]);
  // Twilio keeps reconnecting participants in the room
  const [reconnectingIdentities, setReconnectingIdentities] = useState([]);
  const [speechRecognitionAvailable, setSpeechRecognitionAvailable] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [firstJoinedAt, setFirstJoinedAt] = useState(null);
  // Seconds until the empty call ends, while the hint shows
  const [autoEndIn, setAutoEndIn] = useState(null);
  // The therapist's own connection dropped and Twilio is trying to get it back
  const [isReconnecting, setIsReconnecting] = useState(false);

  useEffect(() => {
    handleAddParticipants(participants);

    if (participants.length) {
      setFirstJoinedAt(joinedAt => joinedAt ?? Date.now());
    }
  }, [participants]);

  useEffect(() => {
    handleAddRoom(room);
  }, [room]);

  useEffect(() => {
    const participantConnected = participant => {
      setParticipants((prevParticipants) => [...prevParticipants, participant]);

      if (participant.state === 'reconnecting') {
        participantReconnecting(participant);
      }
    };

    const participantDisconnected = participant => {
      setParticipants((prevParticipants) => prevParticipants.filter(item => item.identity !== participant.identity));
      participantReconnected(participant);
    };

    const participantReconnecting = participant => {
      setReconnectingIdentities(prev => prev.includes(participant.identity) ? prev : [...prev, participant.identity]);
    };

    const participantReconnected = participant => {
      setReconnectingIdentities(prev => prev.filter(identity => identity !== participant.identity));
    };

    const disconnected = () => {
      // Remove call access token
      dispatch(mutation.getCallAccessTokenSuccess(undefined));

      // Remove video call
      dispatch(mutation.removeVideoCallSuccess());

      // Reset room
      handleAddRoom(undefined);
    };

    connect(callAccessToken, {
      name: videoCall.u._id,
      video: isVideoOn,
      audio: isAudioOn,
      networkQuality: { local: 3, remote: 3 }
    }).then(async (room) => {
      if (!isActive.current) {
        stopCallTimer();
        room.disconnect();
        return;
      }

      startCallTimer();

      setRoom(room);

      const dataTrack = new LocalDataTrack();
      await room.localParticipant.publishTrack(dataTrack);

      room.participants.forEach(participantConnected);

      room.on('participantConnected', participantConnected);
      room.on('participantDisconnected', participantDisconnected);
      room.on('participantReconnecting', participantReconnecting);
      room.on('participantReconnected', participantReconnected);
      room.on('reconnecting', () => setIsReconnecting(true));
      room.on('reconnected', () => setIsReconnecting(false));
      room.on('disconnected', disconnected);
    }).catch(error => {
      if ('code' in error) {
        // Handle connection error here.
        dispatch(showErrorNotification('Failed to join room', error.message));
      }
    });

    return () => {
      isActive.current = false;
      stopCallTimer();
      setRoom(currentRoom => {
        if (currentRoom && currentRoom.localParticipant.state === 'connected') {
          currentRoom.localParticipant.tracks.forEach(function (trackPublication) {
            trackPublication.track.stop();
          });
          currentRoom.disconnect();
          return null;
        } else {
          return currentRoom;
        }
      });
    };
  }, []);

  useEffect(() => {
    const hasConnectedParticipant = participants.some(item => !reconnectingIdentities.includes(item.identity));

    if (hasConnectedParticipant) {
      hasHadParticipantRef.current = true;
      aloneSinceRef.current = null;
      setAutoEndIn(null);
      return;
    }

    // Count from when the room emptied, not from the call start
    if (aloneSinceRef.current === null) {
      aloneSinceRef.current = callDuration;
    }
    const aloneDuration = callDuration - aloneSinceRef.current;

    // Once someone has left, wait as long as the patient app does
    const endAfter = hasHadParticipantRef.current ? 30 : 20;
    const showHint = !participants.length && (hasHadParticipantRef.current || aloneDuration >= 15);
    setAutoEndIn(showHint ? Math.max(0, endAfter - aloneDuration) : null);

    if (aloneDuration >= endAfter) {
      stopCallTimer();

      handleDeclineCall();
    }
  }, [callDuration, participants, reconnectingIdentities, room]);

  const startCallTimer = () => {
    callStartRef.current = Date.now();

    timerRef.current = setInterval(() => {
      const diff = Math.floor((Date.now() - callStartRef.current) / 1000);
      setCallDuration(diff);
    }, 1000);
  };

  const stopCallTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const toggleVideo = async () => {
    if (room === undefined) {
      return;
    }

    const toggleVideoOn = !isVideoOn;
    if (toggleVideoOn) {
      const videoTrack = await createLocalVideoTrack();
      await room.localParticipant.publishTrack(videoTrack);
    } else {
      room.localParticipant.videoTracks.forEach(publication => {
        publication.track.stop();
        room.localParticipant.unpublishTrack(publication.track);
      });
    }

    setIsVideoOn(toggleVideoOn);
  };

  const toggleAudio = async () => {
    if (room === undefined) {
      return;
    }

    const toggleAudioOn = !isAudioOn;
    if (toggleAudioOn) {
      const audioTrack = await createLocalAudioTrack();
      await room.localParticipant.publishTrack(audioTrack);
    } else {
      room.localParticipant.audioTracks.forEach(publication => {
        publication.track.stop();
        room.localParticipant.unpublishTrack(publication.track);
      });
    }

    setIsAudioOn(toggleAudioOn);
  };

  if (room) {
    const [mainParticipant, ...otherParticipants] = participants;
    const duration = firstJoinedAt === null
      ? undefined
      : formatCallDuration(Math.max(0, Math.floor((Date.now() - firstJoinedAt) / 1000)));

    return (
      <div className="room">
        {mainParticipant ? (
          <div className="remote-main">
            <Participant
              key={mainParticipant.identity}
              participant={mainParticipant}
              isMain
              isReconnecting={reconnectingIdentities.includes(mainParticipant.identity)}
              duration={duration}
            />
          </div>
        ) : (
          // Until someone joins, and after everyone left: who was called, as the calling screen shows
          <div className="remote-main">
            <div className="remote-participant is-main">
              <div className="participant-avatar">
                <FaUserCircle size={120} aria-hidden="true" />
              </div>
              <div className="participant-footer">
                <span className="participant-identity">
                  {videoCall?.u?._id === authUserId ? selectedRoom?.name : videoCall?.u?.name}
                </span>
                {duration && (
                  <span className="call-duration">{duration}</span>
                )}
              </div>
            </div>
          </div>
        )}
        <div className="transcript-language">
          <Select
            isDisabled={!speechRecognitionAvailable}
            classNamePrefix="filter"
            value={languages.filter(option => option.code === selectedTranscriptingLanguage)}
            getOptionLabel={option => option.name}
            getOptionValue={option => option.code}
            options={languages}
            onChange={(e) => setSelectedTranscriptingLanguage(e.code)}
            aria-label="Language"
          />
          {!speechRecognitionAvailable && (
            <p className="text-danger">
              {translate('common.transcript.not.available')}
            </p>
          )}
        </div>
        {isReconnecting && (
          <div className="reconnecting-hint" role="status">
            <Spinner animation="border" size="sm" aria-hidden="true" />
            <span>{translate('call_message.trying_to_reconnect')}</span>
          </div>
        )}
        {autoEndIn !== null && (
          <div className="end-call-hint">
            <IoTimerOutline className="end-call-hint-icon" size={22} aria-hidden="true" />
            <span role="status">{translate('chat_message.no_participants_auto_end_call')}</span>
            <span className="end-call-hint-countdown" aria-hidden="true">{autoEndIn}</span>
          </div>
        )}
        <div className="remote">
          {otherParticipants.map(participant => (
            <Participant
              key={participant.identity}
              participant={participant}
              isReconnecting={reconnectingIdentities.includes(participant.identity)}
            />
          ))}
        </div>
        <div className="local">
          <LocalParticipant
            isVideoOn={isVideoOn}
            isAudioOn={isAudioOn}
            participant={room.localParticipant}
            selectedTranscriptingLanguage={selectedTranscriptingLanguage}
            setSpeechRecognitionAvailable={setSpeechRecognitionAvailable}
          />
        </div>
        <ParticipantInvitation
          isVideoCall={isVideoCall}
          participants={participants}
          room={room}
        />
        <CallingControls
          isVideoOn={isVideoOn}
          isAudioOn={isAudioOn}
          setIsVideoOn={toggleVideo}
          setIsAudioOn={toggleAudio}
        />
      </div>
    );
  }

  // Until Twilio connects
  return (
    <CallingScreen
      isConnecting
      isVideoOn={isVideoOn}
      isAudioOn={isAudioOn}
      setIsVideoOn={toggleVideo}
      setIsAudioOn={toggleAudio}
    />
  );
};

Room.propTypes = {
  callAccessToken: PropTypes.string,
  isVideoOn: PropTypes.bool,
  isVideoCall: PropTypes.bool,
  isAudioOn: PropTypes.bool,
  selectedTranscriptingLanguage: PropTypes.string,
  setIsVideoOn: PropTypes.func,
  setIsAudioOn: PropTypes.func,
  setSelectedTranscriptingLanguage: PropTypes.func
};

export default Room;
