import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { FaUserCircle } from 'react-icons/fa';
import { IoCloudOfflineOutline, IoMicOff } from 'react-icons/io5';
import { getParticipantName } from '../../../../../utils/general';

const Participant = ({ participant, isMain, isReconnecting, duration }) => {
  const [videoTracks, setVideoTracks] = useState([]);
  const [audioTracks, setAudioTracks] = useState([]);

  const videoRef = useRef();
  const audioRef = useRef();

  const trackpubsToTracks = (trackMap) =>
    Array.from(trackMap.values())
      .map((publication) => publication.track)
      .filter((track) => track !== null);

  useEffect(() => {
    setVideoTracks(trackpubsToTracks(participant.videoTracks));
    setAudioTracks(trackpubsToTracks(participant.audioTracks));

    const trackSubscribed = (track) => {
      if (track.kind === 'video') {
        setVideoTracks(() => [track]);
      } else if (track.kind === 'audio') {
        setAudioTracks(() => [track]);
      }
    };

    const trackUnsubscribed = (track) => {
      if (track.kind === 'video') {
        setVideoTracks([]);
      } else if (track.kind === 'audio') {
        setAudioTracks([]);
      }
    };

    const trackEnabled = ({ track }) => {
      if (track.kind === 'video') {
        setVideoTracks(() => [track]);
      } else if (track.kind === 'audio') {
        setAudioTracks(() => [track]);
      }
    };

    const trackDisabled = ({ track }) => {
      if (track.kind === 'video') {
        setVideoTracks([]);
      } else if (track.kind === 'audio') {
        setAudioTracks([]);
      }
    };

    participant.on('trackSubscribed', trackSubscribed);
    participant.on('trackUnsubscribed', trackUnsubscribed);
    participant.on('trackEnabled', trackEnabled);
    participant.on('trackDisabled', trackDisabled);

    return () => {
      setVideoTracks([]);
      setAudioTracks([]);
      // Not removeAllListeners: the room listens to the participant too, e.g. to learn it disconnected
      participant.off('trackSubscribed', trackSubscribed);
      participant.off('trackUnsubscribed', trackUnsubscribed);
      participant.off('trackEnabled', trackEnabled);
      participant.off('trackDisabled', trackDisabled);
    };
  }, [participant]);

  useEffect(() => {
    const videoTrack = videoTracks[0];
    if (videoTrack) {
      videoTrack.attach(videoRef.current);
      return () => {
        videoTrack.detach();
      };
    }
  }, [videoTracks]);

  useEffect(() => {
    const audioTrack = audioTracks[0];
    if (audioTrack) {
      audioTrack.attach(audioRef.current);
      return () => {
        audioTrack.detach();
      };
    }
  }, [audioTracks]);

  const name = getParticipantName(participant);
  const showAvatar = isReconnecting || videoTracks.length === 0 || videoTracks[0].isEnabled === false;
  const isMuted = audioTracks.length === 0 || audioTracks[0].isEnabled === false;

  return (
    <div className={`remote-participant${isMain ? ' is-main' : ''}${isReconnecting ? ' is-offline' : ''}`}>
      {showAvatar && (
        <div className="participant-avatar">
          <FaUserCircle size={isMain ? 120 : 56} aria-hidden="true" />
        </div>
      )}
      <div className="participant-footer">
        {isReconnecting && (
          <IoCloudOfflineOutline className="participant-offline" size={16} aria-hidden="true" />
        )}
        <span className="participant-identity" title={name}>
          {name}
        </span>
        {isMuted && !isReconnecting && (
          <IoMicOff className="participant-muted" size={16} aria-hidden="true" />
        )}
        {duration && (
          <span className="call-duration">{duration}</span>
        )}
      </div>
      <video ref={videoRef} autoPlay />
      <audio ref={audioRef} autoPlay />
    </div>
  );
};

Participant.propTypes = {
  participant: PropTypes.object,
  isMain: PropTypes.bool,
  duration: PropTypes.string,
  isReconnecting: PropTypes.bool
};

export default Participant;
