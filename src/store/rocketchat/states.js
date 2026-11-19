export const initialState = {
  chatRooms: [],
  therapistChatRooms: [],
  messages: [],
  // Whether the open room has messages older than the ones loaded, and whether they are being loaded.
  hasOlderMessages: false,
  isLoadingOlderMessages: false,
  // Messages the user sent that the server hasn't confirmed yet, for any room.
  pendingMessages: [],
  isChatConnected: false,
  isOnChatPage: false,
  subscribeIds: undefined,
  authToken: undefined,
  authUserId: undefined,
  tokenExpiredAt: null,
  selectedRoom: undefined,
  videoCall: undefined,
  callAccessToken: undefined,
  hasStartedCall: false,
  hasAcceptedCall: false,
  showIncomingCall: false,
  showAcceptedCall: false,
};
