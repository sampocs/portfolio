import React, { useCallback, useMemo } from 'react';
import { View, Text, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  useDerivedValue,
  withTiming,
  withDelay,
  runOnJS,
  Easing,
} from 'react-native-reanimated';
import { CartesianChart, Line, Area, useChartPressState, type ChartBounds, type PointsArray } from 'victory-native';
import { Circle, Group, LinearGradient, Line as SkiaLine, rect, vec } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle, formatCurrency } from '../styles/utils';
import { downsample, upsample } from '../utils/downsample';
import { useLaunchFading } from '../utils/launchGate';

export interface ChartDataPoint {
  x: number;
  y: number;
  date: string;
  value: number;
  originalData?: any; // For passing back original data structure
}

export interface FinancialChartProps {
  data: ChartDataPoint[];
  onDataPointSelected?: (dataPoint: any | null) => void;
  isLoading?: boolean;
  isCached?: boolean;
  isPositive?: boolean; // Override color logic
  formatLabel?: (value: number) => string; // Custom label formatting
  showGradient?: boolean;
  height?: number;
}

const DEFAULT_CHART_HEIGHT = 170;

// The chart runs edge to edge: it cancels the screen's side padding
const SCREEN_PADDING = theme.spacing.xl;

// About one point per two pixels: enough to keep every visible turn, few enough that the stroke stays crisp. Every
// range is plotted with exactly this many points, so switching ranges can morph one line into the next.
const PLOTTED_POINTS = 180;

// How the line and its fill morph to a new range
const RANGE_MORPH = { type: 'timing', duration: 380, easing: Easing.out(Easing.cubic) } as const;

// While a new range loads, the old line stays put, dimmed to this
const LOADING_OPACITY = 0.45;

// How long the first line takes to draw in, and how long it waits once the screen can be seen: the launch logo has
// just started fading, or a pushed screen is still sliding in
const REVEAL_DURATION = 650;
const REVEAL_DELAY = 100;

// The curve passes through every point without overshooting it, so peaks and dips are never exaggerated
const CURVE = 'monotoneX' as const;

const LINE_WIDTH = 2;
// A fuller fill, closer to Apple Stocks than Robinhood: strong under the line, still tinted near the bottom.
const GRADIENT_ALPHAS = ['8C', '40', '0A']; // 55%, 25%, 4%
const GRADIENT_POSITIONS = [0, 0.55, 1];
const SCRUB_DIMMED_OPACITY = 0.3;

const INIT_PRESS_STATE = { x: 0, y: { y: 0 } };
type PressState = ReturnType<typeof useChartPressState<typeof INIT_PRESS_STATE>>['state'];

