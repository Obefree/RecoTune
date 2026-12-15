import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import Animated, {
  interpolateColor, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, type FrameInfo,
} from 'react-native-reanimated';
import { stepNeedle } from '../utils/needleMotion';

/** Half-circle. 0¢ is straight up, ±50¢ are the left and right ends. */
const SWEEP = 90;

const STOPS: { at: number; rgb: [number, number, number] }[] = [
  { at: 0, rgb: [61, 220, 106] },
  { at: 6, rgb: [61, 220, 106] },
  { at: 10, rgb: [245, 208, 0] },
  { at: 16, rgb: [245, 208, 0] },
  { at: 22, rgb: [240, 138, 18] },
  { at: 32, rgb: [240, 138, 18] },
  { at: 38, rgb: [225, 6, 0] },
  { at: 50, rgb: [225, 6, 0] },
];

function mix(a: [number, number, number], b: [number, number, number], t: number) {
  const u = Math.max(0, Math.min(1, t));
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * u));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function zoneColor(cents: number) {
  const a = Math.min(50, Math.abs(cents));
  let i = 1;
  while (i < STOPS.length && a > STOPS[i].at) i += 1;
  const lo = STOPS[i - 1];
  const hi = STOPS[Math.min(i, STOPS.length - 1)];
  const span = hi.at - lo.at;
  return span <= 0 ? mix(lo.rgb, hi.rgb, 1) : mix(lo.rgb, hi.rgb, (a - lo.at) / span);
}

function pt(deg: number, r: number, cx: number, cy: number) {
  const rad = (deg * Math.PI) / 180;
  return [cx + Math.sin(rad) * r, cy - Math.cos(rad) * r] as const;
}

