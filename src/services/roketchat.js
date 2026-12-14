import axios from 'axios';
import { blockRequestsWhenOffline } from 'utils/offline';

const createInstance = (userId, authToken) => {
  return blockRequestsWhenOffline(axios.create({
    baseURL: process.env.REACT_APP_ROCKET_CHAT_API_BASE_URL,
    headers: {
      'X-Auth-Token': authToken,
      'X-User-Id': userId
    }
  }));
};

// isRefused tells a login the server rejects from one that may work later (no response, rate limit, server error).
const login = (user, password) => {
  const instance = createInstance(undefined, undefined);
  return instance.post('login', { user, password })
    .then(
      res => {
        return res.data;
      }
    ).catch(e => {
      return { isRefused: [400, 401, 403].includes(e.response?.status) };
    });
};

// Users missing from the result are offline.
const getUsersPresence = async (userIds, authUserId, authToken) => {
  const instance = createInstance(authUserId, authToken);

  return instance.get('users.presence', { params: { ids: userIds.join(',') } })
    .then(
      res => {
        return res.data;
      }
    ).catch(e => {
      return e.response.data;
    });
};

const getRooms = async (authUserId, authToken) => {
  const instance = createInstance(authUserId, authToken);

  return instance.get('rooms.get')
    .then(
      res => {
        return res.data;
      }
    ).catch(e => {
      return e.response.data;
    });
};

const getSubscriptions = async (authUserId, authToken) => {
  const instance = createInstance(authUserId, authToken);
  return instance.get('subscriptions.get')
    .then(res => {
      return res.data.update;
    }).catch(e => {
      return e.response.data;
    });
};

// Two steps (rooms.upload was removed in Rocket.Chat 8): rooms.media stores the file as a temporary upload, then
// rooms.mediaConfirm posts it with its caption. An unconfirmed upload is deleted by the server after 24 h.
const sendAttachmentMessage = async (roomId, authUserId, authToken, attachment) => {
  const instance = createInstance(authUserId, authToken);
  const formData = new FormData();
  formData.append('file', attachment.file);

  try {
    const { data } = await instance.post(`/rooms.media/${roomId}`, formData);
    const fileId = data.file && data.file._id;
    if (!data.success || !fileId) {
      return { ...data, success: false };
    }

    const res = await instance.post(`/rooms.mediaConfirm/${roomId}/${fileId}`, { description: attachment.caption });
    return res.data;
  } catch (e) {
    return (e.response && e.response.data) || { success: false, error: e.message };
  }
};

const deleteRoom = (roomId, authUserId, authToken) => {
  const instance = createInstance(authUserId, authToken);
  return instance.post('rooms.delete', { roomId })
    .then(res => {
      return res.data;
    }).catch(e => {
      return e.response.data;
    });
};

export const Rocketchat = {
  login,
  getUsersPresence,
  getRooms,
  getSubscriptions,
  sendAttachmentMessage,
  deleteRoom
};
