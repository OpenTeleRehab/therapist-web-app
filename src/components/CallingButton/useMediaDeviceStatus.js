import { useCallback, useEffect, useRef, useState } from 'react';

export const DEVICE_STATUS = {
  // Not known yet, e.g. while the permission prompt is open.
  CHECKING: 'checking',
  AVAILABLE: 'available',
  // No usable device: none connected, another app holds it, or the OS blocks the browser from it.
  UNAVAILABLE: 'unavailable',
  // Access was refused, but the browser can still ask again (e.g. the prompt was dismissed rather than blocked).
  NEEDS_PERMISSION: 'needs_permission',
  // The site's permission is blocked; only the user can change it, in the browser's site settings.
  DENIED: 'denied'
};

// constraints and deviceKind are what the button checks; permissionNames are every permission its call needs, so a video
// call also needs the microphone.
const MEDIA_TYPES = {
  audio: { constraints: { audio: true }, permissionNames: ['microphone'], deviceKind: 'audioinput' },
  video: { constraints: { video: true }, permissionNames: ['camera', 'microphone'], deviceKind: 'videoinput' }
};

// The media's PermissionStatus, or undefined where the Permissions API can't tell (it is missing, or, like older
// Firefox, throws for 'camera' and 'microphone').
const queryPermission = async (name) => {
  try {
    return await navigator.permissions?.query({ name });
  } catch (e) {
    return undefined;
  }
};

// Whether an input device of the kind is connected. It doesn't need permission or turn the device on.
const hasDevice = async (kind) => {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.some(device => device.kind === kind);
  } catch (e) {
    return false;
  }
};

const OPEN_RESULT = { OPENED: 'opened', REFUSED: 'refused', FAILED: 'failed' };

// Opens the media and releases it straight away. Prompts for permission when it is undecided (TRA-822).
const openMedia = async (constraints) => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    stream.getTracks().forEach(track => {
      track.stop();
    });
    return OPEN_RESULT.OPENED;
  } catch (e) {
    // NotAllowedError: access was refused, by the user, the browser or the OS. Anything else: no usable device.
    return e?.name === 'NotAllowedError' ? OPEN_RESULT.REFUSED : OPEN_RESULT.FAILED;
  }
};

const notEnabled = async () => DEVICE_STATUS.UNAVAILABLE;

// One state for several permissions: denied if any is blocked, granted only if all are, otherwise undecided (or unknown).
const combinedState = (permissions) => {
  if (permissions.some(permission => permission?.state === 'denied')) {
    return 'denied';
  }
  if (permissions.length && permissions.every(permission => permission?.state === 'granted')) {
    return 'granted';
  }
  return permissions.find(permission => permission?.state)?.state;
};

const queryPermissions = (names) => Promise.all(names.map(queryPermission));

/**
 * Tracks whether the microphone, or the camera for video, can be used for a call.
 *
 * On mount it opens the media, which prompts for permission if it is undecided (TRA-822); opening it even when
 * permission is granted catches a device that is busy or blocked by the OS. A video call also needs the microphone, so
 * the camera's status is denied while either permission is blocked. Afterwards it re-checks, without prompting, when a
 * permission changes or a device is plugged in or removed.
 *
 * verifyAccess() opens the media a call needs (the microphone, plus the camera for video), prompting if needed, and
 * resolves to the resulting status. If the hook unmounts, or starts over for other arguments, before that finishes, it
 * resolves to CHECKING instead: the click it was for no longer applies, so no call may start from it.
 *
 * @param {boolean} isVideo Check the camera rather than the microphone.
 * @param {boolean} enabled False when calling can't work in this browser, so the media isn't asked for at all.
 */
const useMediaDeviceStatus = (isVideo, enabled) => {
  const [status, setStatus] = useState(DEVICE_STATUS.CHECKING);
  const verifyRef = useRef(notEnabled);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const { constraints, permissionNames, deviceKind } = MEDIA_TYPES[isVideo ? 'video' : 'audio'];
    const callConstraints = { audio: true, video: isVideo };
    let cancelled = false;
    let latestCheck = 0;
    let current = DEVICE_STATUS.CHECKING;
    let permissions = [];

    // Applies a check's result unless a newer check started or the component unmounted, which make it stale.
    const apply = (run, next) => {
      if (!cancelled && run === latestCheck) {
        current = next;
        setStatus(next);
      }
      return next;
    };

    const open = async (mediaConstraints) => {
      const result = await openMedia(mediaConstraints);
      if (result === OPEN_RESULT.OPENED) {
        return DEVICE_STATUS.AVAILABLE;
      }
      if (result === OPEN_RESULT.FAILED) {
        return DEVICE_STATUS.UNAVAILABLE;
      }
      // Query afresh: the stored states may not have caught up with the refusal yet. Either permission may be the one
      // refused, e.g. a blocked microphone when a video call opens the camera too.
      const fresh = await queryPermissions(permissionNames);
      return combinedState(fresh) === 'denied' ? DEVICE_STATUS.DENIED : DEVICE_STATUS.NEEDS_PERMISSION;
    };

    // May prompt, so it only runs on mount and when the user clicks the button.
    const openAndApply = async (mediaConstraints) => {
      const run = ++latestCheck;
      const next = combinedState(permissions) === 'denied' ? DEVICE_STATUS.DENIED : await open(mediaConstraints);
      return apply(run, next);
    };

    // Runs on browser events, so it must not prompt, and it checks the device list rather than opening the device,
    // which would flash the camera light and fail while a call is using it.
    const recheck = async () => {
      const run = ++latestCheck;
      const state = combinedState(permissions);
      let next;
      if (state === 'denied') {
        next = DEVICE_STATUS.DENIED;
      } else if (state !== 'granted' && [DEVICE_STATUS.DENIED, DEVICE_STATUS.NEEDS_PERMISSION].includes(current)) {
        // Access was refused and still isn't granted. A device event says nothing about that, and a permission reset
        // (denied to prompt) means the browser can ask again.
        next = DEVICE_STATUS.NEEDS_PERMISSION;
      } else {
        next = await hasDevice(deviceKind) ? DEVICE_STATUS.AVAILABLE : DEVICE_STATUS.UNAVAILABLE;
      }
      apply(run, next);
    };

    verifyRef.current = async () => {
      const next = await openAndApply(callConstraints);
      // The prompt can stay open for as long as the user leaves it, and the page may have moved on meanwhile.
      return cancelled ? DEVICE_STATUS.CHECKING : next;
    };
    setStatus(DEVICE_STATUS.CHECKING);

    queryPermissions(permissionNames).then((results) => {
      if (cancelled) {
        return;
      }
      // A browser may return the same status object for each query; listen to each object once.
      permissions = [...new Set(results)];
      permissions.forEach(permission => permission?.addEventListener('change', recheck));
      navigator.mediaDevices.addEventListener?.('devicechange', recheck);
      openAndApply(constraints);
    });

    return () => {
      cancelled = true;
      verifyRef.current = notEnabled;
      permissions.forEach(permission => permission?.removeEventListener('change', recheck));
      navigator.mediaDevices?.removeEventListener?.('devicechange', recheck);
    };
  }, [isVideo, enabled]);

  const verifyAccess = useCallback(() => verifyRef.current(), []);

  return { status, verifyAccess };
};

export default useMediaDeviceStatus;