function FinancialChart({
  data,
  onDataPointSelected,
  isLoading = false,
  isCached: _isCached = false, // Kept for callers; loading no longer depends on it
  isPositive,
  formatLabel = formatCurrency,
  showGradient = true,
  height: CHART_HEIGHT = DEFAULT_CHART_HEIGHT,
}: FinancialChartProps) {
  const chartWidth = Dimensions.get('window').width;


  // Plot exactly PLOTTED_POINTS evenly spaced points: long ranges are thinned (LTTB), short ones filled in along the
  // same curve. Each plotted point keeps the original record nearest to it, for scrubbing.
  const plottedData = useMemo(() => {
    if (!data || data.length === 0) return [];
    if (data.length >= PLOTTED_POINTS || data.length < 2) {
      const sampled = downsample(data, PLOTTED_POINTS, (point) => point.y);
      return sampled.map((item, index) => ({ x: index, y: item.y, originalData: item.originalData || item }));
    }
    return upsample(data.map((point) => point.y), PLOTTED_POINTS).map((point, index) => {
      const source = data[point.sourceIndex];
      return { x: index, y: point.y, originalData: source.originalData || source };
    });
  }, [data]);

  const { minValue, maxValue } = useMemo(() => {
    if (!data || data.length === 0) return { minValue: 0, maxValue: 0 };
    const values = data.map((d) => d.y);
    return { minValue: Math.min(...values), maxValue: Math.max(...values) };
  }, [data]);

  // 10% headroom above and below so the line never touches the reference lines
  const buffer = (maxValue - minValue) * 0.1;
  const bufferedMinValue = minValue - buffer;
  const bufferedMaxValue = maxValue + buffer;

  const lineIsPositive = useMemo(() => {
    if (isPositive !== undefined) return isPositive;
    if (data.length === 0) return true;
    return data[data.length - 1].y >= data[0].y;
  }, [data, isPositive]);
  const lineColor = lineIsPositive ? theme.colors.success : theme.colors.destructive;

  const { state: pressState, isActive: pressActive } = useChartPressState(INIT_PRESS_STATE);

  // Several plotted points can share one original (short ranges), so tick and report only when it changes
  const lastSelectedRef = React.useRef<any>(null);
  const handleIndexChange = useCallback(
    (index: number) => {
      if (index < 0 || index >= plottedData.length) {
        lastSelectedRef.current = null;
        onDataPointSelected?.(null);
        return;
      }
      const selected = plottedData[index].originalData;
      if (selected === lastSelectedRef.current) return;
      lastSelectedRef.current = selected;
      Haptics.selectionAsync();
      onDataPointSelected?.(selected);
    },
    [plottedData, onDataPointSelected]
  );

  // Report the snapped point only when it changes, so the summary and the haptic tick follow the finger
  useAnimatedReaction(
    () => (pressState.isActive.value ? pressState.matchedIndex.value : -1),
    (index, previous) => {
      if (index === previous) return;
      runOnJS(handleIndexChange)(index);
    }
  );

  // While a new range loads, the line on screen dims until the data arrives, then morphs into place
  const canPlot = plottedData.length > 1;
  const chartOpacity = useSharedValue(1);
  React.useEffect(() => {
    chartOpacity.value = withTiming(isLoading && canPlot ? LOADING_OPACITY : 1, { duration: isLoading ? 120 : 200 });
  }, [isLoading, canPlot]);
  const chartAnimatedStyle = useAnimatedStyle(() => ({ opacity: chartOpacity.value }));

  // The first time a line appears it draws in from the left, with its labels fading in alongside, instead of popping
  // in. Morphing between ranges only starts after that: the first path is measured before the chart has its size,
  // and morphing from it is what made the line seem to arrive after the chart.
  const reveal = useSharedValue(0);
  const [hasRevealed, setHasRevealed] = React.useState(false);
  const launchFading = useLaunchFading();
  React.useEffect(() => {
    if (!launchFading) return;
    if (!canPlot) {
      reveal.value = 0;
      setHasRevealed(false);
      return;
    }
    if (hasRevealed) return;
    reveal.value = withDelay(
      REVEAL_DELAY,
      withTiming(1, { duration: REVEAL_DURATION, easing: Easing.out(Easing.cubic) }, finished => {
        if (finished) runOnJS(setHasRevealed)(true);
      })
    );
  }, [canPlot, launchFading]);
  const revealClip = useDerivedValue(() => rect(0, 0, reveal.value * chartWidth, CHART_HEIGHT));
  const labelsAnimatedStyle = useAnimatedStyle(() => ({ opacity: reveal.value }));

  const showEmptyState = !isLoading && (!data || data.length === 0);
  const morph = hasRevealed ? RANGE_MORPH : undefined;

  return (
    <View style={styles.container}>
      {showEmptyState && (
        <View style={[styles.emptyState, { height: CHART_HEIGHT }]}>
          <Text style={[{ color: theme.colors.muted }, getTextStyle('md')]}>No data available</Text>
        </View>
      )}

      <View style={styles.chartContainer}>
        {canPlot && (
          <Animated.Text style={[styles.maxLabel, labelsAnimatedStyle]}>{formatLabel(maxValue)}</Animated.Text>
        )}

        <Animated.View style={[{ width: chartWidth, height: CHART_HEIGHT }, chartAnimatedStyle]}>
          {canPlot && (
            <CartesianChart
              data={plottedData}
              xKey="x"
              yKeys={['y']}
              chartPressState={pressState}
              domain={{ y: [bufferedMinValue, bufferedMaxValue] }}
            >
              {({ points, chartBounds }) => (
                <>
                  <ReferenceLines bounds={chartBounds} />
                  <Group clip={revealClip}>
                    {showGradient && (
                      <Area points={points.y} y0={chartBounds.bottom} curveType={CURVE} animate={morph}>
                        <LinearGradient
                          start={vec(0, chartBounds.top)}
                          end={vec(0, chartBounds.bottom)}
                          colors={GRADIENT_ALPHAS.map(alpha => lineColor + alpha)}
                          positions={GRADIENT_POSITIONS}
                        />
                      </Area>
                    )}
                    {pressActive ? (
                      <ScrubbedLine points={points.y} bounds={chartBounds} color={lineColor} pressState={pressState} />
                    ) : (
                      <PlotLine points={points.y} color={lineColor} animate={morph} />
                    )}
                  </Group>
                </>
              )}
            </CartesianChart>
          )}
        </Animated.View>

        {canPlot && (
          <Animated.Text style={[styles.minLabel, labelsAnimatedStyle]}>{formatLabel(minValue)}</Animated.Text>
        )}
      </View>
    </View>
  );
}

