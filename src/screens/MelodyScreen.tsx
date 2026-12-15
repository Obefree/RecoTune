import { captureInProgress } from '../utils/playbackAudioMode';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated,
  FlatList, useWindowDimensions, Switch, ActivityIndicator, Alert,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { ScrollView } from 'react-native-gesture-handler';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Audio, startMetronomeClick, stopMetronomeClick } from '../utils/audio';
import WebView from 'react-native-webview';

import TunerEngine, { PitchMessage } from '../components/TunerEngine';
import MelodyPlayerEngine, {
  type MelodyInstrument,
  type MelodyPlayerHandle,
} from '../components/MelodyPlayerEngine';
import MetronomeBar from '../components/MetronomeBar';
import { applyPlaybackAudioMode } from '../utils/playbackAudioMode';
import {
  buildMelodyPlaybackPayload,
  buildMelodyPlaybackPayloadFromSegments,
  buildStaffPlaybackTimings,
  chordSegmentsForPlayback,
  getMelodyPlaybackTotalMs,
  MELODY_PLAYBACK,
  staffIndicesPerPlaybackNote,
} from '../utils/melodyPlayback';
import {
  isTranscriptionConfidenceOk,
  segmentsFromBasicPitchNotes,
  segmentsToRegisteredEvents,
  transcribeFromPitchFrames,
  type TranscriptionResult,
} from '../utils/melodyTranscription';
import { analyzeRecordingUri } from '../recognition/snippetAnalyzerBridge';
import { listRecognitionSnippetFiles } from '../recognition/snippets';
import {
  probeStemServer,
  transcribeMelodyOnServer,
  StemSeparateError,
} from '../providers/stemSeparateClient';
import { resolveStemSeparateUrlDetailed, stemSeparateSetupHint } from '../providers/stemSeparateUrl';
import type { MelodyPlayerMessage } from '../components/MelodyPlayerEngine';
import { centsToColor, frequencyToNote } from '../utils/noteUtils';
import SungNoteStrip from '../components/SungNoteStrip';
import MelodyPitchChart from '../components/MelodyPitchChart';
import MelodyAnalysisPanel from '../components/MelodyAnalysisPanel';
import DualStaffView from '../components/DualStaffView';
import { useLocale } from '../context/LocaleContext';
import { useSungNoteHistory } from '../hooks/useSungNoteHistory';
import { estimateKey, estimateRhythm } from '../utils/melodyAnalysis';
import { clampMetronomeBpm, METRONOME_BPM_DEFAULT } from '../utils/metronomeClick';
import {
  quantizeNotesToKey,
  quantizeLabels,
  quantizeChanges,
  keyFromEstimate,
  asStaffNotes,
  annotateScaleDegrees,
} from '../utils/melodyKeyQuantize';
import {
  suggestMelodyChords,
  chordStripText,
  chordSymbols,
  chordsFromAppliedSymbols,
  type SuggestedChord,
} from '../utils/melodyChords';
import {
  listSavedMelodies,
  loadMelodyFile,
  saveMelodyFile,
  updateMelodyFile,
  type SavedMelodyMeta,
} from '../utils/melodyStorage';
import { importStemsToStudio, STUDIO_AUDIO_DIR } from '../utils/studioImport';

/** Display/chart smoothing — raw pitch still goes to detector + pitchFrames for contour. */
const DISPLAY_EMA = 0.20;
const CHART_PAD = 32 + 16;

interface NoteState { name: string; octave: number; cents: number; frequency: number }

