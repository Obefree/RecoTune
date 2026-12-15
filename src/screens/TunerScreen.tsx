import { captureInProgress } from '../utils/playbackAudioMode';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Animated, Modal, ScrollView,
  Pressable, Platform, useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import WebView from 'react-native-webview';
import { Audio, playReferenceTone, stopReferenceTone, startMetronomeClick, stopMetronomeClick } from '../utils/audio';
import TunerEngine, { PitchMessage } from '../components/TunerEngine';
import {
  centsToColor, findNearestStringWithHysteresis, INSTRUMENTS, TUNINGS,
  getTuningsForInstrument, type Tuning,
} from '../utils/noteUtils';
import TunerNeedle from '../components/TunerNeedle';
import FrequencyChart, { HistoryPoint, TUNER_CHART_BLOCK_MIN_H } from '../components/FrequencyChart';
import MiniCentsStrip from '../components/MiniCentsStrip';
import MetronomeBar from '../components/MetronomeBar';
import { useLocale } from '../context/LocaleContext';
import type { RegisteredNoteEvent } from '../hooks/useSungNoteHistory';
import { SungNoteDetector } from '../utils/sungNoteDetector';
import { createPitchFrame } from '../utils/pitchFrame';
import {
  appendVoicedChartPoint,
  PITCH_CHART_MAX_POINTS,
  TUNER_CHART_WINDOW_MS,
} from '../utils/pitchChartHistory';
import { TunerPitchDisplay } from '../utils/tunerDisplay';
import { clampMetronomeBpm, METRONOME_BPM_DEFAULT } from '../utils/metronomeClick';

const MAX_REGISTERED = 64;
const INSTRUMENT_ICONS: Record<string, string> = { Guitar: '🎸', 'Guitar 7': '🎸', Ukulele: '🪗', Bass: '🎸', Mandolin: '🪕' };

interface NoteState {
  name: string;
  octave: number;
  cents: number;
  displayCents: number;
  frequency: number;
}

const MINI_STRIP_H = 68 + 6;
const NEEDLE_PAD = 24;

