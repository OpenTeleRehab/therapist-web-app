import { isCancel } from 'axios';
import { Rocketchat } from 'services/roketchat';
import { Firebase } from 'services/firebase';
import { Patient } from 'services/patient';
import { mutation } from './mutations';
import { showErrorNotification } from 'store/notification/actions';
import { getMessage } from 'utils/general';
import { markMessagesAsRead, isPatientChatUser, isTherapistChatUser, isPhcWorkerChatUser, sentTimeOf } from 'utils/chat';
import { Therapist } from '../../services/therapist';
import { USER_STATUS } from '../../variables/rocketchat';

export const connectWebsocket = (payload) => (dispatch) => {
  dispatch(mutation.setWebsocketConnectionSuccess(payload));
};

export const authenticateChatUser = (payload) => (dispatch) => {
  dispatch(mutation.chatUserLoginSuccess(payload));
};

export const setChatSubscribeIds = (payload) => (dispatch) => {
  dispatch(mutation.setChatSubscribeIdsSuccess(payload));
};

export const setIsOnChatPage = (payload) => (dispatch) => {
  dispatch(mutation.setIsOnChatPageSuccess(payload));
};

export const updateVideoCallStatus = (payload) => (dispatch) => {
  dispatch(mutation.updateVideoCallSuccess(payload));
};

// Closes the calling screen of a call whose started message the server refused or never answered, as nobody is being
// rung. Its message may still have come back if the connection closed before the answer did, so the call is dropped too.
export const abandonUnsentCall = (callId) => (dispatch, getState) => {
  const { callAccessToken, videoCall } = getState().rocketchat;
  // Already accepted, so the message did arrive: the call goes on.
  if (callAccessToken) {
    return;
  }
  dispatch(mutation.showIncomingCallSuccess(false));
  dispatch(mutation.setHasStartedCallSuccess(false));
  if (videoCall?._id === callId) {
    dispatch(mutation.removeVideoCallSuccess());
  }
};

// Incremented by each getChatRooms call, so a call can tell when a newer one has started.
let latestChatRoomsRequest = 0;

export const getChatRooms = () => async (dispatch, getState) => {
  const request = ++latestChatRoomsRequest;
  // A newer call will dispatch fresher rooms; a superseded call must not overwrite them or report its errors.
  const isSuperseded = () => request !== latestChatRoomsRequest;

  try {
    return await loadChatRooms(dispatch, getState, isSuperseded);
  } catch (e) {
    // Rocketchat.getSubscriptions throws when it gets no response (e.g. network error) instead of returning an error
    // body; the other requests catch their own failures.
    if (isSuperseded()) {
      return;
    }
    dispatch(mutation.getChatRoomsFail());
    dispatch(showErrorNotification('toast_title.error_message'));
    return false;
  }
};

// The services throw when a request gets no response, so treat that like a request that returns an error body.
const unsuccessfulOnFailure = (request) => request.catch(() => ({ success: false }));

// Presence and room details only add detail to the list, so their failure (error body or no response) is logged
// rather than failing the load. Resolves to undefined when the request failed.
const loadDetail = async (name, request, isValid) => {
  try {
    const result = await request;
    if (isValid(result)) {
      return result;
    }
    console.warn(`Could not load chat ${name}:`, result?.error);
  } catch (e) {
    console.warn(`Could not load chat ${name}:`, e);
  }
  return undefined;
};

// The other member of a one-to-one direct room. Undefined when its members are unknown (rooms.get failed) and for
// self-DMs and group DMs, whose member count isn't two; those rooms fall back to being found by name.
const directRoomPartnerId = (room, authUserId) => {
  const otherIds = (room?.uids ?? []).filter(id => id !== authUserId);
  return room?.uids?.length === 2 && otherIds.length === 1 ? otherIds[0] : undefined;
};

// Direct room ids are opaque since Rocket.Chat 8, so find a partner's room by its members, which never change.
// A room whose members are unknown (rooms.get failed) is found by its subscription name, the partner's username.
const createSubscriptionFinder = (directRooms, roomDetails, authUserId) => {
  const byPartnerId = new Map();
  const byName = new Map();
  for (const subscription of directRooms) {
    const partnerId = directRoomPartnerId(roomDetails?.get(subscription.rid), authUserId);
    if (partnerId) {
      byPartnerId.set(partnerId, subscription);
    } else {
      byName.set(subscription.name, subscription);
    }
  }
  return (partner) => byPartnerId.get(partner.chatUserId) ?? byName.get(partner.identity);
};

