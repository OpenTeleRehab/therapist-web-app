import _ from 'lodash';
import moment from 'moment';
import settings from 'settings';
import { CHAT_TYPES } from 'variables/rocketchat';

export const generateHash = (length = 17) => {
  let hash = '';
  const randomStr = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < length; i++) {
    hash += randomStr.charAt(Math.floor(Math.random() * randomStr.length));
  }

  return hash;
};

export const getUniqueId = (userId = 0) => {
  return _.uniqueId(`therapist-${userId}_`);
};

export const formatDate = (date) => {
  return date ? moment(date).format(settings.date_format) : '';
};

export const getMessage = (message, authUserId = '', authToken = '') => {
  const { _id, rid, msg, ts, _updatedAt, editedAt, u, unread, attachments, file } = message;
  let attachment = null;
  let type = CHAT_TYPES.TEXT;
  if (file && attachments) {
    const attachedFile = attachments[0];
    const baseUrl = process.env.REACT_APP_ROCKET_CHAT_BASE_URL;
    const authParams = `?rc_uid=${authUserId}&rc_token=${authToken}`;

    attachment = {
      title: file.name,
      type: file.type,
      // Rocket.Chat 8 saves the caption of an image as image_alt, and of any other file as description.
      caption: attachedFile.description || attachedFile.image_alt || ''
    };

    // Rocket.Chat 8 posts an image it can't process (AVIF) as a plain file, with only title_link
    if (file.type.startsWith('image/')) {
      attachment.url = encodeURI(`${baseUrl}${attachedFile.image_url ?? attachedFile.title_link}${authParams}`);
      attachment.height = attachedFile?.image_dimensions?.height ?? 360;
      attachment.width = attachedFile?.image_dimensions?.width ?? 480;
      type = CHAT_TYPES.IMAGE;
    }
    if (file.type.startsWith('video/')) {
      attachment.url = encodeURI(`${baseUrl}${attachedFile.video_url ?? attachedFile.title_link}${authParams}`);
      type = CHAT_TYPES.VIDEO;
    }
    if (file.type === 'application/octet-stream') {
      attachment.url = encodeURI(`${baseUrl}${attachedFile.title_link}${authParams}`);
      type = CHAT_TYPES.VIDEO;
    }
  }

  return {
    _id,
    rid,
    msg,
    // When the message was sent; unlike _updatedAt, an edit doesn't change it. Compared against rooms.get's last message.
    ts: ts?.$date ? new Date(ts.$date) : ts,
    _updatedAt: _updatedAt.$date ? new Date(_updatedAt.$date) : _updatedAt,
    isEdited: !!editedAt,
    u: { _id: u._id },
    received: true,
    unread: !!unread,
    type,
    attachment,
    isVideoCall: msg !== '' && msg.includes('jitsi_call')
  };
};

export const isGSM7 = (text) => {
  const regexp = new RegExp("^[A-Za-z0-9 \\r\\n@£$¥èéùìòÇØøÅå\u0394_\u03A6\u0393\u039B\u03A9\u03A0\u03A8\u03A3\u0398\u039EÆæßÉ!\"#$%&'()*+,\\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\\\\\[~\\]|\u20AC]*$");
  return regexp.test(text);
};

export const formatCallDuration = (seconds) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map(value => String(value).padStart(2, '0'))
    .join(':');

export const getParticipantName = (participant) => {
  const parts = participant?.identity?.split('###');
  return parts?.[2] ?? '';
};
