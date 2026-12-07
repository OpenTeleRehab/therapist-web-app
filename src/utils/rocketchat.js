// @see https://developer.rocket.chat/api/realtime-api
import {
  appendNewMessage,
  authenticateChatUser,
  connectWebsocket,
  getChatRooms,
  getMessagesForSelectedRoom,
  prependOlderMessages,
  updateChatUserStatus,
  updateVideoCallStatus
} from 'store/rocketchat/actions';
import { showErrorNotification } from 'store/notification/actions';
import { CALL_STATUS, USER_STATUS } from 'variables/rocketchat';
import { getUniqueId, getMessage } from './general';
import { sentTimeOf } from './chat';
import { Rocketchat } from '../services/roketchat';
import store from '../store';
import { mutation } from '../store/rocketchat/mutations';

// How many messages one loadHistory call loads; older ones load as the user scrolls up.
export const MESSAGES_PAGE_SIZE = 50;

// Method call ids for sendMessage carry the message id, so an error can be traced back to the message.
const SEND_MESSAGE_ID_PREFIX = 'send-message-';

// Method calls waiting for their result, per socket, so they go away with the socket that made them.
// The room each loadHistory call is for, and for an older page the sent time of the message it loads before, by method
// call id. A result arrives for a room that may no longer be open.
const historyRequests = new WeakMap();
// The messages sent that the server hasn't answered yet: what to do once it accepts each one, by message id.
const unansweredMessages = new WeakMap();

const callsOn = (registry, socket, createCalls) => {
  if (!registry.has(socket)) {
    registry.set(socket, createCalls());
  }
  return registry.get(socket);
};

const MAX_RECONNECT_DELAY = 30000;

// Milliseconds to wait before reconnecting: doubles with each failed attempt. Random, so that all users don't log in at
// the same moment after the chat server restarts.
export const reconnectDelay = (failedAttempts) =>
  Math.min(1000 * 2 ** failedAttempts, MAX_RECONNECT_DELAY) * (0.5 + Math.random() / 2);