// The people the user has a chat room list entry for: patients, then therapists, then PHC workers.
// A group whose request failed keeps the rooms already listed for it rather than losing them.
const collectPartners = ([patients, therapists, phcWorkers], profile, loadedRooms) => {
  // Rooms are looked up by u._id elsewhere, so a room without a chat user id could match the wrong person.
  const hasChatUser = (user) => !!user.chat_user_id;
  const isColleague = (user) => user.id !== profile.id && hasChatUser(user);
  const groups = [
    { result: patients, isPartner: hasChatUser, isInGroup: isPatientChatUser },
    { result: therapists, isPartner: isColleague, isInGroup: isTherapistChatUser },
    { result: phcWorkers, isPartner: isColleague, isInGroup: isPhcWorkerChatUser }
  ];

  return groups.flatMap(({ result, isPartner, isInGroup }) => result.success
    ? (result.data ?? []).filter(isPartner).map(user => ({
      chatUserId: user.chat_user_id,
      identity: user.identity,
      name: `${user.last_name} ${user.first_name}`
    }))
    : loadedRooms
      .filter(room => room.u?.username && isInGroup(room.u.username))
      .map(room => ({ chatUserId: room.u._id, identity: room.u.username, name: room.name })));
};

// Milliseconds since epoch, or NaN if unknown. ts is an ISO string from the REST API (rooms.get) and a Date on messages
// getMessage converted from the websocket.
const messageTime = (message) => {
  const ts = message?.ts;
  return ts == null ? NaN : new Date(ts).getTime();
};

// A message can arrive over the websocket while rooms load, after rooms.get answered; keep it rather than the older
// message rooms.get returned. An edited message keeps its time, so rooms.get's newer copy wins a tie.
const newerMessage = (fetched, loaded) => {
  const loadedTime = messageTime(loaded);
  if (Number.isNaN(loadedTime)) {
    return fetched;
  }
  const fetchedTime = messageTime(fetched);
  return Number.isNaN(fetchedTime) || loadedTime > fetchedTime ? loaded : fetched;
};

// statuses and roomDetails are null when their request failed: rooms then keep the status and last message already
// shown. unreadAtSubscriptions is each listed room's unread count when getSubscriptions answered; rocketchat is the
// state now, after every request, so it holds what the websocket changed while they were in flight.
const buildChatRooms = (partners, findSubscription, { statuses, roomDetails, unreadAtSubscriptions }, rocketchat) => {
  const { isOnChatPage, selectedRoom } = rocketchat;
  const loadedRoomsByRid = new Map((rocketchat.chatRooms ?? []).map(room => [room.rid, room]));

  return partners.map(partner => {
    const subscription = findSubscription(partner);
    const loadedRoom = loadedRoomsByRid.get(subscription.rid);
    const status = statuses ? statuses.get(partner.chatUserId) : loadedRoom?.u?.status;
    const lastMessage = roomDetails
      ? newerMessage(roomDetails.get(subscription.rid)?.lastMessage, loadedRoom?.lastMessage)
      : loadedRoom?.lastMessage;
    // getSubscriptions' count misses messages that arrived after it answered; the websocket added them to the listed
    // room. Opening the room lowers the count, which isBeingRead covers, so never subtract.
    const loadedUnread = loadedRoom?.unread ?? 0;
    const arrivedSince = Math.max(0, loadedUnread - (unreadAtSubscriptions.get(subscription.rid) ?? loadedUnread));
    // The room open in the chat panel is being read, so it has no unread messages.
    const isBeingRead = isOnChatPage && selectedRoom?.rid === subscription.rid;

    return {
      rid: subscription.rid,
      name: partner.name,
      unread: isBeingRead ? 0 : subscription.unread + arrivedSince,
      u: {
        _id: partner.chatUserId,
        username: partner.identity,
        status: status ?? USER_STATUS[0]
      },
      lastMessage: lastMessage ?? {},
      totalMessages: 0
    };
  });
};

