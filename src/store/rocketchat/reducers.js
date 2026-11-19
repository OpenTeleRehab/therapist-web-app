import { initialState } from './states';

// A pending message is done once the server's copy is among the messages shown.
const withoutConfirmed = (pendingMessages, messages) => {
  const confirmedIds = new Set(messages.map(message => message._id));
  const remaining = pendingMessages.filter(message => !confirmedIds.has(message._id));
  return remaining.length === pendingMessages.length ? pendingMessages : remaining;
};

export const rocketchat = (state = initialState, action) => {
  switch (action.type) {
    case 'SET_WEBSOCKET_CONNECTION_SUCCESS': {
      return Object.assign({}, state, {
        isChatConnected: action.data
      });
    }
    case 'SET_HAS_STARTED_CALL_SUCCESS': {
      return Object.assign({}, state, {
        hasStartedCall: action.data
      });
    }
    case 'SET_HAS_ACCEPTED_CALL_SUCCESS': {
      return Object.assign({}, state, {
        hasAcceptedCall: action.data
      });
    }
    case 'SHOW_INCOMING_CALL_SUCCESS': {
      return Object.assign({}, state, {
        showIncomingCall: action.data
      });
    }
    case 'SHOW_ACCEPTED_CALL_SUCCESS': {
      return Object.assign({}, state, {
        showAcceptedCall: action.data
      });
    }
    case 'CHAT_USER_LOGIN_SUCCESS': {
      return Object.assign({}, state, {
        authToken: action.data.authToken,
        authUserId: action.data.authUserId,
        tokenExpiredAt: action.data.tokenExpiredAt
      });
    }
    case 'SET_CHAT_SUBSCRIBE_IDS_SUCCESS': {
      return Object.assign({}, state, {
        subscribeIds: action.data
      });
    }
    case 'GET_CHAT_ROOMS_SUCCESS':
    case 'UPDATE_UNREAD_SUCCESS':
    case 'UPDATE_LAST_MESSAGE_SUCCESS':
    case 'UPDATE_CHAT_USER_STATUS_SUCCESS': {
      return Object.assign({}, state, {
        chatRooms: action.data
      });
    }
    case 'SELECT_ROOM_SUCCESS': {
      return Object.assign({}, state, {
        selectedRoom: action.data
      });
    }
    case 'GET_MESSAGES_FOR_SELECTED_ROOM_SUCCESS': {
      return Object.assign({}, state, {
        messages: action.data,
        pendingMessages: withoutConfirmed(state.pendingMessages, action.data),
        hasOlderMessages: action.hasOlder,
        // A request for an older page joins on to the messages it replaced, so its result is dropped.
        isLoadingOlderMessages: false
      });
    }
    case 'APPEND_NEW_MESSAGE_SUCCESS': {
      return Object.assign({}, state, {
        messages: action.data,
        pendingMessages: withoutConfirmed(state.pendingMessages, action.data)
      });
    }
    case 'PREPEND_OLDER_MESSAGES_SUCCESS': {
      const shownIds = new Set(state.messages.map(message => message._id));
      return Object.assign({}, state, {
        messages: [...action.data.filter(message => !shownIds.has(message._id)), ...state.messages],
        hasOlderMessages: action.hasOlder,
        isLoadingOlderMessages: false
      });
    }
    case 'SET_LOADING_OLDER_MESSAGES_SUCCESS': {
      return Object.assign({}, state, {
        isLoadingOlderMessages: action.data
      });
    }
    case 'ADD_PENDING_MESSAGE_SUCCESS': {
      return Object.assign({}, state, {
        pendingMessages: [...state.pendingMessages, action.data]
      });
    }
    case 'UPDATE_PENDING_MESSAGE_SUCCESS': {
      const { _id, changes } = action.data;
      return Object.assign({}, state, {
        pendingMessages: state.pendingMessages.map(message => message._id === _id ? { ...message, ...changes } : message)
      });
    }
    case 'CONFIRM_PENDING_MESSAGE_SUCCESS': {
      const { _id, serverId } = action.data;
      // Already shown, or the id is unknown so it can't be matched: drop it. Otherwise wait for the server's copy, which
      // replaces it once it arrives.
      const isDone = serverId === undefined || state.messages.some(message => message._id === serverId);
      return Object.assign({}, state, {
        pendingMessages: isDone
          ? state.pendingMessages.filter(message => message._id !== _id)
          : state.pendingMessages.map(message => message._id === _id ? { ...message, _id: serverId } : message)
      });
    }
    case 'SET_IS_ON_CHAT_PAGE_SUCCESS': {
      return Object.assign({}, state, {
        isOnChatPage: action.data
      });
    }
    case 'UPDATE_VIDEO_CALL_STATUS_SUCCESS': {
      return Object.assign({}, state, {
        videoCall: action.data
      });
    }
    case 'REMOVE_VIDEO_CALL_STATUS_SUCCESS': {
      return Object.assign({}, state, {
        videoCall: undefined
      });
    }
    case 'GET_CALL_ACCESS_TOKEN_SUCCESS': {
      return Object.assign({}, state, {
        callAccessToken: action.data
      });
    }
    default:
      return state;
  }
};
