import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated';
import { theme } from '../styles/theme';
import { screenHeaderStyles } from '../styles/screenHeader';
import { createStyles, formatCurrency } from '../styles/utils';
import AllocationGroupingSelector, { AllocationGroupingType } from '../components/AllocationGroupingSelector';
import AllocationBars from '../components/AllocationBars';
import AllocationLegend from '../components/AllocationLegend';
import AssetAllocationList from '../components/AssetAllocationList';
import AssetChartLegend from '../components/AssetChartLegend';
import SkeletonLoadingScreen from '../components/SkeletonLoadingScreen';
import { useData } from '../contexts/DataContext';
import {
  aggregateAssetsByMarket,
  aggregateAssetsBySegment,
  marketToGeneric,
  segmentToGeneric,
  getMarketColor,
  getSegmentColor,
} from '../data/utils';
import { dollarsToRebalance } from '../data/rebalance';
import { isClosedPosition } from '../constants';

// The chips' order, which a horizontal swipe steps through
const GROUPINGS: AllocationGroupingType[] = ['markets', 'segments', 'assets'];

// A swipe counts once it's this far, or this fast, sideways
const SWIPE_DISTANCE = 50;
const SWIPE_VELOCITY = 500;

// The new view starts faint rather than invisible, so the switch never shows a blank frame
const SWITCH_START_OPACITY = 0.35;

export default function AllocationsScreen() {
  const [selectedGrouping, setSelectedGrouping] = useState<AllocationGroupingType>('markets');
  // Which side the new view slides in from: the right when moving forward through the chips
  const [direction, setDirection] = useState<1 | -1>(1);
  const [localRefreshing, setLocalRefreshing] = useState(false);

  const { positions, isLoading, refreshData } = useData();

  // Hide only zero-target dust: a closed position nobody is targeting anymore
  // would otherwise show as a slice no one will ever rebalance, and drag its
  // empty segment (e.g. Crypto Stocks) along with it. A zero-target asset that
  // still holds real money stays visible since it still needs selling down.
  const openPositions = useMemo(
    () =>
      positions.filter(
        asset => !(parseFloat(asset.target_allocation) === 0 && isClosedPosition(parseFloat(asset.value)))
      ),
    [positions]
  );

  const marketData = useMemo(() => aggregateAssetsByMarket(openPositions).map(marketToGeneric), [openPositions]);
  const segmentData = useMemo(() => aggregateAssetsBySegment(openPositions).map(segmentToGeneric), [openPositions]);
  const totalValue = useMemo(
    () => openPositions.reduce((total, asset) => total + parseFloat(asset.value), 0),
    [openPositions]
  );

  const currentData = selectedGrouping === 'segments' ? segmentData : marketData;
  const getColor = selectedGrouping === 'segments' ? getSegmentColor : getMarketColor;

  // The money to move is counted at the level being looked at: rebalancing whole markets moves less than
  // rebalancing every asset inside them
  const toMove = useMemo(() => {
    if (selectedGrouping !== 'assets') {
      return dollarsToRebalance(currentData.map(item => item.dollarDelta));
    }
    return dollarsToRebalance(
      openPositions.map(asset => parseFloat(asset.value) - (parseFloat(asset.target_allocation) / 100) * totalValue)
    );
  }, [selectedGrouping, currentData, openPositions, totalValue]);

  const selectGrouping = (grouping: AllocationGroupingType) => {
    if (grouping === selectedGrouping) return;
    setDirection(GROUPINGS.indexOf(grouping) > GROUPINGS.indexOf(selectedGrouping) ? 1 : -1);
    setSelectedGrouping(grouping);
  };

  const step = (by: 1 | -1) => {
    const next = GROUPINGS[GROUPINGS.indexOf(selectedGrouping) + by];
    if (next) selectGrouping(next);
  };

  // Swiping left moves to the next chip, right to the previous one. It only claims clearly sideways drags, so the
  // list still scrolls vertically and the chips still take taps.
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-20, 20])
    .failOffsetY([-12, 12])
    .onEnd(event => {
      if (event.translationX < -SWIPE_DISTANCE || event.velocityX < -SWIPE_VELOCITY) step(1);
      else if (event.translationX > SWIPE_DISTANCE || event.velocityX > SWIPE_VELOCITY) step(-1);
    });

  const handleRefresh = async () => {
    setLocalRefreshing(true);
    try {
      await refreshData();
    } finally {
      setLocalRefreshing(false);
    }
  };

  if (isLoading) {
    return <SkeletonLoadingScreen title="Allocations" />;
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={screenHeaderStyles.header}>
          <Text style={screenHeaderStyles.headerText}>Allocations</Text>
        </View>
        <GestureDetector gesture={swipe}>
          <ScrollView
            style={styles.scrollContent}
            contentContainerStyle={styles.scrollInner}
            refreshControl={
              <RefreshControl
                refreshing={localRefreshing}
                onRefresh={handleRefresh}
                colors={[theme.colors.foreground]}
                tintColor={theme.colors.foreground}
                progressBackgroundColor={theme.colors.card}
              />
            }
          >
            <AllocationGroupingSelector selectedGrouping={selectedGrouping} onGroupingChange={selectGrouping} />

            <Text style={styles.totalLabel}>Total worth</Text>
            <Text style={styles.totalValue}>{formatCurrency(totalValue)}</Text>
            <Text style={styles.toMove}>
              <Text style={styles.toMoveAmount}>${Math.round(toMove).toLocaleString('en-US')}</Text> to move to be on
              target
            </Text>

            <Animated.View
              key={selectedGrouping}
              entering={(direction === 1 ? FadeInRight : FadeInLeft)
                .duration(220)
                .withInitialValues({ opacity: SWITCH_START_OPACITY, transform: [{ translateX: 24 * direction }] })}
            >
              {selectedGrouping === 'assets' ? (
                <>
                  <AssetChartLegend />
                  <AssetAllocationList assets={openPositions} />
                </>
              ) : (
                <>
                  <AllocationBars data={currentData} getColor={getColor} />
                  <AllocationLegend data={currentData} getColor={getColor} />
                </>
              )}
            </Animated.View>
          </ScrollView>
        </GestureDetector>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = createStyles({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    flex: 1,
  },
  scrollInner: {
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: theme.spacing.xl,
  },
  // Matches Portfolio's total
  totalLabel: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    letterSpacing: 0.2,
    marginTop: theme.spacing.lg,
  },
  totalValue: {
    color: theme.colors.foreground,
    fontSize: 40,
    lineHeight: 46,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    letterSpacing: -1.2,
    marginTop: 2,
  },
  toMove: {
    color: theme.colors.muted,
    fontSize: 15,
    fontFamily: theme.typography.fontFamily,
    marginTop: theme.spacing.xs,
  },
  toMoveAmount: {
    color: theme.colors.foreground,
    fontWeight: theme.typography.weights.semibold,
    fontVariant: ['tabular-nums'],
  },
});