function arcD(a0: number, a1: number, r: number, cx: number, cy: number) {
  const [x0, y0] = pt(a0, r, cx, cy);
  const [x1, y1] = pt(a1, r, cx, cy);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

interface Props {
  cents: number | null;
}

// Only repaint the fixed scale on resize.
const Dial = React.memo(function Dial({ W, H }: { W: number; H: number }) {
  const cx = W / 2;
  const cy = H - 24;
  const r = Math.min(cx - 16, cy - 14);
  const band = 9;

  const slices: { d: string; color: string }[] = [];
  for (let a = -SWEEP; a < SWEEP; a += 5) {
    const mid = a + 2.5;
    slices.push({
      d: arcD(a + 0.55, a + 4.45, r, cx, cy),
      color: zoneColor((mid / SWEEP) * 50),
    });
  }

  const ticks = [];
  for (let c = -50; c <= 50; c += 5) {
    const a = (c / 50) * SWEEP;
    const major = c % 10 === 0;
    const outer = pt(a, r - band / 2 - 3, cx, cy);
    const inner = pt(a, r - band / 2 - (major ? 14 : 9), cx, cy);
    ticks.push({ c, major, x1: outer[0], y1: outer[1], x2: inner[0], y2: inner[1] });
  }

  const labels = [-30, -15, 0, 15, 30].map(c => {
    const p = pt((c / 50) * SWEEP, r - band / 2 - 28, cx, cy);
    return { c, x: p[0], y: p[1] };
  });
  const scaleBottom = cy;
  const endLabels = [-50, 50].map(c => {
    const outward = c > 0 ? 1 : -1;
    const edge = cx + outward * (r + band / 2);
    return { c, edge, x: edge - outward * 6 };
  });

  return (
    <>
      <Svg width={W} height={H}>
        <Path
          d={arcD(-SWEEP, SWEEP, r, cx, cy)}
          stroke="#1a2030"
          strokeWidth={band + 6}
          fill="none"
          strokeLinecap="butt"
        />
        {slices.map((slice, i) => (
          <Path key={i} d={slice.d} stroke={slice.color} strokeWidth={band} fill="none" />
        ))}
        {ticks.map(tick => (
          <Line
            key={tick.c}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={tick.major ? '#e8edf4' : '#7d8494'}
            strokeWidth={tick.major ? 2 : 1.5}
            strokeLinecap="round"
          />
        ))}
        {endLabels.map(label => (
          <Line
            key={`end-${label.c}`}
            x1={label.edge}
            y1={scaleBottom}
            x2={label.x}
            y2={scaleBottom}
            stroke="#e8edf4"
            strokeWidth={2}
            strokeLinecap="round"
          />
        ))}
        <Path d={arcD(-9, 9, r - 24, cx, cy)} stroke="#54efb1" strokeWidth={3} fill="none" />
      </Svg>

      {labels.map(label => (
        <Text
          key={label.c}
          pointerEvents="none"
          style={[
            styles.tickLabel,
            {
              left: label.x - 18,
              top: label.y - 9,
              color: label.c === 0 ? '#3DDC6A' : '#9aa3b2',
              fontSize: label.c === 0 ? 16 : 12,
            },
          ]}
        >
          {label.c > 0 ? `+${label.c}` : `${label.c}`}
        </Text>
      ))}
      {endLabels.map(label => (
        <Text
          key={label.c}
          pointerEvents="none"
          style={[
            styles.endLabel,
            { left: label.x - 20, textAlign: 'center' },
            { top: scaleBottom + 4 },
          ]}
        >
          {label.c > 0 ? `+${label.c}` : `${label.c}`}
        </Text>
      ))}

    </>
  );
});

export default React.memo(function TunerNeedle({ cents }: Props) {
  const { width } = useWindowDimensions();
  const W = Math.min(width - 48, 380);
  const H = Math.round(W * 0.56);
  const cx = W / 2, cy = H - 24;
  const r = Math.min(cx - 16, cy - 14);
  const input = useSharedValue<number | null>(null);
  const position = useSharedValue(0);
  const visibility = useSharedValue(0);
  React.useEffect(() => {
    input.value = cents != null && Number.isFinite(cents) ? cents : null;
  }, [cents, input]);

  const frame = useFrameCallback(React.useCallback(({ timeSincePreviousFrame }: FrameInfo) => {
    'worklet';
    const target = input.value;
    const dt = Math.min(32, timeSincePreviousFrame ?? 16);
    if (target == null) {
      if (visibility.value > 0) visibility.value = Math.max(0, visibility.value - dt / 160);
      return;
    }
    // Fade back in at the measured pitch after silence. Never sweep across
    // the whole scale when the nearest note flips from +50 to -50 cents.
    if (visibility.value === 0) position.value = target;
    if (Math.abs(position.value - target) > 60) {
      visibility.value = Math.max(0, visibility.value - dt / 80);
      return;
    }
    if (visibility.value < 1) visibility.value = Math.min(1, visibility.value + dt / 95);
    position.value = stepNeedle(position.value, target, dt);
  }, [input, position, visibility]), false);

  const active = cents != null;
  React.useEffect(() => {
    if (active) {
      frame.setActive(true);
      return;
    }
    const timer = setTimeout(() => {
      frame.setActive(false);
      visibility.value = 0;
    }, 220);
    return () => clearTimeout(timer);
  }, [active, frame, visibility]);

  const pointer = useAnimatedStyle(() => ({
    transform: [{ rotate: (position.value * SWEEP / 50) + 'deg' }],
    opacity: visibility.value,
  }));
  const tint = useDerivedValue(() => interpolateColor(
    Math.abs(position.value), [4, 8, 14, 20], ['#00e676', '#ffeb3b', '#ffeb3b', '#ff5252'],
  ));
  const blade = useAnimatedStyle(() => ({ borderBottomColor: tint.value }));
  const tip = useAnimatedStyle(() => ({ backgroundColor: tint.value }));
  const length = r - 4;
  return (
    <View style={[styles.wrap, { width: W, height: H }]}>
      <Dial W={W} H={H} />
      <Animated.View pointerEvents="none" style={[
        { position: 'absolute', top: cy - length - 8, left: cx - 8, width: 16, height: 2 * (length + 8) },
        pointer,
      ]}>
        <Animated.View style={[styles.blade, { borderBottomWidth: length }, blade]} />
        <Animated.View style={[styles.halo, tip]} />
        <Animated.View style={[styles.tip, tip]} />
      </Animated.View>
      <View pointerEvents="none" style={[styles.hub, { left: cx - 11, top: cy - 11 }]}>
        <Animated.View style={[styles.pivot, tip, pointer]} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center' },
  blade: {
    position: 'absolute', top: 8, left: 4, width: 0, height: 0,
    borderLeftWidth: 4, borderRightWidth: 4, borderLeftColor: 'transparent', borderRightColor: 'transparent',
  },
  halo: { position: 'absolute', width: 16, height: 16, borderRadius: 8, opacity: 0.26 },
  tip: {
    position: 'absolute', left: 3, top: 3, width: 10, height: 10,
    borderWidth: 1.5, borderColor: '#fff', borderRadius: 5,
  },
  hub: {
    position: 'absolute', width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#111925', borderWidth: 2, borderColor: '#57667f',
    alignItems: 'center', justifyContent: 'center',
  },
  pivot: { width: 9, height: 9, borderRadius: 5 },
  tickLabel: {
    position: 'absolute',
    width: 36,
    textAlign: 'center',
    fontWeight: '800',
  },
  endLabel: {
    position: 'absolute',
    width: 40,
    color: '#9aa3b2',
    fontSize: 12,
    fontWeight: '800',
  },
});
