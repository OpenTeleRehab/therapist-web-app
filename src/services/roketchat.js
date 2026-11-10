import axios from 'axios';

const createInstance = (userId, authToken) => {
  return axios.create({
    baseURL: process.env.REACT_APP_ROCKET_CHAT_API_BASE_URL,
    headers: {
      'X-Auth-Token': authToken,
      'X-User-Id': userId
    }
  });
};

const login = (user, password) => {
  const instance = createInstance(undefined, undefined);
  return instance.post('login', { user, password })
    .then(
      res => {
        return res.data;
      }
    ).catch(e => {
      return e.response.data;
    });
};

const getUserPresence = async (username, authUserId, authToken) => {
  const instance = createInstance(authUserId, authToken);

  return instance.get(`/users.getPresence?username=${username}`)
    .then(
      res => {
        return res.data;
      }
    ).catch(e => {
      return e.response.data;
    });
};

const getLastMessage = async (roomId, authUserId, authToken) => {
  const instance = createInstance(authUserId, authToken);

  return instance.get(`/im.history?roomId=${roomId}&count=1`)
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

export const Rocketchat = {
  login,
  getUserPresence,
  getLastMessage,
  getSubscriptions,
  sendAttachmentMessage
};
