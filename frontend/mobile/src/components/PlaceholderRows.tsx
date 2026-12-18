import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { theme } from '../styles/theme';
import { createStyles } from '../styles/utils';

interface PlaceholderRowsProps {
  count: number;
}

/**
 * PlaceholderRows - Row-shaped stand-ins, laid out like the holding and watch list rows (logo, two lines on the
 * left, two on the right), that pulse gently while a list loads under a screen's real title and controls.
 */
export default function PlaceholderRows({ count }: PlaceholderRowsProps) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [opacity]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={pulseStyle}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.logo} />
          <View style={styles.left}>
            <View style={[styles.bar, styles.titleBar]} />
            <View style={[styles.bar, styles.subBar]} />
          </View>
          <View style={styles.right}>
            <View style={[styles.bar, styles.valueBar]} />
            <View style={[styles.bar, styles.changeBar]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = createStyles({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.chip,
    marginRight: theme.spacing.md,
  },
  left: {
    flex: 1,
  },
  right: {
    alignItems: 'flex-end',
  },
  bar: {
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.chip,
  },
  titleBar: {
    width: 56,
    marginBottom: 8,
  },
  subBar: {
    width: 110,
  },
  valueBar: {
    width: 72,
    marginBottom: 8,
  },
  changeBar: {
    width: 104,
  },
});
