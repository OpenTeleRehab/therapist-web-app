import React, { useEffect, useMemo, useRef, useState, useContext } from 'react';
import PropTypes from 'prop-types';
import { Alert, Button } from 'react-bootstrap';
import Message from './Message';
import InputToolbar from './InputToolbar';
import { BsChevronLeft } from 'react-icons/bs';
import { IoCallOutline, IoVideocamOutline } from 'react-icons/io5';
import { CALL_STATUS, CHAT_TYPES, USER_STATUS } from 'variables/rocketchat';
import { useDispatch, useSelector } from 'react-redux';
import { abandonUnsentCall, postAttachmentMessage, sendPodcastNotification } from 'store/rocketchat/actions';
import { showErrorNotification } from 'store/notification/actions';
import { generateHash } from 'utils/general';
import CallingButton from '../../../../components/CallingButton';
import RocketchatContext from '../../../../context/RocketchatContext';
import { markMessagesAsRead } from '../../../../utils/chat';
import { mutation } from '../../../../store/rocketchat/mutations';
import { loadOlderMessagesInRoom } from '../../../../utils/rocketchat';

const MIN_MSG_OUTER_HEIGHT = 205;

const ChatPanel = ({
  translate,
  userStatus,
  chatUserId,
  selectedRoom,
  messages,
  hideChatPanel,
  onSendMessage
}) => {
  const dispatch = useDispatch();
  const chatSocket = useContext(RocketchatContext);
  const therapist = useSelector(state => state.auth.profile);
  const pendingMessages = useSelector(state => state.rocketchat.pendingMessages);
  const isLoadingOlderMessages = useSelector(state => state.rocketchat.isLoadingOlderMessages);
  const [msgOuterHeight, setMsgOuterHeight] = useState(MIN_MSG_OUTER_HEIGHT);
  // The room open now. A call button's click waits on the browser's permission prompt, and the user may open another
  // room meanwhile; the click still holds the room it was made in.
  const openRoomId = useRef(selectedRoom?.rid);
  openRoomId.current = selectedRoom?.rid;

  // The room's messages, then what the user sent that the server hasn't confirmed yet. A pending message is dropped
  // from the store once the server's copy arrives, so nothing shows twice.
  const shownMessages = useMemo(() => {
    const pending = pendingMessages.filter(message => message.rid === selectedRoom?.rid);
    return pending.length ? [...messages, ...pending] : messages;
  }, [messages, pendingMessages, selectedRoom?.rid]);

  useEffect(() => {
    if (selectedRoom && therapist) {
      setTimeout(() => {
        markMessagesAsRead(chatSocket, selectedRoom.rid, therapist.id);
      }, 1000);
    }
    // Once per opened room: the room object is replaced whenever its status or last message changes.
  }, [selectedRoom?.rid]);

  const handleInputSizeChanged = (changedHeight) => {
    if (changedHeight < 0) {
      setMsgOuterHeight(MIN_MSG_OUTER_HEIGHT);
    } else {
      setMsgOuterHeight(MIN_MSG_OUTER_HEIGHT + changedHeight);
    }
  };

  const handleLoadOlder = () => dispatch(loadOlderMessagesInRoom(chatSocket, therapist?.id));

  const markFailed = (pending) => dispatch(mutation.updatePendingMessageSuccess(pending._id, { failed: true }));

  // The text goes out with the pending message's id, so the server's copy replaces it.
  const sendText = (pending) => {
    if (!onSendMessage(pending.msg, pending._id)) {
      markFailed(pending);
    }
  };

  // room is the room at the time of sending: the user may open another one before the upload finishes.
  const uploadAttachment = async (pending, room) => {
    const result = await dispatch(postAttachmentMessage(pending.rid, pending.upload));
    if (!result.success) {
      markFailed(pending);
      return;
    }
    dispatch(mutation.confirmPendingMessageSuccess(pending._id, result.messageId));
    // Only now: telling the patient about an attachment that failed to upload would send them to nothing.
    handleSendPodcastNotification(therapist, room, 'chat_attachment.title', true);
  };

  const handleSendMessage = (text = '', attachment = null) => {
    const pending = {
      _id: generateHash(),
      rid: selectedRoom.rid,
      _updatedAt: new Date(),
      u: { _id: chatUserId },
      received: false,
      failed: false,
      isVideoCall: false
    };

    if (text !== '') {
      dispatch(mutation.addPendingMessageSuccess({ ...pending, msg: text, type: CHAT_TYPES.TEXT }));
      sendText({ ...pending, msg: text });
    } else if (attachment !== null) {
      const { type, url, caption, file } = attachment;
      const withAttachment = {
        ...pending,
        type: type.includes('video/') ? CHAT_TYPES.VIDEO : CHAT_TYPES.IMAGE,
        attachment: { title: file.name, type, caption, url },
        // Kept to retry the upload. Not the preview url: attachment.url already holds it, and it can be megabytes.
        upload: { file, caption }
      };
      dispatch(mutation.addPendingMessageSuccess(withAttachment));
      uploadAttachment(withAttachment, selectedRoom);
    }
  };

  const handleRetry = (pending) => {
    dispatch(mutation.updatePendingMessageSuccess(pending._id, { failed: false }));
    if (pending.upload) {
      uploadAttachment(pending, selectedRoom);
    } else {
      sendText(pending);
    }
  };

  const handleCall = (isVideo) => {
    // The user opened another room while the click waited for the camera or microphone. Calling the room they left
    // would ring someone the calling screen doesn't name.
    if (openRoomId.current !== selectedRoom.rid) {
      return;
    }

    // The calling screen works on the call message the server sends back. Without it there is no call to time out or
    // hang up, so the screen would never close: it closes again if the server refuses the message or never answers.
    const callId = generateHash();
    const msg = isVideo ? CALL_STATUS.VIDEO_STARTED : CALL_STATUS.AUDIO_STARTED;
    if (!onSendMessage(msg, callId, () => dispatch(abandonUnsentCall(callId)))) {
      dispatch(showErrorNotification('toast_title.error_message', 'error_message.server_error'));
      return;
    }

    // Show calling screen
    dispatch(mutation.showIncomingCallSuccess(true));
    dispatch(mutation.setHasStartedCallSuccess(true));
  };

  const handleSendPodcastNotification = (therapist, selectedRoom, body, translatable) => {
    const notification = {
      identity: selectedRoom.u.username,
      title: therapist.first_name + ' ' + therapist.last_name,
      body: body,
      translatable: translatable
    };

    dispatch(sendPodcastNotification(notification));
  };

  if (selectedRoom) {
    return (
      <>
        <div className="chat-message-header d-flex justify-content-between align-items-center">
          <h4 className="fw-bold mb-0 d-flex align-items-center">
            <Button variant="link" className="d-md-none btn-back" onClick={() => hideChatPanel(true)} aria-label="Status">
              <BsChevronLeft size={18} color="#0077C8" />
            </Button>
            {selectedRoom.name}
            {userStatus(selectedRoom, 'md')}
          </h4>
          <div className="d-flex justify-content-end">
            <CallingButton variant="light" className="btn-audio-call bg-white rounded-circle me-2" onClick={() => handleCall(false)} aria-label="Audio call">
              <IoCallOutline size={18} color="#333333" />
            </CallingButton>
            <CallingButton isVideo variant="light" className="btn-video-call bg-white rounded-circle" onClick={() => handleCall(true)} aria-label="Video call">
              <IoVideocamOutline size={18} color="#333333" />
            </CallingButton>
          </div>
        </div>
        <Message
          translate={translate}
          messages={shownMessages}
          currentUser={chatUserId}
          onRetry={handleRetry}
          onLoadOlder={handleLoadOlder}
          isLoadingOlder={isLoadingOlderMessages}
          msgOuterHeight={msgOuterHeight}
        />
        <InputToolbar
          onSend={handleSendMessage}
          onInputSizeChanged={handleInputSizeChanged}
          translate={translate}
        />
      </>
    );
  }

  return <Alert variant="primary" className="mt-3">{translate('chat_message.please_select_patient')}</Alert>;
};

ChatPanel.propTypes = {
  translate: PropTypes.func,
  userStatus: PropTypes.func,
  chatUserId: PropTypes.string,
  selectedRoom: PropTypes.object,
  messages: PropTypes.array,
  hideChatPanel: PropTypes.func,
  onSendMessage: PropTypes.func
};

export default ChatPanel;
