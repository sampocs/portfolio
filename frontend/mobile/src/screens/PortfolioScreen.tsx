import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, RefreshControl, TouchableOpacity, ActionSheetIOS, Animated, Easing } from 'react-native';
import { RefreshCcw, UserRound } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../styles/theme';
import { screenHeaderStyles } from '../styles/screenHeader';
import { createStyles, getTextStyle, parseLocalDate } from '../styles/utils';
import AssetCategorySelector from '../components/AssetCategorySelector';
import PortfolioSummary from '../components/PortfolioSummary';
import PortfolioChart from '../components/PortfolioChart';
import AssetList from '../components/AssetList';
import SkeletonLoadingScreen from '../components/SkeletonLoadingScreen';
import { useData } from '../contexts/DataContext';
import { performanceCacheManager } from '../services/performanceCache';
import { calculatePortfolioSummary, calculatePeriodReturn, profitAt } from '../data/utils';
import { markChartReady } from '../utils/launchGate';
import { Asset, PerformanceData } from '../data/types';
import { mockPerformanceData } from '../data/mockData';
import { apiService } from '../services/api';

// How the return line names each chart range
const PERIOD_LABELS: Record<string, string> = {
  '1W': 'past week',
  '1M': 'past month',
  'YTD': 'this year',
  '1Y': 'past year',
  '5Y': 'past 5 years',
  'ALL': 'all time',
};

/**
 * Format date from YYYY-MM-DD to readable format
 */
const formatDate = (dateString: string): string => {
  const date = parseLocalDate(dateString);
  return date.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    year: 'numeric' 
  });
};

interface PortfolioScreenProps {
  navigation: {
    navigate: (screen: string, params?: any) => void;
  };
}

/**
 * PortfolioScreen - Main portfolio view showing assets, performance, and controls
 * 
 * Displays user's portfolio summary, performance chart, and asset list.
 * Includes hidden long-press functionality to switch between live and demo data modes.
 */