// onLoggedIn runs once the socket can be used; onConnectionLost when it closes, unless the server refused the login.
export const initialChatSocket = (dispatch, subscribeIds, username, password, { onLoggedIn, onConnectionLost } = {}) => {
  let authUserId = '';
  let authToken = '';
  let isLoginRefused = false;
  const { loginId, roomMessageId, notifyLoggedId } = subscribeIds;

  // register websocket
  const socket = new WebSocket(process.env.REACT_APP_ROCKET_CHAT_WEBSOCKET);

  socket.addEventListener('open', () => {
    const options = {
      msg: 'connect',
      version: '1',
      support: ['1']
    };
    socket.send(JSON.stringify(options));
  });

  socket.addEventListener('close', (e) => {
    if (e.target.readyState === socket.CLOSED) {
      dispatch(connectWebsocket(false));
    }
    // A closed socket never gets the results of its calls. Show its unanswered messages as not sent rather than
    // pending forever.
    for (const [messageId, { onFailed }] of unansweredMessages.get(socket) ?? []) {
      dispatch(mutation.updatePendingMessageSuccess(messageId, { failed: true }));
      onFailed?.();
    }
    unansweredMessages.delete(socket);
    historyRequests.delete(socket);
    // Its older page never arrives; let the user scroll up to ask again on the next socket.
    dispatch(mutation.setLoadingOlderMessagesSuccess(false));
    // Rocket.Chat blocks an address after repeated refused logins, so don't try those again.
    if (!isLoginRefused) {
      onConnectionLost?.();
    }
  });

  socket.addEventListener('message', (e) => {
    const response = JSON.parse(e.data);
    const { id, result, error, collection, fields } = response;
    const resMessage = response.msg;

    if (resMessage === 'ping') {
      // Keep connection alive
      socket.send(JSON.stringify({ msg: 'pong' }));
    } else if (resMessage === 'connected') {
      // connection success => login
      Rocketchat.login(username, { digest: password, algorithm: 'sha-256' })
        .then(({ data, isRefused }) => {
          if (!data?.authToken) {
            isLoginRefused = !!isRefused;
            // Closing it makes the login be tried again.
            if (!isRefused) {
              socket.close();
            }
            return;
          }
          const options = {
            msg: 'method',
            method: 'login',
            id: loginId,
            params: [{ resume: data.authToken }]
          };
          socket.send(JSON.stringify(options));
        });
    } else if (resMessage === 'result') {
      const historyCalls = historyRequests.get(socket);
      const historyRequest = historyCalls?.get(id);
      historyCalls?.delete(id);
      const sentMessageId = id?.startsWith(SEND_MESSAGE_ID_PREFIX) ? id.slice(SEND_MESSAGE_ID_PREFIX.length) : undefined;
      if (sentMessageId !== undefined) {
        const { onAccepted, onFailed } = unansweredMessages.get(socket)?.get(sentMessageId) ?? {};
        unansweredMessages.get(socket)?.delete(sentMessageId);
        if (error === undefined) {
          onAccepted?.();
        } else {
          onFailed?.();
        }
      }

      if (id === loginId && error !== undefined) {
        // Closing it makes the login be tried again.
        socket.close();
      } else if (error !== undefined) {
        if (sentMessageId !== undefined) {
          dispatch(mutation.updatePendingMessageSuccess(sentMessageId, { failed: true }));
        }
        if (historyRequest?.before !== undefined) {
          dispatch(mutation.setLoadingOlderMessagesSuccess(false));
        }
        dispatch(showErrorNotification('toast_title.error_message', `Websocket: ${error.reason}`));
      } else if (id === loginId && result) {
        // login success

        // set auth token
        const { token, tokenExpires } = result;
        const tokenExpiredAt = new Date(tokenExpires.$date);
        authUserId = result.id;
        authToken = token;
        dispatch(authenticateChatUser({ authToken, authUserId, tokenExpiredAt }));
        // Only now, as the server refuses every other call before the login.
        dispatch(connectWebsocket(true));
        onLoggedIn?.();

        // subscribe chat room message
        subscribeChatRoomMessage(socket, roomMessageId);

        // Load the open room's history now that loadHistory is allowed. A message sent on a socket that closed before
        // answering is shown as not sent but may have been stored; its server copy then replaces it, so the user isn't
        // asked to retry a message the server already has.
        const { isOnChatPage, selectedRoom } = store.getState().rocketchat;
        if (isOnChatPage && selectedRoom) {
          loadMessagesInRoom(socket, selectedRoom.rid, store.getState().auth.profile?.id);
        }

        // Rooms already listed means this is a reconnect: get the unread counts and last messages missed meanwhile.
        if (store.getState().rocketchat.chatRooms.length) {
          dispatch(getChatRooms());
        }

        // subscribe to user logged status
        setTimeout(() => {
          subscribeUserLoggedStatus(socket, notifyLoggedId);
        }, 1000);
      } else if (historyRequest !== undefined) {
        // The user opened another room before this one's history arrived.
        if (historyRequest.roomId !== store.getState().rocketchat.selectedRoom?.rid) {
          return;
        }
        const loaded = result?.messages ?? [];
        // Rocket.Chat sends the newest first; they are shown oldest first.
        const allMessages = [...loaded].reverse().map(message => getMessage(message, authUserId, authToken));
        // A full page may have more before it; one that isn't has reached the room's first message.
        const hasOlder = loaded.length >= MESSAGES_PAGE_SIZE;
        if (historyRequest.before === undefined) {
          dispatch(getMessagesForSelectedRoom(allMessages, hasOlder));
        } else {
          dispatch(prependOlderMessages(allMessages, hasOlder, historyRequest.before));
        }
      }
    } else if (resMessage === 'changed') {
      if (collection === 'stream-room-messages') {
        // trigger change in chat room
        const { _id, rid, u, msg } = fields.args[0];
        const { authUserId, videoCall, callAccessToken } = store.getState().rocketchat;
        const { profile } = store.getState().auth;
        // An invitation this user sent from the call they are in, or its later accepted, missed or ended status. It must
        // not replace videoCall, which stays the call itself: the call's ended message goes to it, and the call screen
        // would otherwise take the invitation's started status as the camera state.
        const isOwnInvitation = callAccessToken && videoCall && u._id === authUserId && _id !== videoCall._id;

        if (msg && msg.includes('jitsi_call') && !isOwnInvitation) {
          if (videoCall && u._id !== authUserId && [CALL_STATUS.AUDIO_STARTED, CALL_STATUS.VIDEO_STARTED, CALL_STATUS.BUSY].includes(msg)) {
            updateMessage(socket, { _id, rid, msg: CALL_STATUS.BUSY }, profile.id);
          } else {
            dispatch(updateVideoCallStatus({ _id, rid, u, status: msg }));
          }
        }

        const newMessage = getMessage(fields.args[0], authUserId, authToken);
        dispatch(appendNewMessage(newMessage, socket));
      } else if (collection === 'stream-notify-logged') {
        // trigger user logged status
        const res = fields.args[0];
        const data = {
          _id: res[0],
          status: USER_STATUS[res[2]]
        };
        dispatch(updateChatUserStatus(data));
      } else if (resMessage === 'removed' && collection === 'users') {
        // close connection on logout
        socket.close();
      }
    }
  });

  return socket;
};

