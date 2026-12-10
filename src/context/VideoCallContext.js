import React, { createContext, useEffect, useContext, useState } from 'react';
import PropTypes from 'prop-types';
import { getTranslate } from 'react-localize-redux';
import { useDispatch, useSelector } from 'react-redux';
import { sendNewMessage, updateMessage } from '../utils/rocketchat';
import { showErrorNotification } from '../store/notification/actions';
import { getCallAccessToken, sendPodcastNotification } from '../store/rocketchat/actions';
import { CALL_STATUS } from '../variables/rocketchat';
import { mutation } from '../store/rocketchat/mutations';
import { generateHash } from '../utils/general';
import RocketchatContext from './RocketchatContext';
import AppContext from './AppContext';
import _ from 'lodash';

const VideoCallContext = createContext(null);

export const useVideoCallContext = () => useContext(VideoCallContext);

// isVideoCall: the kind of call it started as. videoCall.status can't tell once the call is accepted, as it is then
// ACCEPTED.
export const VideoCallContextProvider = ({ isVideoCall = false, children }) => {
  const dispatch = useDispatch();
  const chatSocket = useContext(RocketchatContext);
  const localize = useSelector((state) => state.localize);
  const { profile } = useSelector(state => state.auth);
  const translate = getTranslate(localize);
  const { idleTimer } = useContext(AppContext);
  const {
    authUserId,
    callAccessToken,
    chatRooms,
    videoCall,
    hasStartedCall,
    hasAcceptedCall
  } = useSelector(state => state.rocketchat);
  const [hasParticipantInviting, setHasParticipantInviting] = useState(false);
  const [room, setRoom] = useState(undefined);
  const [participants, setParticipants] = useState([]);
  const [invitingParticipants, setInvitingParticipants] = useState([]);
  const endedMsg = isVideoCall ? CALL_STATUS.VIDEO_ENDED : CALL_STATUS.AUDIO_ENDED;
  const missedMsg = isVideoCall ? CALL_STATUS.VIDEO_MISSED : CALL_STATUS.AUDIO_MISSED;

  useEffect(() => {
    if (room) {
      idleTimer.pause();
    } else {
      idleTimer.reset();
    }
  }, [room]);

  useEffect(() => {
    if (_.isEmpty(videoCall)) {
      dispatch(mutation.showIncomingCallSuccess(false));
      dispatch(mutation.showAcceptedCallSuccess(false));

      dispatch(mutation.setHasStartedCallSuccess(false));
      dispatch(mutation.setHasAcceptedCallSuccess(false));
    }
  }, [videoCall]);

  useEffect(() => {
    // Call started listener
    if (videoCall && [CALL_STATUS.AUDIO_STARTED, CALL_STATUS.VIDEO_STARTED].includes(videoCall.status)) {
      if (videoCall.u._id !== authUserId && !hasStartedCall && !hasAcceptedCall) {
        dispatch(mutation.showIncomingCallSuccess(true));
      }
    }

    // Call missed listener
    if (videoCall && [CALL_STATUS.AUDIO_MISSED, CALL_STATUS.VIDEO_MISSED].includes(videoCall.status)) {
      if (callAccessToken === undefined) {
        dispatch(mutation.removeVideoCallSuccess());
      }

      if (callAccessToken && !hasParticipantInviting && participants.length === 0) {
        dispatch(mutation.getCallAccessTokenSuccess(undefined));
        dispatch(mutation.removeVideoCallSuccess());
      }
    }

    // Call accepted listener
    if (videoCall && videoCall.status === CALL_STATUS.ACCEPTED && callAccessToken === undefined) {
      if (hasStartedCall || hasAcceptedCall) {
        // Get call access token. Without one the call can't go on: end it, rather than leave the connecting screen up.
        const endCall = () => handleUpdateMessage(videoCall._id, videoCall.rid, endedMsg);
        dispatch(getCallAccessToken(videoCall.u._id))
          .then(success => !success && endCall())
          .catch(endCall);

        // Hide incoming call
        dispatch(mutation.showIncomingCallSuccess(false));

        // Show accepted call
        dispatch(mutation.showAcceptedCallSuccess(true));
      } else {
        // Remove video call
        dispatch(mutation.removeVideoCallSuccess());
      }
    }

    // Call busy listener
    if (videoCall && videoCall.status === CALL_STATUS.BUSY && callAccessToken === undefined) {
      dispatch(mutation.removeVideoCallSuccess());
      dispatch(showErrorNotification(translate('toast_title.jitsi_call_busy'), translate('error_message.jitsi_call_busy')));
    }

    // Call ended listener
    if (videoCall && [CALL_STATUS.AUDIO_ENDED, CALL_STATUS.VIDEO_ENDED].includes(videoCall.status)) {
      if (callAccessToken) {
        if (hasAcceptedCall || (hasStartedCall && participants.length === 0)) {
          if (room) {
            // Stop and unpublish camera tracking
            room.localParticipant?.videoTracks?.forEach(function (publication) {
              publication.unpublish();
              publication.track.stop();
              publication.track.detach();
            });

            // Disconnect from room
            room.disconnect();
          } else {
            setTimeout(() => {
              // Remove call access token
              dispatch(mutation.getCallAccessTokenSuccess(undefined));

              // Remove video call
              dispatch(mutation.removeVideoCallSuccess());
            }, 3000);
          }
        }
      } else {
        // Remove video call
        dispatch(mutation.removeVideoCallSuccess());
      }
    }
  }, [room, videoCall, participants, hasParticipantInviting]);

  // Returns whether the message was sent. The notification waits until the server has the message: otherwise it would
  // ring someone for a call message that doesn't exist. onFailed runs if a sent message is then refused, or its
  // connection closes before the server answers.
  const handleSendMessage = (_id, rid, identity, msg, onFailed) => {
    const newMessage = { _id, rid, msg };

    return sendNewMessage(chatSocket, newMessage, () => handlePodcastNotification(_id, rid, identity, msg), onFailed);
  };

  const handleUpdateMessage = (_id, rid, msg) => {
    updateMessage(chatSocket, { _id, rid, msg }, profile.id);
  };

  const handlePodcastNotification = (_id, rid, identity, msg) => {
    const title = profile.last_name + ' ' + profile.first_name;
    const notification = {
      _id,
      rid,
      identity,
      title,
      body: msg,
      translatable: false
    };
    dispatch(sendPodcastNotification(notification));
  };

  const handleAcceptCall = () => {
    // Send accepted call message
    handleUpdateMessage(videoCall._id, videoCall.rid, CALL_STATUS.ACCEPTED);

    // Send accepted call notification
    handlePodcastNotification(videoCall._id, videoCall.rid, profile.identity, CALL_STATUS.ACCEPTED);

    // Hide incoming call
    dispatch(mutation.showIncomingCallSuccess(false));

    // Show accepted call
    dispatch(mutation.showAcceptedCallSuccess(true));

    // Set has accepted call
    dispatch(mutation.setHasAcceptedCallSuccess(true));
  };

  const handleDeclineCall = () => {
    if (room?.name === authUserId) {
      const msg = endedMsg;

      if (participants.length) {
        participants.forEach(participant => {
          const chatRoom = chatRooms.find(item => participant.identity.includes(item.u.username + '###'));
          if (chatRoom) {
            const _id = generateHash();
            const rid = chatRoom.rid;
            // Notifications are addressed by username; the room's name is the person's display name.
            const identity = chatRoom.u.username;

            handleSendMessage(_id, rid, identity, msg);
          }
        });
      } else {
        const _id = videoCall._id;
        const rid = videoCall.rid;

        handleUpdateMessage(_id, rid, msg);
      }

      if (invitingParticipants.length) {
        invitingParticipants.forEach(participant => {
          // Missed as the kind of call the invitation rang for.
          const msg = participant.missedMsg ?? missedMsg;

          // Send missed call chat message to inviting participant
          handleUpdateMessage(participant._id, participant.rid, msg);

          // Send missed call notification to inviting participant
          handlePodcastNotification(participant._id, participant.rid, participant.u.username, msg);
        });
      }

      // Reset room
      setRoom(undefined);
    } else {
      const _id = videoCall._id;
      const rid = videoCall.rid;

      if (callAccessToken) {
        const msg = endedMsg;

        // Send ended call chat message
        handleUpdateMessage(_id, rid, msg);
      } else {
        const chatRoom = chatRooms.find(cr => cr.rid === videoCall.rid);
        const msg = missedMsg;

        // Send missed call chat message
        handleUpdateMessage(_id, rid, msg);

        // Send missed call notification; skip it if the callee's chat room is not loaded, as there is no one to address.
        const identity = hasStartedCall ? chatRoom?.u.username : profile.identity;
        if (identity) {
          handlePodcastNotification(_id, rid, identity, msg);
        }
      }
    }

    // Stop and unpublish camera tracking
    room?.localParticipant?.videoTracks?.forEach(function (publication) {
      publication.unpublish();
      publication.track.stop();
      publication.track.detach();
    });

    // Disconnect from room
    room?.disconnect();
  };

  const handleAddParticipants = (items) => {
    setParticipants(items);
  };

  const handleAddInvitingParticipants = (items) => {
    setInvitingParticipants(items);
  };

  const handleAddRoom = (item) => {
    setRoom(item);
  };

  const toggleInvitation = (value) => {
    setHasParticipantInviting(value);
  };

  return (
    <VideoCallContext.Provider value={{
      handleSendMessage,
      handleUpdateMessage,
      handleAcceptCall,
      handleDeclineCall,
      handleAddParticipants,
      handleAddInvitingParticipants,
      handleAddRoom,
      toggleInvitation,
      missedMsg
    }}>
      {children}
    </VideoCallContext.Provider>
  );
};

VideoCallContextProvider.propTypes = {
  isVideoCall: PropTypes.bool,
  children: PropTypes.node
};
