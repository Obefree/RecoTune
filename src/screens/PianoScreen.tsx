/**
 * Playable piano + mic detector (hit / miss vs the pressed key), not a tuner.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Linking, Pressable, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import {
  Audio,
  startMetronomeClick, stopMetronomeClick,
} from '../utils/audio';
import TunerEngine, { type PitchMessage } from '../components/TunerEngine';
import PianoKeyboard from '../components/PianoKeyboard';
import { applyPlaybackAudioMode } from '../utils/playbackAudioMode';
import MiniCentsStrip from '../components/MiniCentsStrip';
import MetronomeBar from '../components/MetronomeBar';
import type { HistoryPoint } from '../components/FrequencyChart';
import {
  centsFromTargetHz, centsToColor, frequencyToNote, midiToHz, NOTE_NAMES,
} from '../utils/noteUtils';
import { TunerPitchDisplay, TUNER_DISPLAY_UI_MS } from '../utils/tunerDisplay';
import { clampMetronomeBpm, METRONOME_BPM_DEFAULT } from '../utils/metronomeClick';
import { useLocale } from '../context/LocaleContext';

const MIDI_MIN = 36;
const PITCH_MAX = 80;

type Timbre = 'piano' | 'sine';

function keyName(note: number) {
  return NOTE_NAMES[note % 12] + (Math.floor(note / 12) - 1);
}

export default function PianoScreen() {
  const insets = useSafeAreaInsets();
  const { t, locale } = useLocale();
  const focused = useIsFocused();
  const [octaves, setOctaves] = useState<1 | 2>(1);
  const [startMidi, setStartMidi] = useState(60);
  const [timbre, setTimbre] = useState<Timbre>('piano');
  const [sustain, setSustain] = useState(false);
  const [pressed, setPressed] = useState<number[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const [clickOn, setClickOn] = useState(false);
  const [clickBpm, setClickBpm] = useState(METRONOME_BPM_DEFAULT);
  const [isActive, setIsActive] = useState(false);
  const [heard, setHeard] = useState<{ name: string; octave: number; cents: number; hz: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const webViewRef = useRef<WebView<object>>(null);
  const displayRef = useRef(new TunerPitchDisplay());
  const lastUiMs = useRef(0);
  const targetHzRef = useRef<number | null>(null);
  const span = octaves * 12;
  const maxStart = octaves === 1 ? 84 : 72;

  const detectRange = useMemo(() => {
    const lo = midiToHz(startMidi);
    const hi = midiToHz(startMidi + span - 1);
    return { minHz: Math.max(40, lo * 0.75), maxHz: Math.min(1400, hi * 2.2) };
  }, [startMidi, span]);

  const stopListen = useCallback(() => {
    webViewRef.current?.injectJavaScript('window.stopTuner && window.stopTuner(); true;');
    displayRef.current.reset();
    lastUiMs.current = 0;
    setIsActive(false);
    setHeard(null);
  }, []);

  useFocusEffect(useCallback(() => {
    void applyPlaybackAudioMode();
    return () => {
      stopListen();
      stopMetronomeClick();
      setPressed([]);
      setClickOn(false);
      setTarget(null);
      targetHzRef.current = null;
    };
  }, [stopListen]));

  const handleMessage = useCallback((msg: PitchMessage) => {
    if (msg.type === 'ready') {
      setError(null);
      return;
    }
    if (msg.type === 'error') {
      setError(msg.message ?? t('micError'));
      setIsActive(false);
      return;
    }
    if (msg.type === 'silent' || msg.type === 'signal') {
      displayRef.current.reset();
      lastUiMs.current = 0;
      setHeard(null);
      return;
    }
    if (msg.type !== 'pitch' || !msg.frequency) return;
    const raw = msg.rawFrequency ?? msg.frequency;
    const ts = Date.now();
    const disp = displayRef.current.process(raw, ts, msg.yinConfidence);
    if (!disp) return;
    if (ts - lastUiMs.current < TUNER_DISPLAY_UI_MS) return;
    lastUiMs.current = ts;
    const targetHz = targetHzRef.current;
    const cents = targetHz
      ? centsFromTargetHz(disp.frequency, targetHz)
      : frequencyToNote(disp.frequency).cents;
    const nn = frequencyToNote(disp.frequency);
    setHeard({ name: nn.name, octave: nn.octave, cents, hz: disp.frequency });
    setHistory(prev => {
      const pt: HistoryPoint = {
        cents,
        freq: disp.frequency,
        midi: 69 + 12 * Math.log2(disp.frequency / 440),
        note: nn.name,
        octave: nn.octave,
        ts,
        voiced: true,
      };
      const next = [...prev, pt];
      return next.length > PITCH_MAX ? next.slice(-PITCH_MAX) : next;
    });
  }, [t]);

  const startListen = useCallback(async () => {
    const { status } = await Audio.requestPermissionsAsync();
    if (status !== 'granted') { setError(t('micDenied')); return; }
    setError(null);
    setHistory([]);
    displayRef.current.reset();
    lastUiMs.current = 0;
    setIsActive(true);
  }, [t]);

  const onKeys = useCallback((notes: number[]) => {
    setPressed(notes);
    if (notes.length) {
      const n = notes[notes.length - 1];
      targetHzRef.current = midiToHz(n);
      setTarget(n);
    }
  }, []);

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

  const setOct = useCallback((n: 1 | 2) => {
    setOctaves(n);
    setStartMidi(m => Math.min(m, n === 1 ? 84 : 72));
  }, []);

  const displayCents = heard?.cents ?? 0;
  const tuneColor = heard && isActive ? centsToColor(displayCents) : '#3a3a4a';
  const inTune = heard && isActive && Math.abs(displayCents) <= 5;
  const loName = keyName(startMidi);
  const hiName = keyName(startMidi + span - 1);
  const heardMidi = heard ? 69 + 12 * Math.log2(heard.hz / 440) : null;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]}>
      {isActive && (
        <TunerEngine
          ref={webViewRef}
          onMessage={handleMessage}
          active={isActive}
          mode="tuner"
          minHz={detectRange.minHz}
          maxHz={detectRange.maxHz}
        />
      )}

      <View style={styles.topRow}>
        <Text style={styles.title}>{t('tabKeys')}</Text>
        <MetronomeBar
          bpm={clickBpm}
          running={clickOn}
          onToggle={toggleClick}
          onBump={bumpClickBpm}
          label={t('metronomeLabel')}
        />
      </View>

      <View style={styles.chipRow}>
        <Pressable onPress={() => setTimbre('piano')} style={[styles.chip, timbre === 'piano' && styles.chipOn]}>
          <Text style={[styles.chipText, timbre === 'piano' && styles.chipTextOn]}>{t('pianoTimbrePiano')}</Text>
        </Pressable>
        <Pressable onPress={() => setTimbre('sine')} style={[styles.chip, timbre === 'sine' && styles.chipOn]}>
          <Text style={[styles.chipText, timbre === 'sine' && styles.chipTextOn]}>{t('pianoTimbreSine')}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => setOct(1)} style={[styles.chip, octaves === 1 && styles.chipOn]}>
          <Text style={[styles.chipText, octaves === 1 && styles.chipTextOn]}>{t('pianoOct1')}</Text>
        </Pressable>
        <Pressable onPress={() => setOct(2)} style={[styles.chip, octaves === 2 && styles.chipOn]}>
          <Text style={[styles.chipText, octaves === 2 && styles.chipTextOn]}>{t('pianoOct2')}</Text>
        </Pressable>
      </View>

      <View style={styles.detectCard}>
        <View style={styles.detectRow}>
          {isActive ? <>
            <View style={styles.detectCol}>
              <Text style={styles.detectLbl}>{t('noteLabel')}</Text>
              <Text style={[styles.detectNote, { color: heard ? tuneColor : '#555568' }]}>
                {heard ? heard.name + heard.octave : '–'}
              </Text>
            </View>
            <View style={styles.detectMid}>
              <Text style={[styles.centsVal, { color: heard ? tuneColor : '#555568' }]}>
                {heard ? (displayCents > 0 ? '+' : '') + Math.round(displayCents) : '–'}
                <Text style={styles.centsSuffix}> ¢</Text>
              </Text>
              {heard ? inTune
                ? <Text style={styles.hit}>{t('inTune')}</Text>
                : <Text style={styles.miss}>{displayCents > 0 ? t('above') : t('below')}</Text>
                : <Text style={styles.wait}>{t('waiting')}</Text>}
            </View>
          </> : (
            <View style={{ flex: 1 }}>
              <Text style={styles.instrument}>{timbre === 'piano' ? 'YAMAHA C5' : t('pianoTimbreSine')}</Text>
              <Text style={styles.notes} numberOfLines={1} adjustsFontSizeToFit>
                {pressed.length ? pressed.map(keyName).join('   ') : target != null ? keyName(target) : loName + '  –  ' + hiName}
              </Text>
            </View>
          )}
          {timbre === 'piano' && (
            <Pressable onPress={() => setSustain(v => !v)} accessibilityRole="switch"
              accessibilityState={{ checked: sustain }} style={[styles.chip, { marginRight: 8 }, sustain && styles.chipOn]}>
              <Text style={[styles.chipText, sustain && styles.chipTextOn]}>
                {locale === 'ru' ? 'Педаль' : 'Sustain'}
              </Text>
            </Pressable>
          )}
          <TouchableOpacity
            onPress={isActive ? stopListen : startListen}
            style={[styles.micBtn, isActive && styles.micBtnOn]}
            accessibilityLabel={isActive ? 'STOP' : 'START'}
          >
            <Ionicons name={isActive ? 'mic' : 'mic-outline'} size={20} color={isActive ? '#0a0a0f' : '#e0e0e0'} />
          </TouchableOpacity>
        </View>
        {isActive && <Text style={styles.targetHint}>{t('pianoTarget')}: {target != null ? keyName(target) : '–'}</Text>}
        {error ? <Text style={styles.err}>{error}</Text> : null}
        {isActive && <MiniCentsStrip history={history} />}
      </View>

      <View style={styles.octRow}>
        <Pressable
          onPress={() => setStartMidi(m => Math.max(MIDI_MIN, m - 12))}
          style={[styles.octBtn, startMidi <= MIDI_MIN && styles.octBtnOff]}
          disabled={startMidi <= MIDI_MIN}
        >
          <Text style={styles.octBtnText}>−8va</Text>
        </Pressable>
        <Text style={styles.range}>{loName} → {hiName}</Text>
        <Pressable
          onPress={() => setStartMidi(m => Math.min(maxStart, m + 12))}
          style={[styles.octBtn, startMidi >= maxStart && styles.octBtnOff]}
          disabled={startMidi >= maxStart}
        >
          <Text style={styles.octBtnText}>+8va</Text>
        </Pressable>
      </View>

      <View style={styles.keyboard}>
        {focused && <PianoKeyboard
          start={startMidi}
          span={span}
          timbre={timbre}
          sustain={sustain}
          heard={heardMidi != null && Math.abs(heardMidi - Math.round(heardMidi)) < 0.45 ? Math.round(heardMidi) : null}
          onKeys={onKeys}
        />}
      </View>
      <View style={styles.credits}>
        <Text style={styles.credit} onPress={() => void Linking.openURL('https://github.com/Tonejs/audio/tree/master/salamander')}>
          Salamander Grand Piano · Alexander Holm
        </Text>
        <Text style={styles.credit} onPress={() => void Linking.openURL('https://creativecommons.org/licenses/by/3.0/')}>
          CC BY 3.0
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0a0a0f', paddingHorizontal: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { color: '#888', fontSize: 13, letterSpacing: 3, textTransform: 'uppercase', fontWeight: '700' },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: '#16161e', borderWidth: 1, borderColor: '#2a2a38' },
  chipOn: { borderColor: '#00e676', backgroundColor: '#00e67618' },
  chipText: { color: '#777', fontSize: 11, fontWeight: '800' },
  chipTextOn: { color: '#00e676' },
  detectCard: { backgroundColor: '#111118', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: '#1e1e28', marginBottom: 8 },
  detectRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  detectCol: { width: 72 },
  detectLbl: { color: '#444', fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  detectNote: { fontSize: 28, fontWeight: '800', lineHeight: 32, marginTop: 2 },
  detectMid: { flex: 1, alignItems: 'center' },
  centsVal: { fontSize: 26, fontWeight: '700' },
  centsSuffix: { fontSize: 14, fontWeight: '400' },
  hit: { color: '#00e676', fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 2 },
  miss: { color: '#ffeb3b', fontSize: 11, fontWeight: '700', marginTop: 2 },
  wait: { color: '#88889a', fontSize: 13, marginTop: 2 },
  targetHint: { color: '#555', fontSize: 11, fontWeight: '600', marginBottom: 4 },
  err: { color: '#ff5252', fontSize: 11, marginBottom: 4 },
  micBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1e1e28', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#2a2a38' },
  micBtnOn: { backgroundColor: '#00e676', borderColor: '#00e676' },
  octRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  octBtn: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#16161e', borderRadius: 10, borderWidth: 1, borderColor: '#2a2a38' },
  octBtnOff: { opacity: 0.35 },
  octBtnText: { color: '#bbb', fontSize: 12, fontWeight: '800' },
  range: { color: '#aaaabb', fontSize: 12, fontWeight: '600', letterSpacing: 0.6 },
  keyboard: { flex: 1, minHeight: 92, marginTop: 6 },
  instrument: { fontSize: 10, fontWeight: '700', color: '#aaaabb', letterSpacing: 1.6 },
  notes: { fontSize: 23, fontWeight: '700', color: '#bdf8dd', marginTop: 3, marginRight: 6 },
  credits: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 8 },
  credit: { color: '#9393a7', fontSize: 10 },
});
