import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  FadeInLeft,
  FadeInRight,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { theme } from '../styles/theme';
import { createStyles, formatTradeDate } from '../styles/utils';
import { AssetService } from '../services/assetService';
import { AssetDuration, AssetPriceChange, AssetTrade, ProcessedPriceData } from '../data/assetTypes';
import AssetPriceHeader from '../components/AssetPriceHeader';
import { AssetDurationSelector } from '../components/DurationSelector';
import FinancialChart, { ChartDataPoint, ChartMarker, ChartReferenceLine } from '../components/FinancialChart';
import AssetHoldingsSummary from '../components/AssetHoldingsSummary';
import TradesList from '../components/TradesList';
import { useData } from '../contexts/DataContext';
import { DURATIONS, PERIOD_LABELS } from '../constants';
import { getAssetLogo } from '../utils/assetRegistry';

interface AssetDetailScreenProps {
  route: {
    params: {
      symbol: string;
      assetName?: string;
      mode: 'price' | 'portfolio';
    };
  };
  navigation: {
    goBack: () => void;
  };
}

// What the big number and the chart show: the holding's value, or the asset's own price
type AssetView = 'value' | 'price';

const VIEW_LABELS: Record<AssetView, string> = { value: 'Value', price: 'Price' };

// Matches the Portfolio chart, so the two pages line up
const CHART_HEIGHT = 196;

// How long the header's numbers keep rolling after a range change
const ROLL_DURATION_MS = 500;

// A sideways swipe switches between Value and Price once it travels this far or flicks this fast, as on Allocations
const SWIPE_DISTANCE = 50;
const SWIPE_VELOCITY = 500;

// iOS's swipe back starts at the screen's left edge. The swipe areas already begin at the page's 20 pt side padding;
// this keeps another 16 pt clear, so a drag starting in the left 36 pt always goes back instead of switching views.
const BACK_SWIPE_EDGE_INSET = 16;

// The new view's figures slide in from the side they were swiped from, starting this faint
const SWITCH_START_OPACITY = 0.35;

// One response, remembered with the view it was fetched for: while a newly picked tab loads, the screen keeps
// showing the previous view's data, labelled as that view, instead of mixing the two
interface LoadedAssetData {
  view: AssetView;
  data: any;
}

