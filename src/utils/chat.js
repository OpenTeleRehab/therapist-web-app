import { getUniqueId } from './general';

export const markMessagesAsRead = (socket, roomId, therapistId) => {
  const options = {
    msg: 'method',
    method: 'readMessages',
    id: getUniqueId(therapistId),
    params: [roomId]
  };
  socket.send(JSON.stringify(options));
};

// Chat usernames are user identities, whose prefix tells which kind of user it is.
export const isPatientChatUser = (username) => /^P\d+/.test(username);
export const isTherapistChatUser = (username) => username.startsWith('T');
export const isPhcWorkerChatUser = (username) => username.startsWith('PHC');

// Milliseconds since epoch of when the message was sent.
export const sentTimeOf = (message) => new Date(message.ts ?? message._updatedAt).getTime();
