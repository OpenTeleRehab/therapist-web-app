import React, { useEffect, useLayoutEffect, useRef, useState, Fragment } from 'react';
import PropTypes from 'prop-types';
import moment from 'moment';
import { CALL_STATUS, CHAT_TYPES } from 'variables/rocketchat';
import PhotoSwiper from 'components/PhotoSwiper';
import settings from 'settings';
import MessageText from './Type/MessageText';
import MessageImage from './Type/MessageImage';
import MessageVideo from './Type/MessageVideo';
import { GiCheckMark } from 'react-icons/gi';
import Spinner from 'react-bootstrap/Spinner';
import Button from 'react-bootstrap/Button';
import { MdErrorOutline } from 'react-icons/md';

const CALL_STATUSES = Object.values(CALL_STATUS);

// How far from the bottom, in pixels, still counts as reading the latest messages.
const NEAR_BOTTOM_PX = 80;
// How close to the top, in pixels, the user scrolls before older messages load, so they are there by the time it's
// reached.
const NEAR_TOP_PX = 200;

const Message = ({ translate, messages, currentUser, msgOuterHeight, onRetry, onLoadOlder, isLoadingOlder }) => {
  const listRef = useRef(null);
  // Whether the user was reading the latest messages when they last scrolled. It is only updated by scrolling, so it
  // still holds after new content pushes the latest message out of view.
  const isNearBottomRef = useRef(true);
  const shownRoomRef = useRef(undefined);
  const lastMessageIdRef = useRef(undefined);
  const firstMessageIdRef = useRef(undefined);
  // How far the view was from the bottom of the list. Older messages are added above, so keeping this distance keeps
  // what the user was reading in place.
  const distanceFromBottomRef = useRef(0);
  const [showImagePopup, setShowImagePopup] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const photoSwipeItems = [];
  let photoSwipeIndex = -1;

  const scrollToBottom = () => {
    const list = listRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
      isNearBottomRef.current = true;
    }
  };

  const rememberPosition = () => {
    const list = listRef.current;
    if (list) {
      distanceFromBottomRef.current = list.scrollHeight - list.scrollTop;
    }
  };

  const loadOlderIfNearTop = () => {
    if (listRef.current && listRef.current.scrollTop <= NEAR_TOP_PX) {
      onLoadOlder?.();
    }
  };

  const handleScroll = () => {
    const list = listRef.current;
    isNearBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight <= NEAR_BOTTOM_PX;
    rememberPosition();
    loadOlderIfNearTop();
  };

  // messages is replaced only when the messages change, not when the page re-renders. Follow new messages only while the
  // user is reading the latest ones, so reading history isn't interrupted; opening a room or sending a message always
  // goes to the latest one. A layout effect scrolls before the browser paints the new message.
  useLayoutEffect(() => {
    const lastMessage = messages[messages.length - 1];
    const room = messages[0]?.rid;
    const isOtherRoom = room !== shownRoomRef.current;
    // An edit keeps its id, so an edited older message doesn't count as one just sent.
    const isSentByUser = lastMessage?._id !== lastMessageIdRef.current && lastMessage?.u._id === currentUser;
    // Older messages were added above the ones shown, which are all still there.
    const isOlderAdded = !isOtherRoom && firstMessageIdRef.current !== undefined &&
      messages[0]?._id !== firstMessageIdRef.current && lastMessage?._id === lastMessageIdRef.current;
    shownRoomRef.current = room;
    lastMessageIdRef.current = lastMessage?._id;
    firstMessageIdRef.current = messages[0]?._id;

    if (isOlderAdded) {
      const list = listRef.current;
      list.scrollTop = list.scrollHeight - distanceFromBottomRef.current;
    } else if (isOtherRoom || isSentByUser || isNearBottomRef.current) {
      scrollToBottom();
    }
    rememberPosition();
    // Only messages: currentUser doesn't change while a room is shown.
    // eslint-disable-next-line
  }, [messages]);

  // Messages that don't fill the list can't be scrolled, so load older ones until they do or there are none left. The
  // same goes for a page of older messages that still leaves the user near the top.
  useEffect(() => {
    loadOlderIfNearTop();
    // eslint-disable-next-line
  }, [messages]);

  // An attachment grows the list when it loads; keep the latest message in view if the user was reading it.
  const handleAttachmentLoaded = () => {
    if (isNearBottomRef.current) {
      scrollToBottom();
    }
    rememberPosition();
  };

  const hasSameDay = (previousMessage, currentMessage) => {
    const previousCreatedAt = moment(previousMessage._updatedAt);
    const currentCreatedAt = moment(currentMessage._updatedAt);
    return currentCreatedAt.isSame(previousCreatedAt, 'day');
  };

  const hasSameOwner = (currentMessage) => {
    return currentMessage.u._id === currentUser;
  };

  // Call messages carry a status to translate; anything else is what someone wrote, shown as is even when it happens to
  // match a translation key.
  const getMessageText = (msg) => CALL_STATUSES.includes(msg) ? translate(msg) : (msg || '');

  const setPhotoSwipeItem = (attachment) => {
    const { url, caption, title, width, height } = attachment;
    photoSwipeIndex++;
    photoSwipeItems[photoSwipeIndex] = {
      src: url,
      title: caption,
      name: title,
      w: width,
      h: height
    };
  };

  const imagePopupHandler = (index) => {
    setActiveIndex(index);
    setShowImagePopup(true);
  };

  return (
    <>
      <div ref={listRef} className="chat-message-list" style={{ height: `calc(100vh - ${msgOuterHeight}px)` }} onScroll={handleScroll}>
        {isLoadingOlder && (
          // Takes no height, so showing or hiding it doesn't move the messages; it stays at the top while scrolling.
          <div className="d-flex justify-content-center chat-message-loading-older" style={{ position: 'sticky', top: 0, height: 0, zIndex: 1 }}>
            <Spinner animation="border" variant="primary" size="sm" className="mt-2" />
          </div>
        )}
        {messages.length > 0 && (
          messages.map((message, idx) => {
            const { msg, type, isVideoCall, attachment, _updatedAt, received, failed } = message;
            let isSameDay = false;
            const isSameOwner = hasSameOwner(message);
            const direction = isSameOwner ? 'right' : 'left';
            if (idx > 0) {
              isSameDay = hasSameDay(messages[idx - 1], message);
            }
            if (message.type === CHAT_TYPES.IMAGE) {
              setPhotoSwipeItem(attachment);
            }

            return (
              // Keyed by id: a pending message moves down when another arrives, and must keep its own element.
              <div key={message._id}>
                {!isSameDay && (
                  <div className="d-flex flex-column justify-content-center align-items-center my-2 my-md-3 chat-message-day">
                    <span>{moment(_updatedAt).format(settings.date_format)}</span>
                  </div>
                )}
                <div className={`my-1 d-flex flex-column ${isSameOwner ? 'align-items-end' : 'align-items-start'}`}>
                  <div className={`d-flex flex-column flex-shrink-0 align-items-stretch position-relative chat-message-bubble ${direction}`}>
                    {type === CHAT_TYPES.TEXT ? (
                      <MessageText text={getMessageText(msg)} isVideoCall={isVideoCall} />
                    ) : type === CHAT_TYPES.IMAGE ? (
                      <MessageImage attachment={attachment} index={photoSwipeIndex} onAttachmentLoaded={handleAttachmentLoaded} onClick={imagePopupHandler} />
                    ) : (
                      <MessageVideo attachment={attachment} onAttachmentLoaded={handleAttachmentLoaded} />
                    )}
                    <div className={`d-flex flex-row align-items-center ${isSameOwner ? 'justify-content-end' : 'justify-content-start'} chat-message-info`}>
                      <span className="chat-message-time">{moment(_updatedAt).format('LT')}</span>
                      {direction === 'right' && received && (
                        <span className="chat-message-received ms-1 pb-1">
                          <GiCheckMark size={10} color="#FFFFFF" />
                        </span>
                      )}
                    </div>
                    {direction === 'right' && !received && !failed && (
                      <div className="position-absolute d-flex align-items-center justify-content-center w-100 h-100 chat-message-pending">
                        <Spinner animation="border" variant="primary"/>
                      </div>
                    )}
                  </div>
                  {direction === 'right' && !received && failed && (
                    <Button variant="link" size="sm" className="p-0 text-danger text-decoration-none chat-message-failed" onClick={() => onRetry(message)}>
                      <MdErrorOutline size={14} className="me-1" aria-hidden="true" />
                      {translate('chat_message.not_sent')}
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      {photoSwipeItems.length > 0 && showImagePopup && (
        <Fragment>
          <PhotoSwiper
            activeIndex={activeIndex}
            isOpen={showImagePopup}
            onClose={setShowImagePopup}
            items={photoSwipeItems}
            closeLabel={translate('common.close')}
            fullScreenLabel={translate('common.toggle_fullscreen')}
            zoomLabel={translate('common.zoom')}
            downloadLabel={translate('common.download')}
          />
        </Fragment>
      )}
    </>
  );
};

Message.propTypes = {
  translate: PropTypes.func,
  messages: PropTypes.array,
  currentUser: PropTypes.string,
  msgOuterHeight: PropTypes.number,
  onRetry: PropTypes.func,
  onLoadOlder: PropTypes.func,
  isLoadingOlder: PropTypes.bool
};

export default Message;