const loadChatRooms = async (dispatch, getState, isSuperseded) => {
  const { profile } = getState().auth;
  const { authToken, authUserId } = getState().rocketchat;
  const fail = (message) => {
    dispatch(mutation.getChatRoomsFail());
    dispatch(showErrorNotification('toast_title.error_message', message));
    return false;
  };

  // The backend requests don't depend on each other, so wait for them together rather than one after another.
  const results = await Promise.all([
    unsuccessfulOnFailure(Patient.getPatientsForChatroom()),
    unsuccessfulOnFailure(Therapist.getTherapistsForChatroom()),
    unsuccessfulOnFailure(Therapist.getPhcWorkersForChatroom())
  ]);
  // Return before calling Rocket.Chat so superseded calls don't spend its rate limit.
  // A newer call aborts the patient request if it is still in flight, so isCancel can catch what isSuperseded does.
  if (isCancel(results[0]) || isSuperseded()) {
    return;
  }
  if (!results.some(result => result.success)) {
    return fail(results[0].message);
  }

  const subscriptions = await Rocketchat.getSubscriptions(authUserId, authToken);
  if (isSuperseded()) {
    return;
  }
  // getSubscriptions returns the error body instead of a list when Rocket.Chat refuses (e.g. 401, 429).
  // Fail rather than store no rooms, so the rooms already loaded stay listed.
  if (!Array.isArray(subscriptions)) {
    return fail(subscriptions?.error);
  }
  const unreadAtSubscriptions = new Map((getState().rocketchat.chatRooms ?? []).map(room => [room.rid, room.unread]));

  // One call each for room details and presence; per-room calls hit Rocket.Chat's rate limit.
  const directRooms = subscriptions.filter(room => room.t === 'd');
  const rooms = directRooms.length
    ? await loadDetail('rooms', Rocketchat.getRooms(authUserId, authToken), result => Array.isArray(result?.update))
    : undefined;
  if (isSuperseded()) {
    return;
  }
  const roomDetails = rooms ? new Map(rooms.update.map(room => [room._id, room])) : null;
  const findSubscription = createSubscriptionFinder(directRooms, roomDetails, authUserId);
  const partners = collectPartners(results, profile, getState().rocketchat.chatRooms ?? [])
    .filter(partner => findSubscription(partner));

  const presence = partners.length
    ? await loadDetail(
      'presence',
      Rocketchat.getUsersPresence(partners.map(partner => partner.chatUserId), authUserId, authToken),
      result => Array.isArray(result?.users)
    )
    : undefined;
  if (isSuperseded()) {
    return;
  }
  const statuses = presence ? new Map(presence.users.map(user => [user._id, user.status])) : null;

  // Read the state only now: a message or read that arrived over the websocket during the requests is in it.
  const chatRooms = buildChatRooms(
    partners,
    findSubscription,
    { statuses, roomDetails, unreadAtSubscriptions },
    getState().rocketchat
  );
  dispatch(mutation.getChatRoomsSuccess(chatRooms));
  // A group whose request failed shows only the rooms already listed for it (none on a first load), so say so.
  if (results.some(result => !result.success)) {
    dispatch(showErrorNotification('toast_title.error_message', 'chat_message.contacts_not_refreshed'));
  }
  return chatRooms.length > 0;
};

export const getMessagesForSelectedRoom = (payload, hasOlder = false) => (dispatch) => {
  dispatch(mutation.getMessagesForSelectedRoomSuccess(payload, hasOlder));
};

// before: the sent time of the oldest message shown when the older page was requested.
export const prependOlderMessages = (payload, hasOlder, before) => (dispatch, getState) => {
  const { messages } = getState().rocketchat;
  // The room's messages were reloaded while this page loaded, so it no longer joins on to the oldest one shown.
  if (messages.length === 0 || sentTimeOf(messages[0]) !== before) {
    return;
  }
  dispatch(mutation.prependOlderMessagesSuccess(payload, hasOlder));
};

// State must be replaced rather than changed in place: components only re-render when the selected state is a new
// object.
const updateRooms = (chatRooms, isTarget, update) => chatRooms.map(room => isTarget(room) ? update(room) : room);

