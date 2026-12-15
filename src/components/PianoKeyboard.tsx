import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import WebView from 'react-native-webview';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { AndroidPiano } from '../utils/androidPiano';
import { pianoHtml } from '../utils/pianoHtml';
import { useLocale } from '../context/LocaleContext';

const samples: Record<number, number> = {
  36: require('../../assets/piano/C2.mp3'),
  39: require('../../assets/piano/Ds2.mp3'),
  42: require('../../assets/piano/Fs2.mp3'),
  45: require('../../assets/piano/A2.mp3'),
  48: require('../../assets/piano/C3.mp3'),
  51: require('../../assets/piano/Ds3.mp3'),
  54: require('../../assets/piano/Fs3.mp3'),
  57: require('../../assets/piano/A3.mp3'),
  60: require('../../assets/piano/C4.mp3'),
  63: require('../../assets/piano/Ds4.mp3'),
  66: require('../../assets/piano/Fs4.mp3'),
  69: require('../../assets/piano/A4.mp3'),
  72: require('../../assets/piano/C5.mp3'),
  75: require('../../assets/piano/Ds5.mp3'),
  78: require('../../assets/piano/Fs5.mp3'),
  81: require('../../assets/piano/A5.mp3'),
  84: require('../../assets/piano/C6.mp3'),
  87: require('../../assets/piano/Ds6.mp3'),
  90: require('../../assets/piano/Fs6.mp3'),
  93: require('../../assets/piano/A6.mp3'),
  96: require('../../assets/piano/C7.mp3'),
};
const nativeAudio = Platform.OS === 'android';
const source = { html: pianoHtml, baseUrl: 'https://localhost' };
type Props = {
  start: number;
  span: number;
  timbre: 'piano' | 'sine';
  sustain: boolean;
  heard: number | null;
  onKeys: (notes: number[]) => void;
};

function Keyboard({ start, span, timbre, sustain, heard, onKeys, retry }: Props & { retry: () => void }) {
  const { locale } = useLocale();
  const view = useRef<WebView<object>>(null);
  const fingers = useRef(new Map<number, number>());
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const engine = useRef<AndroidPiano | null>(null);
  useEffect(() => {
    if (!nativeAudio) return;
    const player = new AndroidPiano(samples, () => setFailed(true));
    engine.current = player;
    return () => {
      player.close();
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready || !engine.current) return;
    let active = true;
    setLoading(true);
    engine.current.prepare(start, span, timbre === 'sine').then(
      () => { if (active) setLoading(false); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [ready, start, span, timbre]);
  useEffect(() => {
    engine.current?.pedal(sustain);
  }, [ready, timbre, sustain]);

  useEffect(() => {
    if (!ready) return;
    view.current?.injectJavaScript('window.configure(' + JSON.stringify({ start, span, timbre, sustain, nativeAudio }) + ');true;');
  }, [ready, start, span, timbre, sustain]);
  useEffect(() => {
    if (ready) view.current?.injectJavaScript('window.highlight(' + JSON.stringify(heard) + ');true;');
  }, [ready, start, span, heard]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        engine.current?.stopAll();
        view.current?.injectJavaScript('window.stopKeys?.();true;');
      }
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setFailed(true), 20000);
    return () => clearTimeout(timer);
  }, [loading]);

  async function provide(notes: number[]) {
    // Limit concurrent reads on low-memory devices. A new keyboard owns its own ref.
    const queue = [...notes];
    async function worker() {
      while (queue.length && view.current) {
        const n = queue.shift()!;
        const asset = await Asset.fromModule(samples[n]).downloadAsync();
        if (!asset.localUri) throw Error('Missing piano sample ' + n);
        const b64 = await new File(asset.localUri).base64();
        view.current?.injectJavaScript('window.loadSample(' + n + ',"' + b64 + '");true;');
      }
    }
    await Promise.all([worker(), worker()]);
  }

  return (
    <View style={styles.frame}>
      <WebView<object>
        ref={view}
        source={source}
        style={styles.web}
        originWhitelist={['*']}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        onShouldStartLoadWithRequest={req => req.url === 'about:blank' || req.url === 'https://localhost/' || req.url === 'https://localhost'}
        onError={() => setFailed(true)}
        onContentProcessDidTerminate={() => setFailed(true)}
        onRenderProcessGone={() => setFailed(true)}
        onMessage={({ nativeEvent }) => {
          const msg = JSON.parse(nativeEvent.data);
          if (msg.type === 'ready') setReady(true);
          if (msg.type === 'need') void provide(msg.notes).catch(() => setFailed(true));
          if (msg.type === 'loaded') setLoading(msg.count < msg.total);
          if (msg.type === 'error') setFailed(true);
          if (msg.type === 'down' || msg.type === 'up') {
            if (msg.type === 'down') {
              engine.current?.down(msg.id, msg.note, msg.velocity);
              fingers.current.set(msg.id, msg.note);
            } else {
              engine.current?.up(msg.id);
              fingers.current.delete(msg.id);
            }
            onKeys(Array.from(new Set(fingers.current.values())));
          }
        }}
      />
      {(failed || (loading && (nativeAudio || timbre === 'piano'))) && (
        <Pressable disabled={!failed} onPress={retry} style={styles.notice}>
          <Text style={styles.text}>{failed
            ? locale === 'ru' ? 'Звук недоступен · Повторить' : 'Audio unavailable · Retry'
            : locale === 'ru' ? 'Загружаем звуки…' : 'Loading sounds…'}</Text>
        </Pressable>
      )}
    </View>
  );
}

export default function PianoKeyboard(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <Keyboard {...props} key={attempt} retry={() => {
    props.onKeys([]);
    setAttempt(a => a + 1);
  }} />;
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: 'hidden', borderRadius: 9, backgroundColor: '#10121a' },
  web: { flex: 1, backgroundColor: '#10121a' },
  notice: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#10121ac9' },
  text: { fontWeight: '700', color: '#fff', padding: 14 },
});