function PlotLine({
  points,
  color,
  opacity = 1,
  animate,
}: {
  points: PointsArray;
  color: string;
  opacity?: number;
  animate?: typeof RANGE_MORPH;
}) {
  return (
    <Line
      points={points}
      animate={animate}
      curveType={CURVE}
      strokeWidth={LINE_WIDTH}
      strokeCap="round"
      strokeJoin="round"
      color={color}
      opacity={opacity}
    />
  );
}

function ReferenceLines({ bounds }: { bounds: ChartBounds }) {
  // Half a pixel in from each edge so the hairlines aren't clipped by the canvas
  const top = bounds.top + 0.5;
  const bottom = bounds.bottom - 0.5;
  return (
    <Group color={theme.colors.muted} opacity={0.5} strokeWidth={0.5} style="stroke">
      <SkiaLine p1={vec(bounds.left, top)} p2={vec(bounds.right, top)} />
      <SkiaLine p1={vec(bounds.left, bottom)} p2={vec(bounds.right, bottom)} />
    </Group>
  );
}

/**
 * The line while the user scrubs: everything left of the finger stays bright, the rest dims, and a
 * cursor and dot follow the finger on the UI thread so they never lag behind it.
 */
function ScrubbedLine({
  points,
  bounds,
  color,
  pressState,
}: {
  points: PointsArray;
  bounds: ChartBounds;
  color: string;
  pressState: PressState;
}) {
  const x = pressState.x.position;
  const y = pressState.y.y.position;

  const brightClip = useDerivedValue(() => rect(0, 0, x.value, bounds.bottom + LINE_WIDTH));
  const cursorTop = useDerivedValue(() => vec(x.value, bounds.top));
  const cursorBottom = useDerivedValue(() => vec(x.value, bounds.bottom));

  return (
    <>
      <PlotLine points={points} color={color} opacity={SCRUB_DIMMED_OPACITY} />
      <Group clip={brightClip}>
        <PlotLine points={points} color={color} />
      </Group>
      <SkiaLine p1={cursorTop} p2={cursorBottom} color={theme.colors.muted} strokeWidth={1} opacity={0.7} />
      <Circle cx={x} cy={y} r={8} color={color} opacity={0.25} />
      <Circle cx={x} cy={y} r={4.5} color={color} />
    </>
  );
}

const styles = createStyles({
  container: {
    marginBottom: 0,
    marginHorizontal: -SCREEN_PADDING,
  },
  chartContainer: {
    position: 'relative',
    marginBottom: theme.spacing.lg,
  },
  maxLabel: {
    position: 'absolute',
    top: -16,
    right: SCREEN_PADDING,
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
    fontWeight: theme.typography.weights.normal,
    fontVariant: ['tabular-nums'],
    zIndex: 1,
  },
  minLabel: {
    position: 'absolute',
    bottom: -17,
    right: SCREEN_PADDING,
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
    fontWeight: theme.typography.weights.normal,
    fontVariant: ['tabular-nums'],
    zIndex: 1,
  },
  emptyState: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default React.memo(FinancialChart);