export const selectRoom = (payload) => (dispatch, getState) => {
  // Don't show the previous room's messages under the new room until its history loads.
  if (getState().rocketchat.selectedRoom?.rid !== payload.rid) {
    dispatch(mutation.getMessagesForSelectedRoomSuccess([]));
  }
  dispatch(mutation.selectRoomSuccess(payload));
  const { chatRooms } = getState().rocketchat;
  if (chatRooms.some(room => room.rid === payload.rid && room.unread > 0)) {
    dispatch(mutation.updateUnreadSuccess(updateRooms(chatRooms, room => room.rid === payload.rid, room => ({ ...room, unread: 0 }))));
  }
};

export const appendNewMessage = (payload, socket) => (dispatch, getState) => {
  const { messages, chatRooms, selectedRoom, authUserId, isOnChatPage } = getState().rocketchat;
  const { profile } = getState().auth;
  // selectedRoom outlives the chat page, so only treat it as being read while that page is open.
  const isOpenRoom = isOnChatPage && selectedRoom !== undefined && selectedRoom.rid === payload.rid;

  if (isOpenRoom) {
    markMessagesAsRead(socket, selectedRoom.rid, profile.id);
    // An edited message arrives again with the same id.
    const isEdit = messages.some(msg => msg._id === payload._id);
    dispatch(mutation.appendNewMessageSuccess(isEdit
      ? messages.map(msg => msg._id === payload._id ? payload : msg)
      : [...messages, payload]));
  }

  const listedRoom = chatRooms.find(room => room.rid === payload.rid);

  if (listedRoom) {
    const isLastMessage = listedRoom.lastMessage?._id === payload._id;
    // A message arrives again when it is edited, as a call's message is on each status change. It was already counted,
    // and is only the room's last message if it was before.
    if (payload.isEdited || isLastMessage) {
      if (isLastMessage) {
        dispatch(mutation.updateLastMessageSuccess(updateRooms(chatRooms, room => room.rid === payload.rid, room => ({
          ...room,
          lastMessage: payload
        }))));
      }
      return;
    }

    const isUnread = !isOpenRoom && authUserId !== payload.u._id;
    dispatch(mutation.updateLastMessageSuccess(updateRooms(chatRooms, room => room.rid === payload.rid, room => ({
      ...room,
      unread: isUnread ? room.unread + 1 : room.unread,
      totalMessages: room.totalMessages + 1,
      lastMessage: payload
    }))));
  }
};

export const updateChatUserStatus = (payload) => (dispatch, getState) => {
  const { isOnChatPage, chatRooms } = getState().rocketchat;
  if (isOnChatPage && chatRooms.some(room => room.u._id === payload._id)) {
    dispatch(mutation.updateChatUserStatusSuccess(updateRooms(chatRooms, room => room.u._id === payload._id, room => ({
      ...room,
      u: { ...room.u, status: payload.status }
    }))));
  }
};

export const postAttachmentMessage = (roomId, attachment) => async (dispatch, getState) => {
  const { authToken, authUserId } = getState().rocketchat;
  const data = await Rocketchat.sendAttachmentMessage(roomId, authUserId, authToken, attachment);
  if (data.success) {
    dispatch(mutation.sendAttachmentMessagesSuccess());
    // rooms.mediaConfirm returns the message it created; messageId is undefined if it doesn't.
    return { success: true, messageId: data.message?._id };
  } else {
    dispatch(mutation.sendAttachmentMessagesFail());
    dispatch(showErrorNotification('toast_title.error_message', data.error));
    return { success: false };
  }
};

export const sendPodcastNotification = (payload) => async () => {
  await Firebase.sendPodcastNotification(payload);
};

export const getCallAccessToken = (roomId) => async (dispatch) => {
  const data = await Therapist.getCallAccessToken(roomId);
  if (data.success) {
    dispatch(mutation.getCallAccessTokenSuccess(data.token));
    return true;
  } else {
    dispatch(mutation.getCallAccessTokenFail());
    dispatch(showErrorNotification('toast_title.error_message', data.error));
    return false;
  }
};