// Loads the room's latest page of messages, replacing those shown; or, with before (milliseconds since epoch), the page
// of messages sent before then, shown above them. While disconnected it does nothing: the open room's messages load once
// logged in again.
export const loadMessagesInRoom = (socket, roomId, patientId, before) => {
  if (!store.getState().rocketchat.isChatConnected) {
    return;
  }
  const id = getUniqueId(patientId);
  const options = {
    msg: 'method',
    method: 'loadHistory',
    id,
    params: [roomId, before === undefined ? null : { $date: before }, MESSAGES_PAGE_SIZE, { $date: new Date().getTime() }]
  };
  callsOn(historyRequests, socket, () => new Map()).set(id, { roomId, before });
  socket.send(JSON.stringify(options));
};

// Loads the page of messages before the oldest one shown in the open room, unless there is none or it is loading.
// Reads the state when dispatched, so a scroll event fired before the page re-renders doesn't ask twice.
export const loadOlderMessagesInRoom = (socket, therapistId) => (dispatch, getState) => {
  const { selectedRoom, messages, hasOlderMessages, isLoadingOlderMessages } = getState().rocketchat;
  if (!selectedRoom || !hasOlderMessages || isLoadingOlderMessages || messages.length === 0 ||
    socket?.readyState !== WebSocket.OPEN) {
    return;
  }
  dispatch(mutation.setLoadingOlderMessagesSuccess(true));
  loadMessagesInRoom(socket, selectedRoom.rid, therapistId, sentTimeOf(messages[0]));
};

// Returns whether the message was handed to the socket. A closed socket drops it silently, and one still connecting
// throws, so neither is used. Once it was handed over, either onAccepted runs, when the server has stored the message,
// or onFailed, when the server refuses it or the connection closes first.
export const sendNewMessage = (socket, newMessage, onAccepted, onFailed) => {
  if (socket?.readyState !== WebSocket.OPEN) {
    return false;
  }
  const options = {
    msg: 'method',
    method: 'sendMessage',
    id: `${SEND_MESSAGE_ID_PREFIX}${newMessage._id}`,
    params: [{ ...newMessage }]
  };
  socket.send(JSON.stringify(options));
  callsOn(unansweredMessages, socket, () => new Map()).set(newMessage._id, { onAccepted, onFailed });
  return true;
};

export const updateMessage = (socket, message, therapistId) => {
  // Sending on a socket that is still connecting throws, which would stop the caller, e.g. halfway through hanging up.
  if (socket?.readyState !== WebSocket.OPEN) {
    return;
  }
  const options = {
    msg: 'method',
    method: 'updateMessage',
    id: getUniqueId(therapistId),
    params: [{ ...message }]
  };
  socket.send(JSON.stringify(options));
};

export const unSubscribeEvent = (socket, subId) => {
  const options = {
    msg: 'unsub',
    id: subId
  };
  socket.send(JSON.stringify(options));
};

export const chatLogout = (socket, id) => {
  const options = {
    msg: 'method',
    method: 'logout',
    id
  };
  socket.send(JSON.stringify(options));
};

const subscribeChatRoomMessage = (socket, id) => {
  const options = {
    msg: 'sub',
    id,
    name: 'stream-room-messages',
    params: ['__my_messages__', false]
  };
  socket.send(JSON.stringify(options));
};

const subscribeUserLoggedStatus = (socket, id) => {
  const options = {
    msg: 'sub',
    id,
    name: 'stream-notify-logged',
    params: ['user-status', false]
  };
  socket.send(JSON.stringify(options));
};