export default function MelodyScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<{ Studio: undefined }>>();
  const insets = useSafeAreaInsets();
  const { width: windowW } = useWindowDimensions();
  const { t } = useLocale();
  const chartPlotWidth = windowW - CHART_PAD - 30;

  const [isActive, setIsActive] = useState(false);
  const [note, setNote] = useState<NoteState | null>(null);
  const [frequency, setFrequency] = useState<number | null>(null);
  const [signalLevel, setSignalLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [savedMelodies, setSavedMelodies] = useState<SavedMelodyMeta[]>([]);
  const [selectedMelodyId, setSelectedMelodyId] = useState<string | null>(null);
  const [fitToKey, setFitToKey] = useState(true);
  const [showRoman, setShowRoman] = useState(false);
  const [showStaff, setShowStaff] = useState(true);
  const [appliedChords, setAppliedChords] = useState<string[] | null>(null);
  const [suggestedChords, setSuggestedChords] = useState<SuggestedChord[]>([]);
  const [isPlayingMelody, setIsPlayingMelody] = useState(false);
  const [playbackElapsedMs, setPlaybackElapsedMs] = useState(0);
  const [playbackNoteIndex, setPlaybackNoteIndex] = useState(-1);
  const [quantizeRhythm, setQuantizeRhythm] = useState(false);
  const [instrument, setInstrument] = useState<MelodyInstrument>('piano');
  const [fileImport, setFileImport] = useState<TranscriptionResult | null>(null);
  const [humContour, setHumContour] = useState<TranscriptionResult | null>(null);
  const [fileImportBusy, setFileImportBusy] = useState(false);
  const [humImportBusy, setHumImportBusy] = useState(false);
  const [fileImportHint, setFileImportHint] = useState<string | null>(null);
  const [studioImportBusy, setStudioImportBusy] = useState(false);

  const webViewRef = useRef<WebView<object>>(null);
  const playerRef = useRef<MelodyPlayerHandle>(null);
  const [clickOn, setClickOn] = useState(false);
  const [clickBpm, setClickBpm] = useState(METRONOME_BPM_DEFAULT);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const signalAnim = useRef(new Animated.Value(0)).current;
  const pulseLoop = useRef<Animated.CompositeAnimation | null>(null);
  const smoothedFreqRef = useRef<number | null>(null);

  const {
    pitchHistory,
    chartLayoutOriginTs,
    pitchFrames,
    registeredEvents,
    feed: feedSungNote,
    reset: resetSungNotes,
    beginRecording: beginChartRecording,
    endRecording: endChartRecording,
    loadSnapshot,
    getPitchFrames,
  } = useSungNoteHistory();

  const transcription = useMemo(
    () => fileImport ?? humContour ?? transcribeFromPitchFrames(pitchFrames),
    [fileImport, humContour, pitchFrames],
  );

  const contourSource = fileImport ? 'basic-pitch' : humContour ? 'напев' : 'микрофон';

  /**
   * Single recognition path: pitch-frame contour is the source of truth. Fresh
   * segments (mic / hum / basic-pitch) always drive notes, staff and playback.
   * `registeredEvents` is only the loaded-from-storage fallback (saved melodies
   * have no pitch frames). No confidence-gated swap between detectors — that was
   * the run-to-run variance ("наслоение разных функций").
   */
  const useContourRecognition = transcription.segments.length > 0;

  const activeEvents = useMemo(() => {
    if (useContourRecognition) {
      return segmentsToRegisteredEvents(transcription.segments);
    }
    return registeredEvents;
  }, [useContourRecognition, transcription.segments, registeredEvents]);

  const segmentOverlays = useMemo(
    () =>
      transcription.segments.map(s => ({
        startMs: s.startMs,
        endMs: s.endMs,
        midi: s.midi,
        note: s.noteName,
        octave: s.octave,
        confidence: s.confidenceMean,
      })),
    [transcription.segments],
  );

  const stripNotes = useMemo(
    () => activeEvents.map(e => ({
      name: e.name,
      octave: e.octave,
      midi: e.midi,
      freq: e.freq,
      ts: e.ts,
    })),
    [activeEvents],
  );

  const keyEst = useMemo(() => estimateKey(activeEvents), [activeEvents]);

  const quantizeInputs = useMemo(
    () => activeEvents.map(e => ({ name: e.name, octave: e.octave, midi: e.midi })),
    [activeEvents],
  );

  const quantizedNotes = useMemo(() => {
    if (!fitToKey || activeEvents.length === 0) return [];
    const key = keyFromEstimate(keyEst);
    return quantizeNotesToKey(quantizeInputs, key);
  }, [fitToKey, activeEvents.length, quantizeInputs, keyEst]);

  const eventTimestamps = useMemo(
    () => activeEvents.map(e => e.ts),
    [activeEvents],
  );

  const chordSuggestions = useMemo(() => {
    if (suggestedChords.length > 0) return suggestedChords;
    if (activeEvents.length === 0 || !keyEst) return [];
    const forChords = annotateScaleDegrees(quantizeInputs, keyEst);
    return suggestMelodyChords(forChords, keyEst, 6, eventTimestamps);
  }, [suggestedChords, activeEvents.length, keyEst, quantizeInputs, eventTimestamps]);

  const staffNotes = useMemo(() => {
    if (activeEvents.length === 0) return [];
    if (fitToKey && quantizedNotes.length > 0) return quantizedNotes;
    return asStaffNotes(quantizeInputs);
  }, [activeEvents.length, fitToKey, quantizedNotes, quantizeInputs]);

  const activeChords = appliedChords ?? (chordSuggestions.length ? chordSymbols(chordSuggestions) : null);

  const staffChords = useMemo(() => {
    if (chordSuggestions.length > 0) return chordSuggestions;
    if (appliedChords?.length && staffNotes.length > 0) {
      return chordsFromAppliedSymbols(appliedChords, staffNotes.length, eventTimestamps);
    }
    return [];
  }, [chordSuggestions, appliedChords, staffNotes.length, eventTimestamps]);

  const refreshSaved = useCallback(async () => {
    const list = await listSavedMelodies();
    setSavedMelodies(list);
  }, []);

  useEffect(() => {
    if (isActive) {
      pulseLoop.current = Animated.loop(Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]));
      pulseLoop.current.start();
    } else {
      pulseLoop.current?.stop();
      Animated.timing(pulseAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    }
  }, [isActive]);

  useEffect(() => {
    Animated.timing(signalAnim, { toValue: signalLevel, duration: 80, useNativeDriver: false }).start();
  }, [signalLevel]);

  const handleMessage = useCallback((msg: PitchMessage) => {
    if (msg.type === 'ready') {
      setError(null);
    } else if (msg.type === 'pitch' && msg.frequency && msg.note) {
      const stable = msg.stableFrequency ?? msg.frequency;
      const raw = msg.rawFrequency ?? stable;
      const prevF = smoothedFreqRef.current;
      const freq = prevF == null ? stable : DISPLAY_EMA * stable + (1 - DISPLAY_EMA) * prevF;
      smoothedFreqRef.current = freq;

      const info = frequencyToNote(freq);
      const rawInfo = frequencyToNote(raw);
      const stableInfo = frequencyToNote(stable);
      const n: NoteState = {
        name: info.name,
        octave: info.octave,
        cents: info.cents,
        frequency: freq,
      };
      setFrequency(freq);
      setNote(n);
      setSignalLevel(msg.signal ?? 0);
      feedSungNote({
        frequency: stable,
        frameFrequency: raw,
        chartFrequency: stable,
        signal: msg.signal ?? 0,
        cents: stableInfo.cents,
        frameCents: rawInfo.cents,
        yinConfidence: msg.yinConfidence,
        ts: msg.t,
      });
    } else if (msg.type === 'signal') {
      feedSungNote({ frequency: null, signal: msg.signal ?? 0, ts: msg.t });
      smoothedFreqRef.current = null;
      setNote(null);
      setFrequency(null);
      setSignalLevel(msg.signal ?? 0);
    } else if (msg.type === 'silent') {
      feedSungNote({ frequency: null, signal: 0, ts: msg.t });
      smoothedFreqRef.current = null;
      setNote(null);
      setFrequency(null);
      setSignalLevel(0);
    } else if (msg.type === 'error') {
      setError(msg.message ?? t('micError'));
      setIsActive(false);
    }
  }, [t, feedSungNote]);

  const handleClearNotes = useCallback(() => {
    setFileImport(null);
    setHumContour(null);
    setFileImportHint(null);
    resetSungNotes();
  }, [resetSungNotes]);

  const applyHumTranscription = useCallback((result: TranscriptionResult, hint: string) => {
    if (result.segments.length === 0) {
      setError('Ноты не распознаны — напой громче или длиннее фразу');
      return;
    }
    const events = segmentsToRegisteredEvents(result.segments);
    setSelectedMelodyId(null); setAppliedChords(null); setSuggestedChords([]);
    setHumContour(result);
    setFileImport(null);
    setShowStaff(true);
    loadSnapshot({
      notes: events.map(e => ({
        name: e.name,
        octave: e.octave,
        midi: e.midi,
        freq: e.freq,
        ts: e.ts,
        confidence: e.confidence,
      })),
      pitchHistory: [],
      registeredEvents: events,
    });
    setFileImportHint(hint);
    setError(null);
  }, [loadSnapshot]);

  const start = useCallback(async () => {
    if (captureInProgress()) {
      setError('Микрофон занят записью. Сначала остановите её.');
      return;
    }
    const { status } = await Audio.requestPermissionsAsync();
    if (status !== 'granted') {
      setError(t('micDenied'));
      return;
    }
    setError(null);
    setFileImport(null);
    setHumContour(null);
    setFileImportHint(null);
    smoothedFreqRef.current = null;
    setSelectedMelodyId(null); setAppliedChords(null); setSuggestedChords([]);
    beginChartRecording();
    setIsActive(true);
  }, [t, beginChartRecording]);

  const resetPlaybackVisual = useCallback(() => {
    setPlaybackElapsedMs(0);
    setPlaybackNoteIndex(-1);
  }, []);

  const stopMelodyPlayback = useCallback(() => {
    playerRef.current?.stopMelody();
    setIsPlayingMelody(false);
    resetPlaybackVisual();
  }, [resetPlaybackVisual]);

  const stop = useCallback(() => {
    endChartRecording();
    stopMelodyPlayback();
    webViewRef.current?.injectJavaScript('window.stopTuner && window.stopTuner(); true;');
    smoothedFreqRef.current = null;
    setIsActive(false);
    setNote(null);
    setFrequency(null);
    setSignalLevel(0);
    const result = transcribeFromPitchFrames(getPitchFrames());
    if (result.segments.length > 0) {
      applyHumTranscription(result, `Напев: ${result.segments.length} нот`);
    }
  }, [stopMelodyPlayback, endChartRecording, getPitchFrames, applyHumTranscription]);

  const handleImportFromFile = useCallback(async () => {
    if (fileImportBusy) return;
    const pick = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
    if (pick.canceled || !pick.assets?.[0]?.uri) return;

    const resolved = resolveStemSeparateUrlDetailed();
    if (!resolved.transcribeUrl) {
      setError(`Сервер не найден.\n\n${stemSeparateSetupHint()}\n\nПока доступен только микрофон (START).`);
      return;
    }

    setFileImportBusy(true);
    setError(null);
    setFileImportHint('Проверка сервера…');
    try {
      const health = await probeStemServer(resolved.separateUrl);
      if (!health.ok) {
        throw new StemSeparateError(
          `Сервер на ПК недоступен (${resolved.sourceLabel}).\n\n${stemSeparateSetupHint()}\n\nИспользуйте микрофон (START).`,
          { code: 'SERVER_DOWN' },
        );
      }
      if (!health.basic_pitch) {
        throw new StemSeparateError(
          (health.basicPitchError || 'basic-pitch не установлен на ПК')
          + '\n\npip install basic-pitch\n\nИспользуйте микрофон (START).',
          { code: 'BASIC_PITCH_NOT_INSTALLED' },
        );
      }

      stop();
      const notes = await transcribeMelodyOnServer(
        resolved.transcribeUrl,
        pick.assets[0].uri,
        msg => setFileImportHint(msg),
      );
      const result = segmentsFromBasicPitchNotes(notes);
      if (result.segments.length === 0) {
        throw new StemSeparateError('Ноты не распознаны', { code: 'EMPTY_NOTES' });
      }

      const events = segmentsToRegisteredEvents(result.segments);
      setSelectedMelodyId(null); setAppliedChords(null); setSuggestedChords([]);
      setFileImport(result);
      setHumContour(null);
      setShowStaff(true);
      loadSnapshot({
        notes: events.map(e => ({
          name: e.name,
          octave: e.octave,
          midi: e.midi,
          freq: e.freq,
          ts: e.ts,
          confidence: e.confidence,
        })),
        pitchHistory: [],
        registeredEvents: events,
      });
      setFileImportHint(`Из файла: ${result.segments.length} нот (basic-pitch)`);
    } catch (e) {
      setFileImport(null);
      setHumContour(null);
      setFileImportHint(null);
      const msg = e instanceof StemSeparateError
        ? e.message
        : e instanceof Error
          ? e.message
          : String(e);
      setError(msg);
    } finally {
      setFileImportBusy(false);
    }
  }, [fileImportBusy, loadSnapshot, stop]);

  const analyzeHumUri = useCallback(async (uri: string, label: string) => {
    setHumImportBusy(true);
    setError(null);
    setFileImportHint('Анализ напева…');
    try {
      stop();
      const analysis = await analyzeRecordingUri(uri, 12);
      const result = analysis.transcription;
      if (!result) throw new Error('Не удалось прочитать аудиофайл для анализа');
      const keyPart = analysis.estimatedKey ? ` · ${analysis.estimatedKey}` : '';
      const bpmPart = analysis.bpm > 0 ? ` · ~${analysis.bpm} BPM` : '';
      applyHumTranscription(result, `${label}: ${result.segments.length} нот${keyPart}${bpmPart}`);
    } catch (e) {
      setHumContour(null);
      setFileImportHint(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setHumImportBusy(false);
    }
  }, [applyHumTranscription, stop]);

  const handleImportHumSnippet = useCallback(async () => {
    if (humImportBusy || fileImportBusy) return;
    const snippets = await listRecognitionSnippetFiles();
    if (snippets.length === 0) {
      const pick = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      if (pick.canceled || !pick.assets?.[0]?.uri) return;
      await analyzeHumUri(pick.assets[0].uri, 'Напев из файла');
      return;
    }
    if (snippets.length === 1) {
      await analyzeHumUri(snippets[0].uri, 'Напев (запись НАЙТИ)');
      return;
    }
    Alert.alert(
      'Напев из записи',
      'Выберите сниппет с вкладки НАЙТИ',
      [
        ...snippets.slice(0, 5).map(s => ({
          text: s.name.replace(/^rec_/, '').slice(0, 28),
          onPress: () => { void analyzeHumUri(s.uri, 'Напев (запись НАЙТИ)'); },
        })),
        {
          text: 'Другой файл…',
          onPress: () => {
            void (async () => {
              const pick = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
              if (pick.canceled || !pick.assets?.[0]?.uri) return;
              await analyzeHumUri(pick.assets[0].uri, 'Напев из файла');
            })();
          },
        },
        { text: 'Отмена', style: 'cancel' },
      ],
    );
  }, [humImportBusy, fileImportBusy, analyzeHumUri]);

  const handleMicHumContour = useCallback(() => {
    if (isActive || pitchFrames.length < 3) return;
    const result = transcribeFromPitchFrames(pitchFrames);
    if (!isTranscriptionConfidenceOk(result)) {
      setError('Мало устойчивого напева — запишите START → STOP ещё раз');
      return;
    }
    applyHumTranscription(result, `Напев с микрофона: ${result.segments.length} нот`);
  }, [isActive, pitchFrames, applyHumTranscription]);

  const rhythmEst = useMemo(() => estimateRhythm(activeEvents), [activeEvents]);

  const toggleClick = useCallback(() => {
    if (clickOn) {
      stopMetronomeClick();
      setClickOn(false);
      return;
    }
    const bpm = clampMetronomeBpm(rhythmEst?.bpmApprox ?? clickBpm);
    setClickBpm(bpm);
    void startMetronomeClick(bpm).then(ok => setClickOn(!!ok)).catch(() => setClickOn(false));
  }, [clickOn, clickBpm, rhythmEst?.bpmApprox]);

  const bumpClickBpm = useCallback((delta: number) => {
    const next = clampMetronomeBpm(clickBpm + delta);
    setClickBpm(next);
    if (clickOn) void startMetronomeClick(next);
  }, [clickBpm, clickOn]);

  const playbackPitchHistory = useMemo(
    () => pitchHistory.map(p => ({ ts: p.ts, midi: p.midi })),
    [pitchHistory],
  );

  const playbackPayload = useMemo(() => {
    const chordSegs = appliedChords?.length
      ? chordSegmentsForPlayback(appliedChords, chordSuggestions, activeEvents.length, eventTimestamps)
      : [];
    const playOpts = {
      bpmApprox: quantizeRhythm ? (rhythmEst?.bpmApprox ?? null) : null,
      quantizeRhythm,
      pitchHistory: playbackPitchHistory,
    };

    if (useContourRecognition && transcription.segments.length > 0) {
      const playSegments = transcription.segments.map(s => ({
        startMs: s.startMs,
        endMs: s.endMs,
        midi: s.midi,
      }));
      return buildMelodyPlaybackPayloadFromSegments(
        playSegments,
        fitToKey,
        quantizedNotes,
        activeEvents.length,
        chordSegs,
        playOpts,
      );
    }

    return buildMelodyPlaybackPayload(
      fitToKey,
      quantizedNotes,
      registeredEvents,
      chordSegs,
      playOpts,
    );
  }, [
    fitToKey,
    quantizedNotes,
    registeredEvents,
    activeEvents.length,
    appliedChords,
    chordSuggestions,
    rhythmEst,
    quantizeRhythm,
    eventTimestamps,
    playbackPitchHistory,
    useContourRecognition,
    transcription.segments,
  ]);

  const openMelodyInStudio = useCallback(async () => {
    if (!playbackPayload.notes.length || isActive || studioImportBusy) return;
    if (!playerRef.current) {
      setError('Движок воспроизведения не готов');
      return;
    }
    setStudioImportBusy(true);
    setError(null);
    try {
      await FileSystem.makeDirectoryAsync(STUDIO_AUDIO_DIR, { intermediates: true });
      stopMelodyPlayback();
      const { b64 } = await playerRef.current.renderMelodyWav(playbackPayload, instrument);
      const uri = `${STUDIO_AUDIO_DIR}melody_bp_${Date.now()}.wav`;
      await FileSystem.writeAsStringAsync(uri, b64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      try {
        await importStemsToStudio([{ uri, label: 'Мелодия' }], 'Мелодия', 'new');
      } finally {
        await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
      }
      navigation.navigate('Studio');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStudioImportBusy(false);
    }
  }, [isActive, studioImportBusy, playbackPayload, navigation, instrument, stopMelodyPlayback]);

  const playbackTotalMs = useMemo(
    () => getMelodyPlaybackTotalMs(playbackPayload.notes, playbackPayload.chords),
    [playbackPayload],
  );

  const staffPlaybackTimings = useMemo(
    () =>
      buildStaffPlaybackTimings(
        staffNotes.length,
        playbackPayload.notes,
        activeEvents,
      ),
    [staffNotes.length, playbackPayload.notes, activeEvents],
  );

  const playbackStaffGroups = useMemo(
    () => staffIndicesPerPlaybackNote(activeEvents),
    [activeEvents],
  );

  const activeStaffIndices = useMemo(() => {
    if (!isPlayingMelody || playbackNoteIndex < 0) return undefined;
    return playbackStaffGroups[playbackNoteIndex];
  }, [isPlayingMelody, playbackNoteIndex, playbackStaffGroups]);

  const playbackUsesQuantized = playbackPayload.pitchSource === 'quantized';
  const fewNotesWarning = activeEvents.length > 0
    && activeEvents.length < MELODY_PLAYBACK.MIN_NOTES_WARNING;
  const singleNoteHint = activeEvents.length === 1;
  const quantizeMismatch = fitToKey
    && quantizedNotes.length > 0
    && quantizedNotes.length !== activeEvents.length;

  const handlePlayMelody = useCallback(async () => {
    if (isPlayingMelody) {
      stopMelodyPlayback();
      return;
    }
    if (playbackPayload.notes.length === 0) return;
    await applyPlaybackAudioMode();
    resetPlaybackVisual();
    setIsPlayingMelody(true);
    playerRef.current?.playMelody(playbackPayload, instrument);
  }, [isPlayingMelody, playbackPayload, instrument, stopMelodyPlayback, resetPlaybackVisual]);

  const handlePlayerMessage = useCallback((msg: MelodyPlayerMessage) => {
    if (msg.type === 'progress') {
      setPlaybackElapsedMs(msg.elapsedMs ?? 0);
      if (msg.noteIndex != null) setPlaybackNoteIndex(msg.noteIndex);
    } else if (msg.type === 'noteStart') {
      if (msg.index != null) setPlaybackNoteIndex(msg.index);
      if (msg.startMs != null) setPlaybackElapsedMs(msg.startMs);
    } else if (msg.type === 'done' || msg.type === 'error') {
      setIsPlayingMelody(false);
      resetPlaybackVisual();
    }
  }, [resetPlaybackVisual]);

  useEffect(() => {
    if (isActive || fileImport || humContour) return;
    if (pitchFrames.length < 3) return;
    const result = transcribeFromPitchFrames(pitchFrames);
    if (isTranscriptionConfidenceOk(result)) setShowStaff(true);
  }, [isActive, pitchFrames.length, fileImport, humContour]);

  useFocusEffect(
    useCallback(() => {
      refreshSaved();
      return () => {
        stop();
        stopMetronomeClick();
        setClickOn(false);
      };
    }, [refreshSaved, stop]),
  );

  const handleSaveMelody = useCallback(async () => {
    if (activeEvents.length === 0) return;
    const rhythm = estimateRhythm(activeEvents);
    const name = `${t('melodyDefaultName')} ${new Date().toLocaleString()}`;
    const q = fitToKey && keyEst ? quantizeNotesToKey(quantizeInputs, keyEst) : undefined;
    const chords = activeChords ?? undefined;
    try {
      const saved = await saveMelodyFile({
        name,
        transcription: useContourRecognition ? transcription : undefined,
        notes: activeEvents.map(e => ({
          name: e.name,
          octave: e.octave,
          midi: e.midi,
          freq: e.freq,
          ts: e.ts,
          confidence: e.confidence,
        })),
        key: keyEst?.label,
        bpm: rhythm?.bpmApprox ?? undefined,
        chords,
        quantizedNotes: q,
      });
      setSelectedMelodyId(saved.id);
      await refreshSaved();
    } catch (error) {
      setError('Не удалось сохранить мелодию. ' + String(error));
    }
  }, [activeEvents, t, refreshSaved, fitToKey, keyEst, quantizeInputs, activeChords, useContourRecognition, transcription]);

  const handleSuggestChords = useCallback(() => {
    if (!keyEst || activeEvents.length === 0) return;
    const forChords = annotateScaleDegrees(quantizeInputs, keyEst);
    setSuggestedChords(suggestMelodyChords(forChords, keyEst, 6, eventTimestamps));
    setAppliedChords(null);
  }, [keyEst, activeEvents.length, quantizeInputs, eventTimestamps]);

  const handleApplyChords = useCallback(async () => {
    const symbols = chordSymbols(chordSuggestions);
    if (symbols.length === 0) return;
    setAppliedChords(symbols);
    if (selectedMelodyId) {
      const q = fitToKey && keyEst ? quantizeNotesToKey(quantizeInputs, keyEst) : undefined;
      await updateMelodyFile(selectedMelodyId, { chords: symbols, quantizedNotes: q, key: keyEst?.label });
      await refreshSaved();
    }
  }, [chordSuggestions, selectedMelodyId, fitToKey, keyEst, quantizeInputs, refreshSaved]);

  const handleLoadMelody = useCallback(async (id: string) => {
    const data = await loadMelodyFile(id);
    if (!data) { setError('Не удалось открыть мелодию'); return; }
    stop();
    setHumContour(data.transcription ?? null);
    setFileImport(null);
    setFileImportHint(data.name);
    loadSnapshot({
      notes: data.notes,
      pitchHistory: [],
      registeredEvents: data.notes.map(n => ({
        name: n.name,
        octave: n.octave,
        midi: n.midi,
        ts: n.ts,
        freq: n.freq,
      })),
    });
    setSelectedMelodyId(id);
    setAppliedChords(data.chords ?? null);
    setSuggestedChords([]);
    setFitToKey(!!data.quantizedNotes?.length);
  }, [loadSnapshot, stop]);

  const signalWidth = signalAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const tuneColor = note && isActive ? centsToColor(note.cents) : '#3a3a4a';

  const renderMicControl = (compact = false) => (
    <TouchableOpacity
      onPress={isActive ? stop : start}
      style={[styles.topBtn, compact && styles.bottomMicBtn, isActive && styles.topBtnActive]}
      activeOpacity={0.8}
    >
      <Animated.View style={{ opacity: isActive ? pulseAnim : 1 }}>
        <Ionicons
          name={isActive ? 'mic' : 'mic-outline'}
          size={compact ? 18 : 20}
          color={isActive ? '#0a0a0f' : '#e0e0e0'}
        />
      </Animated.View>
      <Text style={[styles.topBtnText, compact && styles.bottomMicBtnText, isActive && styles.topBtnTextActive]}>
        {isActive ? t('melodyStopPlayback') : 'START'}
      </Text>
    </TouchableOpacity>
  );

  const renderSavedItem = ({ item }: { item: SavedMelodyMeta }) => {
    const selected = item.id === selectedMelodyId;
    return (
      <TouchableOpacity
        style={[styles.savedRow, selected && styles.savedRowActive]}
        onPress={() => handleLoadMelody(item.id)}
        activeOpacity={0.85}
      >
        <Text style={styles.savedName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.savedMeta}>
          {item.noteCount} {t('melodyNotesShort')}
          {item.key ? ` · ${item.key}` : ''}
          {item.bpm ? ` · ~${item.bpm} BPM` : ''}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.wrapper, { paddingTop: insets.top }]}>
      {isActive && <TunerEngine ref={webViewRef} onMessage={handleMessage} active={isActive} mode="melody" />}
      <MelodyPlayerEngine ref={playerRef} onMessage={handlePlayerMessage} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{t('tabMelody')}</Text>
        <Text style={styles.hint}>{t('melodyPlayTimingHint')}</Text>
        <Text style={styles.hintSecondary}>{t('melodySingDetectionHint')}</Text>

        <View style={styles.topRow}>
          <View style={styles.noteCol}>
            <Text style={styles.pitchLabel}>{t('noteLabel')}</Text>
            <Text style={[styles.pitchNoteBig, { color: note && isActive ? tuneColor : '#2a2a3a' }]}>
              {note && isActive ? `${note.name}${note.octave}` : '–'}
            </Text>
            <Text style={[styles.pitchMeta, { color: note && isActive ? tuneColor : '#444' }]}>
              {note && isActive
                ? `${note.cents > 0 ? '+' : ''}${note.cents} ¢`
                : isActive ? t('waiting') : '–'}
            </Text>
            <Text style={styles.pitchHz}>
              {frequency && isActive ? `${frequency.toFixed(1)} Hz` : ' '}
            </Text>
          </View>

          <View style={styles.controlsCol}>
            {renderMicControl()}

            <View style={styles.playMetroRow}>
              <TouchableOpacity
                onPress={handlePlayMelody}
                style={[
                  styles.topBtn,
                  styles.playBtn,
                  styles.playBtnFlex,
                  (playbackPayload.notes.length === 0 && !isPlayingMelody) && styles.btnDisabled,
                  isPlayingMelody && styles.playBtnActive,
                ]}
                disabled={playbackPayload.notes.length === 0 && !isPlayingMelody}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={isPlayingMelody ? 'stop' : 'play'}
                  size={18}
                  color={isPlayingMelody ? '#0a0a0f' : '#e0e0e0'}
                />
                <Text style={[styles.topBtnText, isPlayingMelody && styles.topBtnTextActive]}>
                  {isPlayingMelody ? t('melodyStopPlayback') : t('melodyPlay')}
                </Text>
              </TouchableOpacity>
              <MetronomeBar
                bpm={clickBpm}
                running={clickOn}
                onToggle={toggleClick}
                onBump={bumpClickBpm}
                label={t('metronomeLabel')}
              />
            </View>

            <View style={styles.instrumentRow}>
              <Text style={styles.instrumentLabel}>{t('melodyInstrument')}</Text>
              <View style={styles.instrumentChips}>
                {(['piano', 'sine'] as MelodyInstrument[]).map(inst => (
                  <TouchableOpacity
                    key={inst}
                    style={[styles.instChip, instrument === inst && styles.instChipActive]}
                    onPress={() => setInstrument(inst)}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.instChipText, instrument === inst && styles.instChipTextActive]}>
                      {inst === 'piano' ? t('melodyInstrumentPiano') : t('melodyInstrumentSine')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {playbackPayload.notes.length > 0 ? (
              <Text style={styles.playSourceHint}>
                {playbackUsesQuantized ? t('melodyPlaySourceQuantized') : t('melodyPlaySourceRaw')}
                {quantizeRhythm && rhythmEst?.bpmApprox ? ` · ~${rhythmEst.bpmApprox} BPM` : ''}
                {!quantizeRhythm ? ` · ${t('melodyPlaySungTiming')}` : ''}
              </Text>
            ) : null}
            <View style={styles.quantizeRhythmRow}>
              <Text style={styles.quantizeRhythmLabel}>{t('melodyQuantizeRhythm')}</Text>
              <Switch
                value={quantizeRhythm}
                onValueChange={setQuantizeRhythm}
                trackColor={{ false: '#252532', true: '#7c4dff88' }}
                thumbColor={quantizeRhythm ? '#7c4dff' : '#555'}
              />
            </View>
            {singleNoteHint ? (
              <Text style={styles.playHint}>{t('melodyPlaySingleNoteHint')}</Text>
            ) : null}
            {fewNotesWarning ? (
              <Text style={styles.playWarning}>{t('melodyPlayFewNotesWarning')}</Text>
            ) : null}
            {quantizeMismatch ? (
              <Text style={styles.playWarning}>{t('melodyPlayQuantizedMismatch')}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.signalWrap}>
          <Text style={styles.signalLabel}>SIG</Text>
          <View style={styles.signalTrack}>
            <Animated.View style={[styles.signalBar, { width: signalWidth }]} />
          </View>
        </View>

        <View style={styles.recognitionRow}>
          <Text style={styles.recognitionLabel}>
            Распознавание: {fileImport ? 'basic-pitch' : humContour ? 'напев' : 'контур (график)'}
          </Text>
        </View>
        <View style={styles.fileImportRow}>
          <TouchableOpacity
            style={[styles.fileImportBtn, humImportBusy && styles.btnDisabled]}
            onPress={handleImportHumSnippet}
            disabled={humImportBusy || fileImportBusy}
            activeOpacity={0.85}
          >
            {humImportBusy ? (
              <ActivityIndicator size="small" color="#b39ddb" />
            ) : (
              <Ionicons name="musical-notes-outline" size={16} color="#b39ddb" />
            )}
            <Text style={[styles.fileImportBtnText, styles.humImportBtnText]}>Напев</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.fileImportBtn, fileImportBusy && styles.btnDisabled]}
            onPress={handleImportFromFile}
            disabled={fileImportBusy || humImportBusy}
            activeOpacity={0.85}
          >
            {fileImportBusy ? (
              <ActivityIndicator size="small" color="#e0e0e0" />
            ) : (
              <Ionicons name="document-outline" size={16} color="#e0e0e0" />
            )}
            <Text style={styles.fileImportBtnText}>Из файла</Text>
          </TouchableOpacity>
          {!isActive && pitchFrames.length >= 3 && !fileImport && !humContour ? (
            <TouchableOpacity
              style={styles.humMicBtn}
              onPress={handleMicHumContour}
              activeOpacity={0.85}
            >
              <Text style={styles.humMicBtnText}>Контур</Text>
            </TouchableOpacity>
          ) : null}
          {!isActive && playbackPayload.notes.length > 0 ? (
            <TouchableOpacity
              style={[styles.studioImportBtn, studioImportBusy && styles.btnDisabled]}
              onPress={openMelodyInStudio}
              disabled={studioImportBusy}
              activeOpacity={0.85}
            >
              {studioImportBusy ? (
                <ActivityIndicator size="small" color="#b39ddb" />
              ) : (
                <Ionicons name="albums-outline" size={16} color="#b39ddb" />
              )}
              <Text style={styles.studioImportBtnText}>В STUDIO</Text>
            </TouchableOpacity>
          ) : null}
          {fileImportHint ? (
            <Text style={styles.fileImportHint} numberOfLines={2}>{fileImportHint}</Text>
          ) : (
            <Text style={styles.fileImportHintMuted} numberOfLines={2}>
              Напев — сниппет НАЙТИ или аудио · Из файла — basic-pitch на ПК
            </Text>
          )}
        </View>
        {(activeEvents.length > 0 && (humContour || pitchFrames.length > 0 || fileImport)) ? (
          <Text style={styles.humStripCaption}>
            Лента напева ({contourSource}){useContourRecognition ? ' · нотный стан ниже' : ' · мало сигнала для PLAY'}
          </Text>
        ) : null}
        {(isActive || pitchFrames.length > 0) ? (
          <Text style={styles.recognitionStats}>
            кадры {pitchFrames.length}
            {' · '}
            голос {transcription.voicedFrameCount}
            {' · '}
            ноты {transcription.segments.length}
            {' · PLAY: контур (как на графике)'}
          </Text>
        ) : null}

        <MelodyPitchChart
          history={pitchHistory}
          layoutOriginTs={chartLayoutOriginTs}
          registeredEvents={activeEvents}
          segmentOverlays={segmentOverlays}
          active={isActive}
          chartPlotWidth={chartPlotWidth}
        />

        <SungNoteStrip
          notes={stripNotes}
          label={t('melodySequenceLabel')}
          active={isActive}
          numbered
          onClear={handleClearNotes}
          clearLabel={t('sungNotesClear')}
        />

        <MelodyAnalysisPanel events={activeEvents} compact />

        {activeEvents.length > 0 ? (
          <View style={[styles.sectionCard, styles.sectionCardCompact]}>
            <View style={styles.toggleRow}>
              <Text style={styles.sectionTitle}>{t('melodyQuantizedLabel')}</Text>
              <View style={styles.toggleWrap}>
                <Text style={styles.toggleLabel}>{t('melodyFitToKey')}</Text>
                <Switch
                  value={fitToKey}
                  onValueChange={setFitToKey}
                  trackColor={{ false: '#252532', true: '#7c4dff88' }}
                  thumbColor={fitToKey ? '#7c4dff' : '#555'}
                />
              </View>
            </View>
            {fitToKey && quantizedNotes.length > 0 ? (
              <>
                <Text style={styles.quantizedSeq}>{quantizeLabels(quantizedNotes)}</Text>
                {quantizeChanges(quantizedNotes).length > 0 ? (
                  <Text style={styles.changesHint}>
                    {t('melodyQuantizedChanges')}: {quantizeChanges(quantizedNotes).join(', ')}
                  </Text>
                ) : null}
                <Text style={styles.rawPreviewLabel}>{t('melodyRawPreviewLabel')}</Text>
                <Text style={styles.rawPreviewSeq}>{quantizeLabels(asStaffNotes(quantizeInputs))}</Text>
              </>
            ) : (
              <Text style={styles.quantizedSeq}>{quantizeLabels(asStaffNotes(quantizeInputs))}</Text>
            )}
          </View>
        ) : null}

        {activeEvents.length > 0 && keyEst ? (
          <View style={[styles.sectionCard, styles.sectionCardCompact]}>
            <View style={styles.chordsHeader}>
              <Text style={styles.sectionTitle}>{t('melodyChordsTitle')}</Text>
              <TouchableOpacity onPress={() => setShowRoman(v => !v)} activeOpacity={0.8}>
                <Text style={styles.romanToggle}>{t('melodyChordsRoman')}{showRoman ? ' ✓' : ''}</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.chordStrip} numberOfLines={2}>
              {chordSuggestions.length
                ? chordStripText(chordSuggestions, showRoman)
                : '—'}
            </Text>
            <View style={styles.chordActions}>
              <TouchableOpacity style={styles.chordBtnSm} onPress={handleSuggestChords} activeOpacity={0.85}>
                <Text style={styles.chordBtnTextSm}>{t('melodyChordsSuggest')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.chordBtnSm, styles.chordBtnPrimary, chordSuggestions.length === 0 && styles.btnDisabled]}
                onPress={handleApplyChords}
                disabled={chordSuggestions.length === 0}
                activeOpacity={0.85}
              >
                <Text style={[styles.chordBtnTextSm, styles.chordBtnTextPrimary]}>{t('melodyChordsApply')}</Text>
              </TouchableOpacity>
            </View>
            {appliedChords ? (
              <Text style={styles.appliedHint}>✓ {appliedChords.join(' · ')}</Text>
            ) : null}
          </View>
        ) : null}

        {showStaff && activeEvents.length > 0 ? (
          <DualStaffView
            notes={staffNotes}
            chords={staffChords}
            maxViewportHeight={220}
            isPlaying={isPlayingMelody}
            playbackPositionMs={playbackElapsedMs}
            totalDurationMs={playbackTotalMs}
            activeNoteIndex={playbackNoteIndex}
            activeStaffIndices={activeStaffIndices}
            noteTimings={staffPlaybackTimings}
          />
        ) : null}

        <View style={styles.bottomControlsWrap}>
          <Text style={styles.bottomControlsLabel}>{t('melodyQuickControls')}</Text>
          <View style={styles.bottomControlsRow}>
            <TouchableOpacity
              onPress={start}
              style={[styles.bottomQuickBtn, isActive && styles.btnDisabled]}
              disabled={isActive}
              activeOpacity={0.8}
            >
              <Ionicons name="mic-outline" size={16} color="#e0e0e0" />
              <Text style={styles.bottomQuickBtnText}>START</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={stop}
              style={[styles.bottomQuickBtn, !isActive && styles.btnDisabled, isActive && styles.bottomQuickBtnActive]}
              disabled={!isActive}
              activeOpacity={0.8}
            >
              <Ionicons name="stop" size={16} color={isActive ? '#0a0a0f' : '#e0e0e0'} />
              <Text style={[styles.bottomQuickBtnText, isActive && styles.bottomQuickBtnTextActive]}>STOP</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handlePlayMelody}
              style={[
                styles.bottomQuickBtn,
                styles.bottomPlayBtn,
                (playbackPayload.notes.length === 0 && !isPlayingMelody) && styles.btnDisabled,
                isPlayingMelody && styles.bottomPlayBtnActive,
              ]}
              disabled={playbackPayload.notes.length === 0 && !isPlayingMelody}
              activeOpacity={0.8}
            >
              <Ionicons
                name={isPlayingMelody ? 'stop' : 'play'}
                size={16}
                color={isPlayingMelody ? '#0a0a0f' : '#e0e0e0'}
              />
              <Text style={[styles.bottomQuickBtnText, isPlayingMelody && styles.bottomQuickBtnTextActive]}>
                {isPlayingMelody ? t('melodyStopPlayback') : t('melodyPlay')}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.bottomInstrumentRow}>
            {(['piano', 'sine'] as MelodyInstrument[]).map(inst => (
              <TouchableOpacity
                key={inst}
                style={[styles.bottomInstChip, instrument === inst && styles.instChipActive]}
                onPress={() => setInstrument(inst)}
                activeOpacity={0.85}
              >
                <Text style={[styles.bottomInstChipText, instrument === inst && styles.instChipTextActive]}>
                  {inst === 'piano' ? t('melodyInstrumentPiano') : t('melodyInstrumentSine')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.saveBtn, (isActive || activeEvents.length === 0) && styles.btnDisabled]}
            onPress={handleSaveMelody}
            disabled={isActive || activeEvents.length === 0}
            activeOpacity={0.85}
          >
            <Ionicons name="save-outline" size={18} color="#0a0a0f" />
            <Text style={styles.saveBtnText}>{t('melodySave')}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.soonRow}>
          <TouchableOpacity
            style={[styles.soonBtn, showStaff && styles.soonBtnActive]}
            onPress={() => setShowStaff(v => !v)}
            activeOpacity={0.85}
          >
            <Text style={[styles.soonText, showStaff && styles.soonTextActive]}>{t('melodyShowStaff')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.soonBtn}
            onPress={handleSuggestChords}
            disabled={activeEvents.length === 0 || !keyEst}
            activeOpacity={0.85}
          >
            <Text style={styles.soonText}>{t('melodyShowChords')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.soonBtn} disabled>
            <Text style={styles.soonText}>{t('melodySoonExport')}</Text>
          </TouchableOpacity>
        </View>

        {savedMelodies.length > 0 ? (
          <View style={styles.savedSection}>
            <Text style={styles.savedTitle}>{t('melodySavedList')}</Text>
            <FlatList
              data={savedMelodies}
              keyExtractor={item => item.id}
              renderItem={renderSavedItem}
              scrollEnabled={false}
            />
          </View>
        ) : null}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#0a0a0f' },
  scroll: { paddingHorizontal: 16, paddingBottom: 24 },
  title: { color: '#e0e0e0', fontSize: 22, fontWeight: '800', marginTop: 12, marginBottom: 4 },
  hint: { color: '#555', fontSize: 12, marginBottom: 4 },
  hintSecondary: { color: '#484858', fontSize: 11, marginBottom: 10, fontStyle: 'italic' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 8,
    backgroundColor: '#111118',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e1e28',
  },
  noteCol: { flex: 1, minWidth: 0 },
  controlsCol: { alignItems: 'stretch', gap: 6, minWidth: 148, flex: 1 },
  pitchLabel: { color: '#444', fontSize: 8, fontWeight: '800', letterSpacing: 1.2 },
  pitchNoteBig: { fontSize: 40, fontWeight: '800', lineHeight: 44, marginTop: 2 },
  pitchMeta: { fontSize: 15, fontWeight: '600', marginTop: 2 },
  pitchHz: { color: '#555', fontSize: 12, marginTop: 2, minHeight: 16 },
  topBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1e1e28',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2a2a38',
  },
  topBtnActive: { backgroundColor: '#7c4dff', borderColor: '#7c4dff' },
  playBtn: { backgroundColor: '#15151e' },
  playBtnFlex: { flex: 1, minWidth: 0 },
  playMetroRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  playBtnActive: { backgroundColor: '#00e676', borderColor: '#00e676' },
  topBtnText: { color: '#e0e0e0', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  topBtnTextActive: { color: '#0a0a0f' },
  instrumentRow: { marginTop: 2 },
  instrumentLabel: { color: '#444', fontSize: 8, fontWeight: '700', marginBottom: 4 },
  instrumentChips: { flexDirection: 'row', gap: 4 },
  instChip: {
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: '#15151e',
    borderWidth: 1,
    borderColor: '#252532',
  },
  instChipActive: { borderColor: '#7c4dff', backgroundColor: '#1a1528' },
  instChipText: { color: '#666', fontSize: 9, fontWeight: '700' },
  instChipTextActive: { color: '#7c4dff' },
  playSourceHint: { color: '#666', fontSize: 9, fontWeight: '600', marginTop: 2, textAlign: 'center' },
  playHint: { color: '#888', fontSize: 9, fontWeight: '600', marginTop: 2, textAlign: 'center' },
  playWarning: { color: '#ffb74d', fontSize: 9, fontWeight: '600', marginTop: 2, textAlign: 'center' },
  quantizeRhythmRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  quantizeRhythmLabel: { color: '#666', fontSize: 9, fontWeight: '600' },
  actionRow: { flexDirection: 'row', marginBottom: 10 },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7c4dff',
    paddingVertical: 12,
    borderRadius: 12,
  },
  saveBtnText: { color: '#0a0a0f', fontSize: 13, fontWeight: '800' },
  btnDisabled: { opacity: 0.4 },
  sectionCard: {
    backgroundColor: '#111118',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e1e28',
  },
  sectionCardCompact: { padding: 10, marginBottom: 8, borderRadius: 12 },
  sectionTitle: {
    color: '#7c4dff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  toggleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggleLabel: { color: '#888', fontSize: 12, fontWeight: '600' },
  quantizedSeq: { color: '#ccc', fontSize: 13, fontWeight: '600', lineHeight: 20 },
  changesHint: { color: '#555', fontSize: 10, marginTop: 6, fontStyle: 'italic' },
  rawPreviewLabel: { color: '#444', fontSize: 9, fontWeight: '700', marginTop: 8, letterSpacing: 0.8 },
  rawPreviewSeq: { color: '#777', fontSize: 12, fontWeight: '600', lineHeight: 18, marginTop: 2 },
  chordsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  romanToggle: { color: '#555', fontSize: 10, fontWeight: '700' },
  chordStrip: { color: '#ddd', fontSize: 12, fontWeight: '700', marginBottom: 8, lineHeight: 16 },
  chordActions: { flexDirection: 'row', gap: 6 },
  chordBtnSm: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#15151e',
    borderWidth: 1,
    borderColor: '#252532',
    alignItems: 'center',
  },
  chordBtnPrimary: { backgroundColor: '#7c4dff', borderColor: '#7c4dff' },
  chordBtnTextSm: { color: '#aaa', fontSize: 10, fontWeight: '800' },
  chordBtnTextPrimary: { color: '#0a0a0f' },
  appliedHint: { color: '#7c4dff', fontSize: 11, marginTop: 8, fontWeight: '600' },
  bottomControlsWrap: {
    marginBottom: 10,
    backgroundColor: '#111118',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1e1e28',
    gap: 6,
  },
  bottomControlsLabel: {
    color: '#444',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  bottomMicBtn: { paddingVertical: 8, paddingHorizontal: 10 },
  bottomMicBtnText: { fontSize: 10 },
  bottomControlsRow: { flexDirection: 'row', gap: 6 },
  bottomQuickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#1e1e28',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2a2a38',
  },
  bottomQuickBtnActive: { backgroundColor: '#7c4dff', borderColor: '#7c4dff' },
  bottomQuickBtnText: { color: '#e0e0e0', fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  bottomQuickBtnTextActive: { color: '#0a0a0f' },
  bottomPlayBtn: { backgroundColor: '#15151e' },
  bottomPlayBtnActive: { backgroundColor: '#00e676', borderColor: '#00e676' },
  bottomInstrumentRow: { flexDirection: 'row', gap: 4, marginTop: 2 },
  bottomInstChip: {
    flex: 1,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: '#15151e',
    borderWidth: 1,
    borderColor: '#252532',
    alignItems: 'center',
  },
  bottomInstChipText: { color: '#666', fontSize: 9, fontWeight: '700' },
  soonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  soonBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#15151e',
    borderWidth: 1,
    borderColor: '#252532',
  },
  soonBtnActive: { borderColor: '#7c4dff88', backgroundColor: '#1a1528' },
  soonText: { color: '#888', fontSize: 10, fontWeight: '700' },
  soonTextActive: { color: '#7c4dff' },
  savedSection: { marginBottom: 12 },
  savedTitle: {
    color: '#444',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  savedRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#111118',
    borderWidth: 1,
    borderColor: '#1e1e28',
    marginBottom: 6,
  },
  savedRowActive: { borderColor: '#7c4dff88' },
  savedName: { color: '#ddd', fontSize: 13, fontWeight: '700' },
  savedMeta: { color: '#555', fontSize: 11, marginTop: 2 },
  signalWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  signalLabel: { color: '#444', fontSize: 9, letterSpacing: 1.5, fontWeight: '700', width: 24 },
  signalTrack: { flex: 1, height: 4, backgroundColor: '#1e1e28', borderRadius: 2, overflow: 'hidden' },
  signalBar: { height: 4, backgroundColor: '#7c4dff', borderRadius: 2 },
  recognitionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  recognitionLabel: { color: '#888', fontSize: 11, fontWeight: '600' },
  fileImportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  fileImportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#1e1e2a',
    borderWidth: 1,
    borderColor: '#3a3a4a',
  },
  fileImportBtnText: { color: '#e0e0e0', fontSize: 12, fontWeight: '700' },
  humImportBtnText: { color: '#b39ddb' },
  humMicBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#15151e',
    borderWidth: 1,
    borderColor: '#7c4dff55',
  },
  humMicBtnText: { color: '#7c4dff', fontSize: 11, fontWeight: '700' },
  humStripCaption: {
    color: '#7c4dff',
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  studioImportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#7c4dff55',
    backgroundColor: '#1a1528',
  },
  studioImportBtnText: { color: '#b39ddb', fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  fileImportHint: { flex: 1, color: '#9a9ab0', fontSize: 10, fontWeight: '600' },
  fileImportHintMuted: { flex: 1, color: '#555', fontSize: 10, fontWeight: '500' },
  recognitionStats: { color: '#555', fontSize: 10, fontWeight: '600', marginBottom: 8, paddingHorizontal: 4 },
  errorText: { color: '#ff5252', fontSize: 12, textAlign: 'center' },
});
