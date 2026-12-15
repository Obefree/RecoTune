import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { Audio } from '../utils/audio';

const KEEP_AWAKE_TAG = 'recotune-recording';

export interface RecordingBackgroundOptions {
  isRecording: boolean;
  isRecordingRef: React.MutableRefObject<boolean>;
  recRef: React.MutableRefObject<Audio.Recording | null>;
  /** True while user pressed STOP (ignore isDoneRecording from stopAndUnloadAsync) */
  stoppingRef?: React.MutableRefObject<boolean>;
  onInBackgroundChange?: (inBackground: boolean) => void;
  /** OS or expo-av stopped the mic while UI still shows REC */
  onRecordingInterrupted?: () => void;
}

// The selected session must stay unchanged, including after a foreground retry.
export function useRecordingBackground({
  isRecording,
  isRecordingRef,
  recRef,
  stoppingRef,
  onInBackgroundChange,
  onRecordingInterrupted,
}: RecordingBackgroundOptions): void {
  const interruptedRef = useRef(onRecordingInterrupted);
  interruptedRef.current = onRecordingInterrupted;

  useEffect(() => {
    if (!isRecording) {
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      onInBackgroundChange?.(false);
      return;
    }

    void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});

    const rec = recRef.current;
    if (rec) {
      rec.setOnRecordingStatusUpdate(status => {
        if (!isRecordingRef.current || stoppingRef?.current) return;
        if (status.isDoneRecording) {
          interruptedRef.current?.();
        }
      });
    }

    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (!isRecordingRef.current) return;
      const bg = next === 'background' || next === 'inactive';
      onInBackgroundChange?.(bg);
    });

    return () => {
      sub.remove();
      rec?.setOnRecordingStatusUpdate(null);
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      onInBackgroundChange?.(false);
    };
  }, [isRecording, isRecordingRef, recRef, onInBackgroundChange]);
}
