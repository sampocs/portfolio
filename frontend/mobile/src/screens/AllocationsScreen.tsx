import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import { aggregateAssetsByMarket, aggregateAssetsBySegment, marketToGeneric, segmentToGeneric, getMarketColor, getSegmentColor } from '../data/utils';
import { dollarsToRebalance } from '../data/rebalance';
import { isClosedPosition } from '../constants';

export default function AllocationsScreen() {
  const [selectedGrouping, setSelectedGrouping] = useState<AllocationGroupingType>('markets');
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
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={screenHeaderStyles.header}>
        <Text style={screenHeaderStyles.headerText}>Allocations</Text>
      </View>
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
        <AllocationGroupingSelector selectedGrouping={selectedGrouping} onGroupingChange={setSelectedGrouping} />

        <Text style={styles.totalLabel}>Total worth</Text>
        <Text style={styles.totalValue}>{formatCurrency(totalValue)}</Text>
        <Text style={styles.toMove}>
          <Text style={styles.toMoveAmount}>${Math.round(toMove).toLocaleString('en-US')}</Text>
          {'  '}to move to be on target
        </Text>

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
      </ScrollView>
    </SafeAreaView>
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
