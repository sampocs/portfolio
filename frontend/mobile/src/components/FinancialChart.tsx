import React, { useCallback, useMemo } from 'react';
import { View, Text, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  useDerivedValue,
  withTiming,
  runOnJS,
  Easing,
} from 'react-native-reanimated';
import { CartesianChart, Line, Area, useChartPressState, type ChartBounds, type PointsArray } from 'victory-native';
import { Circle, Group, LinearGradient, Line as SkiaLine, rect, vec } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle, formatCurrency } from '../styles/utils';
import { downsample, upsample } from '../utils/downsample';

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
  isCached = false,
  isPositive,
  formatLabel = formatCurrency,
  showGradient = true,
  height: CHART_HEIGHT = DEFAULT_CHART_HEIGHT,
}: FinancialChartProps) {
  const chartWidth = Dimensions.get('window').width;

  const loadingOpacity = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);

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

  // With a line already on screen, a new range just dims it until the data arrives, then morphs it into place; the
  // blanking overlay is only for the very first load.
  const hasLine = plottedData.length > 1;
  const chartOpacity = useSharedValue(1);
  React.useEffect(() => {
    chartOpacity.value = withTiming(isLoading && hasLine ? LOADING_OPACITY : 1, { duration: isLoading ? 120 : 200 });
  }, [isLoading, hasLine]);
  const chartAnimatedStyle = useAnimatedStyle(() => ({ opacity: chartOpacity.value }));

  React.useEffect(() => {
    if (isLoading && hasLine) return;
    if (isLoading) {
      const duration = isCached ? 60 : 120;
      const loadDuration = isCached ? 50 : 100;
      overlayOpacity.value = withTiming(0.95, { duration, easing: Easing.out(Easing.quad) });
      loadingOpacity.value = withTiming(1, { duration: loadDuration, easing: Easing.out(Easing.quad) });
      return;
    }

    const fadeDuration = isCached ? 50 : 100;
    const overlayDuration = isCached ? 75 : 150;
    const delay = isCached ? 10 : 20;
    loadingOpacity.value = withTiming(0, { duration: fadeDuration, easing: Easing.in(Easing.quad) });
    const timer = setTimeout(() => {
      overlayOpacity.value = withTiming(0, { duration: overlayDuration, easing: Easing.out(Easing.quad) });
    }, delay);
    return () => clearTimeout(timer);
  }, [isLoading, isCached, hasLine]);

  const loadingAnimatedStyle = useAnimatedStyle(() => ({ opacity: loadingOpacity.value }));
  const overlayAnimatedStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));

  const showEmptyState = !isLoading && (!data || data.length === 0);
  const canPlot = plottedData.length > 1;

  return (
    <View style={styles.container}>
      {((isLoading && !hasLine) || showEmptyState) && (
        <Animated.View style={[styles.overlayContainer, loadingAnimatedStyle, { height: CHART_HEIGHT + 50 }]}>
          <View style={[styles.loadingContainer, { height: CHART_HEIGHT }]}>
            {isLoading ? (
              <View style={{ width: chartWidth, height: CHART_HEIGHT, backgroundColor: theme.colors.background }} />
            ) : (
              <Text style={[{ color: theme.colors.muted }, getTextStyle('md')]}>No data available</Text>
            )}
          </View>
        </Animated.View>
      )}

      <View style={styles.chartContainer}>
        <Text style={styles.maxLabel}>{formatLabel(maxValue)}</Text>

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
                  {showGradient && (
                    <Area points={points.y} y0={chartBounds.bottom} curveType={CURVE} animate={RANGE_MORPH}>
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
                    <PlotLine points={points.y} color={lineColor} animate />
                  )}
                </>
              )}
            </CartesianChart>
          )}
        </Animated.View>

        <Text style={styles.minLabel}>{formatLabel(minValue)}</Text>

        {/* Hides the chart while a new duration loads */}
        <Animated.View pointerEvents="none" style={[styles.transitionOverlay, overlayAnimatedStyle]} />
      </View>
    </View>
  );
}

function PlotLine({
  points,
  color,
  opacity = 1,
  animate = false,
}: {
  points: PointsArray;
  color: string;
  opacity?: number;
  animate?: boolean;
}) {
  return (
    <Line
      points={points}
      animate={animate ? RANGE_MORPH : undefined}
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
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
  },
  overlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: theme.colors.background,
  },
  transitionOverlay: {
    position: 'absolute',
    top: -15,
    left: 0,
    right: 0,
    bottom: -15,
    backgroundColor: theme.colors.background,
    zIndex: 20,
  },
});

export default React.memo(FinancialChart);