export default function TunerScreen() {
  const insets = useSafeAreaInsets();
  const { locale, setLocale, t } = useLocale();
  const { width: windowW, height: windowH } = useWindowDimensions();
  const tunerPickerScrollMaxH = Math.max(200, Math.round(windowH * 0.58) - insets.bottom - 32);
  const needleBlockH = Math.round(Math.min(windowW - 48, 380) * 0.56) + MINI_STRIP_H + NEEDLE_PAD;
  const mainCardMinH = Math.max(needleBlockH, TUNER_CHART_BLOCK_MIN_H);

  const [isActive, setIsActive]       = useState(false);
  const [note, setNote]               = useState<NoteState | null>(null);
  const [frequency, setFrequency]     = useState<number | null>(null);
  const [signalLevel, setSignalLevel] = useState(0);
  const [error, setError]             = useState<string | null>(null);
  const [showGraph, setShowGraph]     = useState(false);
  const [history, setHistory]         = useState<HistoryPoint[]>([]);
  const [registeredEvents, setRegisteredEvents] = useState<RegisteredNoteEvent[]>([]);
  const sungDetectorRef = useRef(new SungNoteDetector());
  const [instrument, setInstrument]   = useState('Guitar');
  const [tuning, setTuning]           = useState<Tuning>(TUNINGS[0]);
  const [showPicker, setShowPicker]   = useState(false);
  // Committed string target: hysteresis so it holds while a string is tuned and only
  // switches on a clear move, instead of flickering to a lower string each frame.
  const [activeStringNumber, setActiveStringNumber] = useState<number | null>(null);
  const committedStringRef = useRef<number | null>(null);

  // Restrict detection to the selected tuning's range: fewer octave errors + less WebView compute.
  const detectRange = (() => {
    const fs = tuning.strings.map(s => s.frequency);
    const lo = Math.min(...fs);
    const hi = Math.max(...fs);
    return { minHz: Math.max(28, lo * 0.75), maxHz: Math.min(1400, hi * 2.2) };
  })();

  const webViewRef      = useRef<WebView<object>>(null);
  const [clickOn, setClickOn] = useState(false);
  const [clickBpm, setClickBpm] = useState(METRONOME_BPM_DEFAULT);
  const [soundingHz, setSoundingHz] = useState<number | null>(null);
  const pulseAnim       = useRef(new Animated.Value(1)).current;
  const signalAnim      = useRef(new Animated.Value(0)).current;
  const pulseLoop       = useRef<Animated.CompositeAnimation | null>(null);
  const tunerDisplayRef = useRef(new TunerPitchDisplay());
  const lastChartPtMsRef = useRef(0);

  useEffect(() => {
    if (isActive) {
      pulseLoop.current = Animated.loop(Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1,   duration: 800, useNativeDriver: true }),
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
      lastChartPtMsRef.current = 0;
      committedStringRef.current = null;
      setNote(null); setFrequency(null); setActiveStringNumber(null);
      sungDetectorRef.current.reset();
      tunerDisplayRef.current.reset();
      setHistory([]); setRegisteredEvents([]);
    } else if (msg.type === 'pitch' && msg.frequency && msg.note) {
      const raw = msg.rawFrequency ?? msg.frequency;
      const ts = msg.t ?? Date.now();
      const disp = tunerDisplayRef.current.process(raw, ts, msg.yinConfidence);
      if (!disp) {
        committedStringRef.current = null;
        setNote(null); setFrequency(null); setActiveStringNumber(null);
        return;
      }

      setSignalLevel(msg.signal ?? 0);

      const n: NoteState = {
        name: disp.name,
        octave: disp.octave,
        cents: disp.cents,
        displayCents: disp.displayCents,
        frequency: disp.frequency,
      };
      setFrequency(disp.frequency);
      setNote(n);

      const match = findNearestStringWithHysteresis(
        disp.frequency, tuning.strings, committedStringRef.current,
      );
      const nextString = match && match.distance < 60 ? match.stringDef.string : null;
      if (nextString !== committedStringRef.current) {
        committedStringRef.current = nextString;
        setActiveStringNumber(nextString);
      }

      const chartMidi = disp.chartDisplayMidi;
      const chartFrame = createPitchFrame({
        t: ts,
        frequency: raw,
        signal: msg.signal ?? 0,
        cents: disp.cents,
        yinConfidence: msg.yinConfidence,
      });
      setHistory(prev => {
        const result = appendVoicedChartPoint(prev, {
          chartFreq: raw,
          chartMidi,
          frame: chartFrame,
          lastPtMs: lastChartPtMsRef.current,
          cents: Math.round(disp.displayCents),
          maxPoints: PITCH_CHART_MAX_POINTS,
          voicedGate: 'tuner',
        });
        if (result) {
          lastChartPtMsRef.current = result.lastPtMs;
          return result.history;
        }
        return prev;
      });
      const detected = sungDetectorRef.current.process({
        frequency: raw,
        signal: msg.signal ?? 0,
        cents: disp.cents,
        ts,
        yinConfidence: msg.yinConfidence,
      });
      if (detected) {
        setRegisteredEvents(prev => {
          const ev: RegisteredNoteEvent = {
            name: detected.name,
            octave: detected.octave,
            midi: detected.midi,
            ts: detected.ts,
            freq: detected.freq,
          };
          const next = [...prev, ev];
          return next.length > MAX_REGISTERED ? next.slice(-MAX_REGISTERED) : next;
        });
      }
    } else if (msg.type === 'signal' || msg.type === 'silent') {
      const ts = msg.t ?? Date.now();
      sungDetectorRef.current.process({ frequency: null, signal: msg.signal ?? 0, ts });
      setSignalLevel(msg.signal ?? 0);
      if (tunerDisplayRef.current.hasSignal(ts)) return;
      committedStringRef.current = null;
      setNote(null); setFrequency(null); setActiveStringNumber(null);
    } else if (msg.type === 'error') {
      setError(msg.message ?? t('micError')); setIsActive(false);
    }
  }, [t, tuning]);

  const micRequest = useRef(0);
  const start = useCallback(async () => {
    const request = ++micRequest.current;
    if (captureInProgress()) {
      setError('Микрофон занят записью. Сначала остановите её.');
      return;
    }
    const { status } = await Audio.requestPermissionsAsync();
    if (request !== micRequest.current) return;
    if (status !== 'granted') { setError(t('micDenied')); return; }
    setError(null); setHistory([]); setRegisteredEvents([]);
    sungDetectorRef.current.reset();
    tunerDisplayRef.current.reset();
    committedStringRef.current = null;
    lastChartPtMsRef.current = 0;
    setActiveStringNumber(null);
    setIsActive(true);
  }, [t]);

  const stop = useCallback(() => {
    micRequest.current++;
    webViewRef.current?.injectJavaScript('window.stopTuner && window.stopTuner(); true;');
    sungDetectorRef.current.reset();
    tunerDisplayRef.current.reset();
    committedStringRef.current = null;
    setIsActive(false); setNote(null); setFrequency(null); setSignalLevel(0); setActiveStringNumber(null);
  }, []);

  useFocusEffect(useCallback(() => {
    void start();
    return () => {
      stop();
      stopMetronomeClick();
      void stopReferenceTone();
      setClickOn(false);
      setSoundingHz(null);
    };
  }, [start, stop]));

  const playStringTone = useCallback((hz: number) => {
    if (soundingHz === hz) {
      void stopReferenceTone();
      setSoundingHz(null);
      return;
    }
    void playReferenceTone(hz, { loop: true }).then(() => setSoundingHz(hz)).catch(() => setSoundingHz(null));
  }, [soundingHz]);

  const toggleClick = useCallback(() => {
    if (clickOn) {
      stopMetronomeClick();
      setClickOn(false);
      return;
    }
    void startMetronomeClick(clickBpm).then(ok => setClickOn(!!ok)).catch(() => setClickOn(false));
  }, [clickOn, clickBpm]);

  const bumpClickBpm = useCallback((delta: number) => {
    const next = clampMetronomeBpm(clickBpm + delta);
    setClickBpm(next);
    if (clickOn) void startMetronomeClick(next);
  }, [clickBpm, clickOn]);

  const signalWidth = signalAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const displayCents = note?.displayCents ?? note?.cents ?? 0;
  const tuneColor   = note && isActive ? centsToColor(displayCents) : '#3a3a4a';
  const inTune      = note && isActive && Math.abs(displayCents) <= 5;

  return (
    <View style={[styles.wrapper, { paddingTop: insets.top }]}>
      {isActive && <TunerEngine ref={webViewRef} onMessage={handleMessage} active={isActive} mode="tuner" minHz={detectRange.minHz} maxHz={detectRange.maxHz} />}

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Top bar ── */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => setShowPicker(true)} style={styles.instrumentBtn} activeOpacity={0.8}>
            <Text style={styles.instEmoji}>{INSTRUMENT_ICONS[instrument] ?? '🎵'}</Text>
            <View>
              <Text style={styles.instName}>{instrument}</Text>
              <Text style={styles.instTuning}>{tuning.label}</Text>
            </View>
            <Ionicons name="chevron-down" size={13} color="#555" />
          </TouchableOpacity>

          <View style={styles.langToggle}>
            <TouchableOpacity
              onPress={() => setLocale('en')}
              style={[styles.langBtn, locale === 'en' && styles.langBtnActive]}
              accessibilityLabel={t('langEn')}
            >
              <Text style={[styles.langBtnText, locale === 'en' && styles.langBtnTextActive]}>{t('langEn')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setLocale('ru')}
              style={[styles.langBtn, locale === 'ru' && styles.langBtnActive]}
              accessibilityLabel={t('langRu')}
            >
              <Text style={[styles.langBtnText, locale === 'ru' && styles.langBtnTextActive]}>{t('langRu')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.viewToggle}>
            <TouchableOpacity
              onPress={() => setShowGraph(false)}
              style={[styles.viewBtn, !showGraph && styles.viewBtnActive]}
            >
              <Ionicons name="radio-button-on-outline" size={20} color={!showGraph ? '#00e676' : '#555'} />
              <Text style={[styles.viewBtnText, !showGraph && { color: '#00e676' }]}>{t('viewNeedle')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowGraph(true)}
              style={[styles.viewBtn, showGraph && styles.viewBtnActive]}
            >
              <Ionicons name="analytics-outline" size={20} color={showGraph ? '#7c4dff' : '#555'} />
              <Text style={[styles.viewBtnText, showGraph && { color: '#7c4dff' }]}>{t('viewGraph')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Main display area (needle OR graph) ── */}
        <View style={[styles.mainCard, { minHeight: mainCardMinH }]}>
          {showGraph ? (
            <FrequencyChart
              history={history}
              active={isActive}
              timeAxis
              rollingTimeWindowMs={TUNER_CHART_WINDOW_MS}
              defaultHZoom={1}
              maxHistoryPoints={PITCH_CHART_MAX_POINTS}
              registeredMarkers={registeredEvents.map(e => ({
                ts: e.ts,
                midi: e.midi,
                note: e.name,
                octave: e.octave,
              }))}
            />
          ) : (
            <>
              <TunerNeedle cents={isActive && note ? note.displayCents : null} />
              <MiniCentsStrip history={history} />
            </>
          )}
        </View>

        {/* ── Chromatic info strip ── */}
        <View style={styles.infoStrip}>
          <View style={styles.noteBlock}>
            <Text style={styles.noteLabel}>{t('noteLabel')}</Text>
            <Text style={[styles.noteName, { color: note && isActive ? tuneColor : '#2a2a3a' }]}>
              {note && isActive ? `${note.name}${note.octave}` : '–'}
            </Text>
          </View>

          <View style={styles.centsBlock}>
            <Text style={[styles.centsVal, { color: note && isActive ? tuneColor : '#2a2a3a' }]}>
              {note && isActive
                ? `${note.cents > 0 ? '+' : ''}${Math.round(displayCents)}`
                : '–'}
              <Text style={styles.centsSuffix}> ¢</Text>
            </Text>
            <View style={styles.statusRow}>
              {note && isActive
                ? inTune
                  ? <Text style={styles.inTuneText}>{t('inTune')}</Text>
                  : <Text style={styles.offTuneText}>
                      {displayCents > 0 ? t('above') : t('below')}
                    </Text>
                : <Text style={styles.waitText}>{isActive ? t('waiting') : '–'}</Text>
              }
            </View>
          </View>

          <View style={styles.freqBlock}>
            <Text style={[styles.freqVal, { color: frequency && isActive ? '#888' : '#2a2a3a' }]}>
              {frequency?.toFixed(1) ?? '–'}
            </Text>
            <Text style={styles.freqUnit}>Hz</Text>
          </View>
        </View>

        {/* ── Signal + Start/Stop ── */}
        <View style={styles.controlRow}>
          <View style={styles.signalWrap}>
            <Text style={styles.signalLabel}>SIG</Text>
            <View style={styles.signalTrack}>
              <Animated.View style={[styles.signalBar, { width: signalWidth }]} />
            </View>
            <Text style={styles.signalDb}>
              {signalLevel > 0
                ? `${Math.round(20 * Math.log10(signalLevel))} dB`
                : '–∞ dB'}
            </Text>
          </View>

          <TouchableOpacity
            onPress={isActive ? stop : start}
            style={[styles.btn, isActive && styles.btnActive]}
            activeOpacity={0.8}
          >
            <Animated.View style={{ opacity: isActive ? pulseAnim : 1 }}>
              <Ionicons name={isActive ? 'mic' : 'mic-outline'} size={24} color={isActive ? '#0a0a0f' : '#e0e0e0'} />
            </Animated.View>
            <Text style={[styles.btnText, isActive && styles.btnTextActive]}>
              {isActive ? 'STOP' : 'START'}
            </Text>
          </TouchableOpacity>
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {/* ── Open strings: tap to hear the target pitch ── */}
        <View style={styles.stringsCard}>
          <View style={styles.stringsHead}>
            <Text style={styles.stringsHint}>Тап — эталон</Text>
            <MetronomeBar
              bpm={clickBpm}
              running={clickOn}
              onToggle={toggleClick}
              onBump={bumpClickBpm}
              label={t('metronomeLabel')}
            />
          </View>
          <View style={styles.stringsGrid}>
            {tuning.strings.map(gs => {
              const active = activeStringNumber === gs.string;
              const sounding = soundingHz === gs.frequency;
              return (
                <TouchableOpacity
                  key={`${gs.string}-${gs.note}`}
                  onPress={() => playStringTone(gs.frequency)}
                  style={[styles.pill, active && styles.pillActive, sounding && styles.pillSounding]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('playStringNote')} ${gs.note}`}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.pillNum, (active || sounding) && styles.pillNumActive]}>{gs.string}</Text>
                  <Text style={[styles.pillNote, (active || sounding) && styles.pillNoteActive]}>{gs.note}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

      </ScrollView>

      {/* ── Tuning picker (instrument mode — future string targeting) ── */}
      <Modal
        visible={showPicker}
        transparent
        animationType="slide"
        statusBarTranslucent={Platform.OS === 'android'}
        onRequestClose={() => setShowPicker(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowPicker(false)} accessibilityLabel={t('closePicker')} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 16, maxHeight: Math.round(windowH * 0.92) }]}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              style={{ maxHeight: tunerPickerScrollMaxH }}
              contentContainerStyle={{ paddingBottom: 4 }}
            >
              <View style={styles.handle} />
              <Text style={styles.modalTitle}>Instrument & Tuning</Text>

              <View style={styles.instTabRow}>
                {INSTRUMENTS.map(inst => (
                  <TouchableOpacity
                    key={inst}
                    onPress={() => setInstrument(inst)}
                    style={[styles.instTab, instrument === inst && styles.instTabActive]}
                  >
                    <Text style={styles.instTabEmoji}>{INSTRUMENT_ICONS[inst] ?? '🎵'}</Text>
                    <Text style={[styles.instTabText, instrument === inst && { color: '#00e676' }]}>{inst}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {getTuningsForInstrument(instrument).map(item => (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => { setTuning(item); committedStringRef.current = null; setActiveStringNumber(null); setShowPicker(false); }}
                  style={[styles.tuningRow, tuning.id === item.id && styles.tuningRowActive]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tuningLabel, tuning.id === item.id && { color: '#00e676' }]}>{item.label}</Text>
                    <Text style={styles.tuningNotes}>{item.strings.map(s => s.note).join('  ')}</Text>
                  </View>
                  {tuning.id === item.id && <Ionicons name="checkmark-circle" size={18} color="#00e676" />}
                </TouchableOpacity>
              ))}

              <TouchableOpacity onPress={() => setShowPicker(false)} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>Close</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#0a0a0f' },
  scroll:  { paddingHorizontal: 16, paddingBottom: 24 },

  topBar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 10, marginBottom: 12, gap: 8 },
  langToggle: { flexDirection: 'row', backgroundColor: '#111118', borderRadius: 12, borderWidth: 1, borderColor: '#222', overflow: 'hidden' },
  langBtn: { paddingHorizontal: 10, paddingVertical: 10, minWidth: 40, alignItems: 'center' },
  langBtnActive: { backgroundColor: '#1e1e2a' },
  langBtnText: { color: '#555', fontSize: 11, fontWeight: '800' },
  langBtnTextActive: { color: '#00e676' },
  instrumentBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#111118', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: '#222', flexShrink: 1 },
  instEmoji: { fontSize: 18 },
  instName:  { color: '#ccc', fontSize: 13, fontWeight: '700' },
  instTuning:{ color: '#555', fontSize: 10 },

  viewToggle: { flexDirection: 'row', flex: 1, minWidth: 140, backgroundColor: '#111118', borderRadius: 14, borderWidth: 2, borderColor: '#2a2a38', overflow: 'hidden' },
  viewBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flex: 1, paddingHorizontal: 12, paddingVertical: 14, minHeight: 50 },
  viewBtnActive:{ backgroundColor: '#1e1e2a' },
  viewBtnText: { color: '#555', fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },

  mainCard: { backgroundColor: '#111118', borderRadius: 20, paddingVertical: 12, paddingHorizontal: 8, marginBottom: 12, borderWidth: 1, borderColor: '#1e1e28' },

  infoStrip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111118', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 12, borderWidth: 1, borderColor: '#1e1e28' },
  noteBlock: { width: 80, alignItems: 'flex-start' },
  noteLabel: { color: '#444', fontSize: 9, fontWeight: '800', letterSpacing: 1.5 },
  noteName:  { fontSize: 36, fontWeight: '800', lineHeight: 40, marginTop: 2 },
  centsBlock: { flex: 1, alignItems: 'center' },
  centsVal:   { fontSize: 32, fontWeight: '700', letterSpacing: -1 },
  centsSuffix:{ fontSize: 16, fontWeight: '400' },
  statusRow:  { height: 20, justifyContent: 'center', marginTop: 2 },
  inTuneText: { color: '#00e676', fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  offTuneText:{ color: '#ffeb3b', fontSize: 11, fontWeight: '600' },
  waitText:   { color: '#2a2a3a', fontSize: 16 },
  freqBlock:  { width: 72, alignItems: 'flex-end' },
  freqVal:    { fontSize: 20, fontWeight: '600' },
  freqUnit:   { color: '#555', fontSize: 11 },

  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  signalWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  signalLabel:{ color: '#444', fontSize: 9, letterSpacing: 1.5, fontWeight: '700', width: 24 },
  signalTrack:{ flex: 1, height: 4, backgroundColor: '#1e1e28', borderRadius: 2, overflow: 'hidden' },
  signalBar:  { height: 4, backgroundColor: '#00e676', borderRadius: 2 },
  signalDb:   { color: '#444', fontSize: 10, fontWeight: '600', width: 52, textAlign: 'right' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#1e1e28', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 50, borderWidth: 1, borderColor: '#2a2a38' },
  btnActive:  { backgroundColor: '#00e676', borderColor: '#00e676' },
  btnText:    { color: '#e0e0e0', fontSize: 13, fontWeight: '700', letterSpacing: 2 },
  btnTextActive: { color: '#0a0a0f' },
  errorText:  { color: '#ff5252', fontSize: 12, marginBottom: 8, textAlign: 'center' },

  stringsCard: { backgroundColor: '#111118', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#1e1e28' },
  stringsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  stringsHint: { color: '#555', fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  stringsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  pill:        { alignItems: 'center', backgroundColor: '#1a1a24', borderRadius: 9, paddingVertical: 6, paddingHorizontal: 9, borderWidth: 1, borderColor: '#2a2a38', minWidth: 40 },
  pillActive:  { backgroundColor: '#00e67618', borderColor: '#00e676' },
  pillSounding:{ backgroundColor: '#00e67633', borderColor: '#00e676' },
  pillNum:     { color: '#555', fontSize: 9, fontWeight: '700' },
  pillNumActive:{ color: '#00e676' },
  pillNote:    { color: '#888', fontSize: 12, fontWeight: '600', marginTop: 1 },
  pillNoteActive:{ color: '#00e676', fontWeight: '800' },

  modalOverlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'flex-end' },
  modalSheet:   { backgroundColor: '#111118', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, borderWidth: 1, borderColor: '#222' },
  handle:       { width: 40, height: 4, backgroundColor: '#333', borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalTitle:   { color: '#888', fontSize: 12, letterSpacing: 2, fontWeight: '700', textAlign: 'center', marginBottom: 14, textTransform: 'uppercase' },
  instTabRow:   { flexDirection: 'row', gap: 8, marginBottom: 14 },
  instTab:      { flex: 1, alignItems: 'center', paddingVertical: 9, backgroundColor: '#1a1a24', borderRadius: 12, borderWidth: 1, borderColor: '#2a2a38', gap: 3 },
  instTabActive:{ borderColor: '#00e67644', backgroundColor: '#00e67618' },
  instTabEmoji: { fontSize: 18 },
  instTabText:  { color: '#555', fontSize: 10, fontWeight: '700' },
  tuningRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: '#161620' },
  tuningRowActive: {},
  tuningLabel:  { color: '#ccc', fontSize: 15, fontWeight: '600' },
  tuningNotes:  { color: '#555', fontSize: 11, marginTop: 2, letterSpacing: 0.8 },
  closeBtn:     { marginTop: 14, alignItems: 'center', paddingVertical: 12, backgroundColor: '#1e1e28', borderRadius: 14 },
  closeBtnText: { color: '#888', fontWeight: '600' },
});
