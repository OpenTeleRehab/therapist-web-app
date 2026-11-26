import React, { useEffect, useState } from 'react';
import { getTranslate } from 'react-localize-redux';
import { useDispatch, useSelector } from 'react-redux';
import { FaUserPlus } from 'react-icons/fa';
import { BiPhoneCall } from 'react-icons/bi';
import { Button, ListGroup, Tab, Tabs } from 'react-bootstrap';
import { CALL_STATUS } from '../../../../../variables/rocketchat';
import { useVideoCallContext } from '../../../../../context/VideoCallContext';
import { generateHash } from '../../../../../utils/general';
import Dialog from '../../../../../components/Dialog';
import { showErrorNotification } from '../../../../../store/notification/actions';
import { isPatientChatUser, isTherapistChatUser, isPhcWorkerChatUser } from '../../../../../utils/chat';
import _ from 'lodash';
import PropTypes from 'prop-types';

// How long an invitation rings before it counts as missed.
export const INVITATION_TIMEOUT_MS = 60 * 1000;

// isVideoCall: the kind of call it started as. Invitations ring for that, whether or not the camera is on now.
const ParticipantInvitation = ({
  isVideoCall,
  participants,
  room,
}) => {
  const dispatch = useDispatch();
  const localize = useSelector((state) => state.localize);
  const translate = getTranslate(localize);
  const { handleSendMessage, handleUpdateMessage, handleAddInvitingParticipants } = useVideoCallContext();
  const { profile } = useSelector(state => state.auth);
  const { authUserId, chatRooms } = useSelector(state => state.rocketchat);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  // Pending invitations by room id: { _id, rid, u, expiresAt, missedMsg }. Kept apart from chatRooms, which is replaced on every
  // message and status change, and timed by deadline rather than by counting down, so those updates can't delay them.
  const [invitations, setInvitations] = useState({});

  const hasJoined = (user) =>
    participants.some(item => item.identity.startsWith(user.username + '###' + profile.country_id));

  // The call uses this list to send missed-call messages to whoever is still being invited when it ends.
  useEffect(() => {
    handleAddInvitingParticipants(Object.values(invitations));
  }, [invitations]);

  // Someone who joins is no longer being invited.
  useEffect(() => {
    setInvitations((prev) => {
      const joined = Object.values(prev).filter(invitation => hasJoined(invitation.u));
      return joined.length ? _.omit(prev, joined.map(invitation => invitation.rid)) : prev;
    });
  }, [participants]);

  // Wait for the next invitation to expire, then send its missed-call message.
  useEffect(() => {
    const pending = Object.values(invitations);
    if (!pending.length) {
      return undefined;
    }

    const nextExpiry = Math.min(...pending.map(invitation => invitation.expiresAt));
    const timer = setTimeout(() => {
      const now = Date.now();
      const expired = pending.filter(invitation => invitation.expiresAt <= now && !hasJoined(invitation.u));

      expired.forEach(invitation => handleUpdateMessage(invitation._id, invitation.rid, invitation.missedMsg));
      setInvitations((prev) => _.omit(prev, pending.filter(invitation => invitation.expiresAt <= now).map(invitation => invitation.rid)));
    }, Math.max(0, nextExpiry - Date.now()));

    return () => clearTimeout(timer);
  }, [invitations, participants]);

  const handleInvitation = (chatRoom) => {
    const _id = generateHash();
    const { rid, u } = chatRoom;
    const msg = isVideoCall ? CALL_STATUS.VIDEO_STARTED : CALL_STATUS.AUDIO_STARTED;
    // Kept with the invitation, so it is missed as the kind of call it rang for.
    const missedMsg = isVideoCall ? CALL_STATUS.VIDEO_MISSED : CALL_STATUS.AUDIO_MISSED;

    const showSendError = () => dispatch(showErrorNotification('toast_title.error_message', 'error_message.server_error'));
    // A refusal can come after this invitation expired and the room was invited again, so drop only this one.
    const dropRefused = () => {
      setInvitations((prev) => prev[rid]?._id === _id ? _.omit(prev, rid) : prev);
      showSendError();
    };

    // An invitation that wasn't sent, or that the server refused, can't ring anyone; tracking it would later mark a
    // message that doesn't exist missed, and notify the person of it if the call ended first.
    if (!handleSendMessage(_id, rid, u.username, msg, dropRefused)) {
      showSendError();
      return;
    }
    setInvitations((prev) => ({ ...prev, [rid]: { _id, rid, u, expiresAt: Date.now() + INVITATION_TIMEOUT_MS, missedMsg } }));
  };

  const renderRooms = (isInGroup) => (
    <ListGroup>
      {chatRooms.filter(chatRoom => isInGroup(chatRoom.u.username)).map((chatRoom) => (
        <ListGroup.Item key={chatRoom.rid} className="d-flex justify-content-between align-items-center">
          <p className="mb-0 d-flex align-items-center">
            {chatRoom.name} <span className={`chat-user-status ${chatRoom.u.status}`}></span>
          </p>
          {hasJoined(chatRoom.u) ? (
            <Button className="min-w-92" size="sm" disabled>
              <BiPhoneCall size={16} /> {translate('common.joined')}
            </Button>
          ) : invitations[chatRoom.rid] ? (
            <Button className="min-w-92" size="sm" disabled>
              <BiPhoneCall size={16} /> {translate('common.inviting')}
            </Button>
          ) : (
            <Button className="min-w-92" size="sm" onClick={() => handleInvitation(chatRoom)}>
              <FaUserPlus size={16} /> {translate('common.invite')}
            </Button>
          )}
        </ListGroup.Item>
      ))}
    </ListGroup>
  );

  return (
    <>
      <Button
        disabled={room.name !== authUserId || participants.length === 0}
        className="btn-add-participant"
        onClick={() => setShowInviteDialog(true)}
      >
        <FaUserPlus size={22} /> {translate('common.add_participants')}
      </Button>

      <Dialog
        show={showInviteDialog}
        title={translate('common.add_participants')}
        onCancel={() => setShowInviteDialog(false)}
      >
        <Tabs defaultActiveKey="patient" className="mb-3">
          <Tab eventKey="patient" title={translate('patient')}>
            {renderRooms(isPatientChatUser)}
          </Tab>
          <Tab eventKey="therapist" title={translate('therapist')}>
            {renderRooms(isTherapistChatUser)}
          </Tab>
          <Tab eventKey="phc_worker" title={translate('phc_worker')}>
            {renderRooms(isPhcWorkerChatUser)}
          </Tab>
        </Tabs>
      </Dialog>
    </>
  );
};

ParticipantInvitation.propTypes = {
  isVideoCall: PropTypes.bool,
  participants: PropTypes.array,
  room: PropTypes.object,
};

export default ParticipantInvitation;