function AssetViewTabs({ selected, onSelect }: { selected: AssetView; onSelect: (view: AssetView) => void }) {
  return (
    <View style={styles.tabs}>
      {(Object.keys(VIEW_LABELS) as AssetView[]).map(view => {
        const isSelected = view === selected;
        return (
          <TouchableOpacity
            key={view}
            style={[styles.tab, isSelected && styles.tabSelected]}
            onPress={() => onSelect(view)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            hitSlop={{ top: 8, bottom: 4 }}
          >
            <Text style={[styles.tabText, isSelected && styles.tabTextSelected]}>{VIEW_LABELS[view]}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Stands in for the big number and its change line until the first response arrives
function HeaderPlaceholder({ assetName }: { assetName?: string }) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [opacity]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View style={styles.placeholder}>
      <Text style={styles.placeholderLabel}>{assetName || 'Asset'}</Text>
      <Animated.View style={pulseStyle}>
        <View style={[styles.placeholderBar, styles.placeholderValue]} />
        <View style={[styles.placeholderBar, styles.placeholderChange]} />
      </Animated.View>
    </View>
  );
}

// Prices and holding values both arrive as { date, price } series; the chart reads y and keeps the record for
// scrubbing, which in the value view carries the point's cash flows
function toChartData(series: ProcessedPriceData[]): ChartDataPoint[] {
  return series.map((item, index) => ({
    x: index,
    y: item.price,
    date: item.date,
    value: item.price,
    originalData: item,
  }));
}

export default function AssetDetailScreen({ route, navigation }: AssetDetailScreenProps) {
  const { symbol, assetName, mode } = route.params;
  const { dataMode, positions } = useData();

  // The value view charts the holding, so it needs the position behind the symbol. Without one (an asset opened
  // from the watch list that was never bought) there is only the price, and no tabs.
  const position = positions.find(item => item.asset === symbol);
  const canShowValue = position !== undefined;

  const imageSource = getAssetLogo(symbol);
  const [view, setView] = useState<AssetView>(mode === 'portfolio' && canShowValue ? 'value' : 'price');
  const [selectedDuration, setSelectedDuration] = useState<AssetDuration>(DURATIONS.INITIAL_ASSET);
  const [loaded, setLoaded] = useState<LoadedAssetData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isChartLoading, setIsChartLoading] = useState(false);
  const [selectedDataPoint, setSelectedDataPoint] = useState<any>(null);
  const [isDurationChanging, setIsDurationChanging] = useState(false);
  // The figures only slide in after a switch, not when the page first opens
  const [hasSwitchedView, setHasSwitchedView] = useState(false);

  // Tabs and ranges can be tapped faster than responses arrive; only the latest request may land
  const latestRequest = useRef(0);

  const loadAssetData = async (duration: AssetDuration, nextView: AssetView) => {
    const request = latestRequest.current + 1;
    latestRequest.current = request;
    setIsChartLoading(true);

    try {
      const data =
        nextView === 'value' && position !== undefined
          ? await AssetService.getAssetPortfolioDetails(symbol, duration, dataMode, position)
          : await AssetService.getAssetDetails(symbol, duration, dataMode);
      if (request !== latestRequest.current) return;
      setLoaded({ view: nextView, data });
      setLoadFailed(false);
    } catch (error) {
      console.error('Error loading asset data:', error);
      if (request === latestRequest.current) setLoadFailed(true);
    } finally {
      if (request === latestRequest.current) setIsChartLoading(false);
    }
  };

  useEffect(() => {
    loadAssetData(selectedDuration, view);
  }, [symbol, dataMode]);

  const handleDurationChange = async (duration: AssetDuration) => {
    setSelectedDataPoint(null);
    setSelectedDuration(duration);
    setIsDurationChanging(true);
    await loadAssetData(duration, view);
    // Keeps the numbers rolling a little past the data's arrival so the animation can finish
    setTimeout(() => setIsDurationChanging(false), ROLL_DURATION_MS);
  };

  const handleViewChange = (nextView: AssetView) => {
    if (nextView === view || !canShowValue) return;
    setSelectedDataPoint(null);
    setHasSwitchedView(true);
    setView(nextView);
    loadAssetData(selectedDuration, nextView);
  };

  // Swiping left moves to Price, right back to Value, like stepping through the tabs. It only claims clearly
  // sideways drags, so the page still scrolls. The chart is left out: a sideways drag there is a scrub, so the swipe
  // is attached separately to the part above the chart and the part below it.
  const makeSwipe = () =>
    Gesture.Pan()
      .runOnJS(true)
      .hitSlop({ left: -BACK_SWIPE_EDGE_INSET })
      .activeOffsetX([-20, 20])
      .failOffsetY([-12, 12])
      .onEnd(event => {
        if (event.translationX < -SWIPE_DISTANCE || event.velocityX < -SWIPE_VELOCITY) handleViewChange('price');
        else if (event.translationX > SWIPE_DISTANCE || event.velocityX > SWIPE_VELOCITY) handleViewChange('value');
      });
  const swipeAbove = makeSwipe();
  const swipeBelow = makeSwipe();

  const data = loaded?.data;
  const showsValue = loaded?.view === 'value';

  // The header follows the finger while the chart is scrubbed, measured from the start of the range
  const getPriceChange = (): AssetPriceChange => {
    if (!selectedDataPoint) return data.priceChange;

    // The value view measures the point against the window baseline using its own cumulative cash flows, so the
    // gain stays net of buys and sells
    if (showsValue) {
      return AssetService.computeWindowGain(selectedDataPoint, data.baseline);
    }

    const selectedPrice = selectedDataPoint.price ?? selectedDataPoint.value;
    const firstPrice = data.processedPriceData[0]?.price ?? selectedPrice;
    const changeAmount = selectedPrice - firstPrice;
    return {
      currentPrice: selectedPrice,
      previousPrice: firstPrice,
      changeAmount,
      changePercent: firstPrice > 0 ? (changeAmount / firstPrice) * 100 : 0,
      isPositive: changeAmount >= 0,
    };
  };

  // In the price view, your own position is drawn onto the price: the average cost you hold at, and a dot for
  // each buy and sell inside the range. Everything the chart takes is memoized on the response: the chart resets
  // its scrub whenever its data changes, so rebuilding it on each render (every scrubbed point re-renders the
  // header) would cancel the scrub after its first point.
  const ownsSome = data !== undefined && data.holdings.owned > 0;
  const referenceLine = useMemo<ChartReferenceLine | undefined>(
    () =>
      data && !showsValue && ownsSome
        ? { value: data.holdings.averagePrice, label: `Avg cost ${formatCurrencyCompact(data.holdings.averagePrice)}` }
        : undefined,
    [loaded]
  );
  const markers = useMemo<ChartMarker[] | undefined>(
    () =>
      data && !showsValue
        ? data.tradeData.trades
            .filter((trade: AssetTrade) => !trade.excluded)
            .map((trade: AssetTrade) => ({
              date: trade.date,
              color: trade.action === 'BUY' ? theme.colors.success : theme.colors.destructive,
            }))
        : undefined,
    [loaded]
  );

  const chartData = useMemo(
    () => (data ? toChartData(showsValue ? data.processedValueData : data.processedPriceData) : []),
    [loaded]
  );
  const hasTrades = data !== undefined && data.tradeData.trades.length > 0;

  // Price sits to the right of Value, so it slides in from the right and Value from the left
  const switchDirection = loaded?.view === 'price' ? 1 : -1;

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={navigation.goBack}
            accessibilityLabel="Back"
            hitSlop={4}
          >
            <ChevronLeft size={22} color={theme.colors.foreground} />
          </TouchableOpacity>

          <View style={styles.headerTitle}>
            {imageSource ? (
              <Image source={imageSource} style={styles.headerLogo} resizeMode="contain" />
            ) : (
              <View style={styles.headerLogoFallback}>
                <Text style={styles.headerLogoText}>{symbol}</Text>
              </View>
            )}
            <Text style={styles.headerText}>{symbol}</Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView style={styles.scrollContent}>
          <GestureDetector gesture={swipeAbove}>
            <View>
              {canShowValue && <AssetViewTabs selected={view} onSelect={handleViewChange} />}

              {data ? (
                <Animated.View
                  key={loaded?.view}
                  entering={
                    hasSwitchedView
                      ? (switchDirection === 1 ? FadeInRight : FadeInLeft)
                          .duration(220)
                          .withInitialValues({
                            opacity: SWITCH_START_OPACITY,
                            transform: [{ translateX: 24 * switchDirection }],
                          })
                      : undefined
                  }
                >
                  <AssetPriceHeader
                    priceChange={getPriceChange()}
                    assetName={assetName}
                    periodLabel={PERIOD_LABELS[selectedDuration] ?? ''}
                    selectedDate={selectedDataPoint?.date ? formatTradeDate(selectedDataPoint.date) : undefined}
                    animateChanges={isDurationChanging}
                  />
                </Animated.View>
              ) : loadFailed ? (
                <View style={styles.placeholder}>
                  <Text style={styles.placeholderLabel}>{assetName || 'Asset'}</Text>
                  <Text style={styles.errorText}>Couldn't load {symbol}</Text>
                </View>
              ) : (
                <HeaderPlaceholder assetName={assetName} />
              )}
            </View>
          </GestureDetector>

          <FinancialChart
            data={chartData}
            onDataPointSelected={setSelectedDataPoint}
            isLoading={isChartLoading || !data}
            isPositive={data?.priceChange.isPositive}
            showGradient={true}
            height={CHART_HEIGHT}
            referenceLine={referenceLine}
            markers={markers}
          />

          <GestureDetector gesture={swipeBelow}>
            <View>
              <View style={styles.durationSelectorContainer}>
                <AssetDurationSelector
                  selectedDuration={selectedDuration}
                  onDurationChange={handleDurationChange}
                  isPositive={data?.priceChange.isPositive ?? true}
                />
              </View>

              {hasTrades && <AssetHoldingsSummary symbol={symbol} holdings={data.holdings} />}
              {hasTrades && <TradesList trades={data.tradeData.trades} symbol={symbol} />}
            </View>
          </GestureDetector>
        </ScrollView>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

// The average-cost label is small, so a price over $1,000 drops its cents
function formatCurrencyCompact(value: number): string {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value >= 1000 ? 0 : 2,
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  });
}

const styles = createStyles({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.sm,
    backgroundColor: theme.colors.background,
  },
  // Round, like the buttons in the Portfolio header
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogo: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 6,
  },
  headerLogoFallback: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  headerLogoText: {
    color: theme.colors.foreground,
    fontSize: 8,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
  },
  headerText: {
    color: theme.colors.foreground,
    fontSize: 17,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
  },
  // Balances the back button so the title stays centred
  headerSpacer: {
    width: 40,
  },
  scrollContent: {
    flex: 1,
    paddingHorizontal: theme.spacing.xl,
  },
  tabs: {
    flexDirection: 'row',
    gap: theme.spacing.xl,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.md,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  tab: {
    paddingBottom: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    // Sits the underline on the hairline instead of above it
    marginBottom: -0.5,
  },
  tabSelected: {
    borderBottomColor: theme.colors.foreground,
  },
  tabText: {
    color: theme.colors.muted,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
  },
  tabTextSelected: {
    color: theme.colors.foreground,
  },
  placeholder: {
    marginBottom: theme.spacing.lg,
  },
  placeholderLabel: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    letterSpacing: 0.2,
  },
  placeholderBar: {
    borderRadius: 6,
    backgroundColor: theme.colors.chip,
  },
  // Sized to the 40 pt figure and the change line under it, so nothing shifts when they arrive
  placeholderValue: {
    width: 190,
    height: 34,
    marginTop: 8,
  },
  placeholderChange: {
    width: 150,
    height: 16,
    marginTop: 10,
  },
  errorText: {
    color: theme.colors.destructive,
    fontSize: 15,
    fontFamily: theme.typography.fontFamily,
    marginTop: theme.spacing.sm,
  },
  durationSelectorContainer: {
    marginTop: theme.spacing.xs,
    zIndex: 999,
    elevation: 999,
  },
});
