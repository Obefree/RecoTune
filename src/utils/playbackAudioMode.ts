import { setAudioModeAsync } from 'expo-audio';

export type LegacyAudioMode = {
  allowsBackgroundRecording?: boolean;
  allowsRecordingIOS?: boolean;
  allowsRecording?: boolean;
  playsInSilentModeIOS?: boolean;
  playsInSilentMode?: boolean;
  staysActiveInBackground?: boolean;
  shouldPlayInBackground?: boolean;
  interruptionModeIOS?: number;
  interruptionModeAndroid?: number;
  interruptionMode?: 'doNotMix' | 'duckOthers' | 'mixWithOthers' | number;
  shouldDuckAndroid?: boolean;
  playThroughEarpieceAndroid?: boolean;
  shouldRouteThroughEarpiece?: boolean;
};

function interruptionOf(mode: LegacyAudioMode): 'doNotMix' | 'duckOthers' | 'mixWithOthers' {
  const v = mode.interruptionMode ?? mode.interruptionModeIOS ?? mode.interruptionModeAndroid;
  if (v === 'duckOthers' || v === 2) return 'duckOthers';
  if (v === 'mixWithOthers' || v === 0) return 'mixWithOthers';
  return 'doNotMix';
}

// The native session is global. Changing to playback while preparing a recorder
// can detach its Android service or disable the iOS microphone.
let captureOwner: object | null = null;

export function claimCapture(owner: object) {
  if (captureOwner) throw new Error('Микрофон уже занят записью. Сначала остановите её.');
  captureOwner = owner;
}

export function releaseCapture(owner: object) {
  if (captureOwner === owner) captureOwner = null;
}

export function captureInProgress() {
  return captureOwner !== null;
}

/** Map expo-av session keys onto expo-audio setAudioModeAsync. */
export async function setMappedAudioModeAsync(mode: LegacyAudioMode, owner?: object): Promise<void> {
  if (captureOwner && owner !== captureOwner) return;
  const allowsRecording = mode.allowsRecording ?? mode.allowsRecordingIOS ?? false;
  await setAudioModeAsync({
    allowsRecording,
    playsInSilentMode: mode.playsInSilentMode ?? mode.playsInSilentModeIOS ?? true,
    shouldPlayInBackground: mode.shouldPlayInBackground ?? mode.staysActiveInBackground ?? false,
    interruptionMode: interruptionOf(mode),
    shouldRouteThroughEarpiece: mode.shouldRouteThroughEarpiece ?? mode.playThroughEarpieceAndroid ?? false,
    allowsBackgroundRecording: allowsRecording && mode.allowsBackgroundRecording === true,
  });
}

/** Audio session for music playback (Player, Recorder preview, Studio solo/playAll). */
export async function applyPlaybackAudioMode(): Promise<void> {
  try {
    await setMappedAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      interruptionMode: 'doNotMix',
      playThroughEarpieceAndroid: false,
    });
  } catch {
    // Non-fatal: playback may still work with the current session mode.
  }
}
