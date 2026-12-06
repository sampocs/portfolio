import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Path } from 'react-native-svg';
import Animated, {
  useSharedValue,
  useAnimatedProps,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';

import { theme } from '../styles/theme';
import { TIMING, UI } from '../constants';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Slice geometry copied from assets/brand/mark-pie.svg so the JS mark is identical to the native splash image
const MARK_VIEW_BOX = '20 20 60 60';
const MARK_GRADIENT_ID = 'launchMarkGradient';
const MARK_SLICE_PATHS = [
  'M47 51.243L66.212 70.454A26.1 26.1 0 1 1 47 24.073Z',
  'M53 47L53 24.073A26.1 26.1 0 0 1 75.927 47Z',
  'M57.243 53L75.927 53A26.1 26.1 0 0 1 70.454 66.212Z',
];
const SLICE_STAGGER_MS = TIMING.LAUNCH_PULSE_CYCLE / MARK_SLICE_PATHS.length;

/**
 * Full-screen launch view that takes over from the native splash screen.
 * Draws the pie mark at the native splash geometry (150pt, centered in the window) and hides the
 * native splash on first layout, so the handoff is invisible; the slices then pulse in a slow wave.
 */
export default function LaunchScreen() {
  const hasHiddenSplash = useRef(false);

  const handleLayout = () => {
    if (hasHiddenSplash.current) return;
    hasHiddenSplash.current = true;
    SplashScreen.hideAsync().catch(() => {});
  };

  return (
    <View style={styles.container} onLayout={handleLayout}>
      <Svg width={UI.LAUNCH_MARK_SIZE} height={UI.LAUNCH_MARK_SIZE} viewBox={MARK_VIEW_BOX}>
        <Defs>
          <LinearGradient id={MARK_GRADIENT_ID} x1="0.2" y1="0" x2="0.8" y2="1">
            <Stop offset="0" stopColor="#6BFFAE" />
            <Stop offset="1" stopColor="#25E27C" />
          </LinearGradient>
        </Defs>
        {MARK_SLICE_PATHS.map((path, index) => (
          <PulsingSlice key={path} path={path} delayMs={index * SLICE_STAGGER_MS} />
        ))}
      </Svg>
    </View>
  );
}

// One slice, filled and stroked with the gradient (as in the brand SVG), dimming and brightening on a loop
function PulsingSlice({ path, delayMs }: { path: string; delayMs: number }) {
  const opacity = useSharedValue(1);

  // Start at full opacity so the first frame matches the native splash, then loop 1 -> min -> 1
  useEffect(() => {
    const halfCycle = { duration: TIMING.LAUNCH_PULSE_CYCLE / 2, easing: Easing.inOut(Easing.quad) };
    opacity.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(withTiming(UI.LAUNCH_SLICE_MIN_OPACITY, halfCycle), withTiming(1, halfCycle)),
        -1,
      ),
    );
  }, [delayMs, opacity]);

  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }));

  return (
    <AnimatedPath
      d={path}
      fill={`url(#${MARK_GRADIENT_ID})`}
      stroke={`url(#${MARK_GRADIENT_ID})`}
      strokeWidth={3.8}
      strokeLinejoin="round"
      animatedProps={animatedProps}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