export default function PortfolioScreen({ navigation }: PortfolioScreenProps) {
  const [selectedCategories, setSelectedCategories] = useState({
    stocks: true,
    crypto: true,
    alternatives: true,
  });

  // State for chart interaction
  const [selectedDataPoint, setSelectedDataPoint] = useState<PerformanceData | null>(null);
  
  // State for sync functionality
  const [isSyncing, setIsSyncing] = useState(false);

  // Use shared positions data from context
  const { positions, isLoading: positionsLoading, isRefreshing: positionsRefreshing, refreshData, dataMode, isAuthenticated, signOut } = useData();

  // Local state for performance data and chart-specific loading
  const [performanceData, setPerformanceData] = useState<PerformanceData[]>([]);
  const [selectedGranularity, setSelectedGranularity] = useState('1Y');
  const [isChartLoading, setIsChartLoading] = useState(false);
  // Until the first range arrives the chart is loading, not empty, so it never says "No data available" at launch
  const [hasLoadedPerformance, setHasLoadedPerformance] = useState(false);
  const [isDataCached, setIsDataCached] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  const handleCategoryToggle = async (category: 'stocks' | 'crypto' | 'alternatives') => {
    const newCategories = {
      ...selectedCategories,
      [category]: !selectedCategories[category],
    };
    
    setSelectedCategories(newCategories);
    
    // Clear selected data point when categories change
    setSelectedDataPoint(null);
    
    // Refetch performance data with new category filter
    // We need to manually calculate the filtered assets for the new selection
    const filtered = positions.filter(asset => {
      const isStocksMarket = asset.market === 'Stocks';
      const isCryptoMarket = asset.market === 'Crypto';
      const isAlternativesMarket = asset.market === 'Alternatives';
      
      const showStocks = newCategories.stocks && isStocksMarket;
      const showCrypto = newCategories.crypto && isCryptoMarket;
      const showAlternatives = newCategories.alternatives && isAlternativesMarket;
      
      return showStocks || showCrypto || showAlternatives;
    });
    
    const assetSymbols = newCategories.stocks && newCategories.crypto && newCategories.alternatives 
      ? undefined 
      : filtered.map(asset => asset.asset);
    
    // Check if data is cached
    const isCached = performanceCacheManager.isCacheAvailable(selectedGranularity, assetSymbols);
    setIsDataCached(isCached);
    
    // Only show loading state if data is not cached
    if (!isCached) {
      setIsChartLoading(true);
    }
    
    try {
      const startTime = Date.now();
      await fetchPerformanceData(selectedGranularity, true);
      const fetchTime = Date.now() - startTime;
      
      // Add minimal delay for smooth transition if cached
      if (isCached && fetchTime < 50) {
        await new Promise(resolve => setTimeout(resolve, 30));
      }
    } catch (error) {
      console.error('Error fetching filtered performance data:', error);
    } finally {
      setIsChartLoading(false);
    }
  };

  const handleDataPointSelected = (dataPoint: PerformanceData | null) => {
    setSelectedDataPoint(dataPoint);
  };

  // Signing out and leaving guest mode both go back to the welcome screen
  const handleAccountPress = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: isAuthenticated ? 'Signed in with Apple' : 'Browsing as a guest',
        options: ['Cancel', isAuthenticated ? 'Sign Out' : 'Sign In'],
        destructiveButtonIndex: isAuthenticated ? 1 : undefined,
        cancelButtonIndex: 0,
      },
      (buttonIndex) => {
        if (buttonIndex === 1) {
          signOut();
        }
      }
    );
  };

  const handleAssetPress = (asset: Asset) => {
    navigation.navigate('AssetDetail', {
      symbol: asset.asset,
      assetName: asset.description,
      mode: 'portfolio'
    });
  };

  const handleSyncPress = async () => {
    // Only sync in live mode
    if (dataMode !== 'live' || !isAuthenticated) {
      return;
    }

    setIsSyncing(true);
    try {
      const result = await apiService.syncTrades();
      
      if (result.status === 'success') {
        // Refresh positions data after successful sync
        await refreshData();
      } else {
        // Show alert for failure cases
        console.error('Sync failed:', result.error);
        // TODO: Replace with proper alert/toast
        alert(`Sync failed: ${result.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error during sync:', error);
      alert('Failed to sync trades. Please try again.');
    } finally {
      setIsSyncing(false);
    }
  };

  // Get filtered asset symbols based on selected categories
  const getFilteredAssetSymbols = (positions: Asset[]): string[] | undefined => {
    // If all categories are selected, don't filter (get all assets)
    if (selectedCategories.stocks && selectedCategories.crypto && selectedCategories.alternatives) {
      return undefined;
    }
    
    const filtered = positions.filter(asset => {
      const isStocksMarket = asset.market === 'Stocks';
      const isCryptoMarket = asset.market === 'Crypto';
      const isAlternativesMarket = asset.market === 'Alternatives';
      
      const showStocks = selectedCategories.stocks && isStocksMarket;
      const showCrypto = selectedCategories.crypto && isCryptoMarket;
      const showAlternatives = selectedCategories.alternatives && isAlternativesMarket;
      
      return showStocks || showCrypto || showAlternatives;
    });
    
    return filtered.map(asset => asset.asset);
  };

  // Performance data fetching function (positions now come from context)
  const fetchPerformanceData = async (granularity: string = selectedGranularity, isUserInitiated: boolean = true) => {
    try {
      if (dataMode === 'demo') {
        // Use mock data instantly when in demo mode
        setPerformanceData(mockPerformanceData);
        return;
      }
      
      // Get filtered asset symbols for performance query (live mode)
      const assetSymbols = getFilteredAssetSymbols(positions);
      
      // Use cache manager with priority based on whether it's user-initiated
      const priority = isUserInitiated ? 'high' : 'low';
      const performanceDataResponse = await performanceCacheManager.getPerformanceData(granularity, assetSymbols, priority);
      setPerformanceData(performanceDataResponse);
    } catch (error) {
      console.error('Error fetching performance data:', error);
      // Handle error - could show toast or error state
    } finally {
      setHasLoadedPerformance(true);
      markChartReady();
    }
  };

  const handleRefresh = async () => {
    try {
      // Only refresh in live mode and when authenticated
      if (dataMode === 'live' && isAuthenticated) {
        await Promise.all([
          refreshData(), // This refreshes positions
          fetchPerformanceData(selectedGranularity, true) // This refreshes performance data
        ]);
      } else {
        // In demo mode, just refresh the performance data (which uses mock data)
        await fetchPerformanceData(selectedGranularity, true);
      }
    } catch (error) {
      console.error('Error refreshing data:', error);
    }
  };

  const handleGranularityChange = async (granularity: string) => {
    setSelectedGranularity(granularity);
    
    // Check if data is immediately available from cache
    const assetSymbols = getFilteredAssetSymbols(positions);
    const isCached = performanceCacheManager.isCacheAvailable(granularity, assetSymbols);
    setIsDataCached(isCached);
    
    // Only show loading state if data is not cached
    if (!isCached) {
      setIsChartLoading(true);
    }
    
    try {
      const startTime = Date.now();
      await fetchPerformanceData(granularity);
      const fetchTime = Date.now() - startTime;
      
      // If fetch was very fast (cached), add minimal delay for smooth visual transition
      if (isCached && fetchTime < 50) {
        await new Promise(resolve => setTimeout(resolve, 30));
      }
    } finally {
      setIsChartLoading(false);
    }
  };

  // Initial performance data load when positions are available
  useEffect(() => {
    const loadPerformanceData = async () => {
      if (positions.length > 0 && isInitialLoad) {
        try {
          // Start background preloading after positions are loaded (only in live mode AND authenticated)
          if (dataMode === 'live' && isAuthenticated) {
            performanceCacheManager.preloadPerformanceData(positions);
          }
          
          // Fetch initial performance data
          await fetchPerformanceData();
        } catch (error) {
          console.error('Error loading initial performance data:', error);
        } finally {
          setIsInitialLoad(false);
        }
      }
    };

    loadPerformanceData();
  }, [positions, isInitialLoad, dataMode, isAuthenticated]);

  // React to data mode changes - instantly switch performance data
  useEffect(() => {
    if (positions.length > 0) {
      fetchPerformanceData(selectedGranularity, true);
    }
  }, [dataMode]);


  // Filter assets based on selected categories (same logic as AssetList)
  const filteredPositions = positions.filter(asset => {
    const isStocksMarket = asset.market === 'Stocks';
    const isCryptoMarket = asset.market === 'Crypto';
    const isAlternativesMarket = asset.market === 'Alternatives';
    
    const showStocks = selectedCategories.stocks && isStocksMarket;
    const showCrypto = selectedCategories.crypto && isCryptoMarket;
    const showAlternatives = selectedCategories.alternatives && isAlternativesMarket;
    
    return showStocks || showCrypto || showAlternatives;
  });

  // Calculate portfolio summary from filtered API data
  const portfolioSummary = calculatePortfolioSummary(filteredPositions);

  // The return line covers the selected range: from its first point to now, or to the point
  // being scrubbed. Profit is cash out over cash in (value + sells - buys), so deposits made
  // during the range don't count as gains, and the percent weighs them by how long they were
  // invested. ALL keeps the all-time figures.
  const hasRange = selectedGranularity !== 'ALL' && performanceData.length > 0;
  const currentReturn = calculatePeriodReturn({
    rangePoints: hasRange ? performanceData : null,
    endProfit: portfolioSummary.totalReturn,
    endDate: new Date(),
    allTimePercent: portfolioSummary.totalReturnPercent,
  });
  const selectedIndex = selectedDataPoint
    ? performanceData.findIndex(point => point.date === selectedDataPoint.date)
    : -1;
  const selectedReturn = selectedDataPoint
    ? calculatePeriodReturn({
        rangePoints: hasRange && selectedIndex >= 0 ? performanceData.slice(0, selectedIndex + 1) : null,
        endProfit: profitAt(selectedDataPoint),
        endDate: new Date(selectedDataPoint.date),
        allTimePercent: parseFloat(selectedDataPoint.returns),
      })
    : null;

  const summaryData = selectedDataPoint && selectedReturn ? {
    totalValue: parseFloat(selectedDataPoint.value),
    totalReturn: selectedReturn.amount,
    totalReturnPercent: selectedReturn.percent,
    selectedDate: formatDate(selectedDataPoint.date),
  } : {
    totalValue: portfolioSummary.totalValue,
    totalReturn: currentReturn.amount,
    totalReturnPercent: currentReturn.percent,
    selectedDate: undefined,
  };

  if (positionsLoading) {
    return <SkeletonLoadingScreen title="Portfolio" />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={screenHeaderStyles.header}>
        <Text style={screenHeaderStyles.headerText}>Portfolio</Text>
        <View style={styles.headerButtons}>
          <SyncButton isSyncing={isSyncing} onPress={handleSyncPress} />
          <TouchableOpacity
            style={styles.headerButton}
            onPress={handleAccountPress}
            accessibilityLabel="Account"
            hitSlop={4}
          >
            <UserRound size={20} color={theme.colors.foreground} />
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView 
        style={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={positionsRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.foreground]}
            tintColor={theme.colors.foreground}
            progressBackgroundColor={theme.colors.card}
          />
        }
      >
        <AssetCategorySelector
          selectedCategories={selectedCategories}
          onCategoryToggle={handleCategoryToggle}
        />
        <PortfolioSummary
          totalValue={summaryData.totalValue}
          totalReturn={summaryData.totalReturn}
          totalReturnPercent={summaryData.totalReturnPercent}
          selectedDate={summaryData.selectedDate}
          periodLabel={PERIOD_LABELS[selectedGranularity] ?? 'all time'}
        />
        <PortfolioChart
          data={performanceData}
          onDataPointSelected={handleDataPointSelected}
          isLoading={isChartLoading || !hasLoadedPerformance}
          isCached={isDataCached}
          selectedGranularity={selectedGranularity}
          onGranularityChange={handleGranularityChange}
          isPositive={currentReturn.amount >= 0}
        />
        <AssetList
          assets={positions}
          selectedCategories={selectedCategories}
          onAssetPress={handleAssetPress}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Round header button that syncs trades; its icon spins while a sync runs.
 */
function SyncButton({ isSyncing, onPress }: { isSyncing: boolean; onPress: () => void }) {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isSyncing) {
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [isSyncing, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <TouchableOpacity
      style={[styles.headerButton, isSyncing && styles.headerButtonBusy]}
      onPress={onPress}
      disabled={isSyncing}
      accessibilityLabel="Sync trades"
      hitSlop={4}
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <RefreshCcw size={20} color={theme.colors.foreground} />
      </Animated.View>
    </TouchableOpacity>
  );
}

const styles = createStyles({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonBusy: {
    opacity: 0.6,
  },
  scrollContent: {
    flex: 1,
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: 20,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: theme.colors.muted,
    ...getTextStyle('md'),
    marginTop: theme.spacing.md,
  },
});