import React, { useMemo } from 'react';
import { View } from 'react-native';
import FinancialChart, { ChartDataPoint } from './FinancialChart';
import { PortfolioDurationSelector } from './DurationSelector';
import { PerformanceData } from '../data/types';
import { theme } from '../styles/theme';
import { createStyles } from '../styles/utils';

interface PortfolioChartProps {
  data: PerformanceData[];
  onDataPointSelected?: (dataPoint: PerformanceData | null) => void;
  isLoading?: boolean;
  isCached?: boolean;
  selectedGranularity?: string;
  onGranularityChange?: (granularity: string) => void;
  isPositive?: boolean; // The range's return; colors the line and the selected range
}

export default function PortfolioChart({ 
  data, 
  onDataPointSelected, 
  isLoading = false,
  isCached = false,
  selectedGranularity = 'ALL',
  onGranularityChange,
  isPositive: isPositiveOverride,
}: PortfolioChartProps) {
  
  // Transform portfolio performance data for chart
  const chartData: ChartDataPoint[] = useMemo(() => {
    if (!data || data.length === 0) return [];
    return data.map((item, index) => ({
      x: index,
      y: parseFloat(item.value),
      date: item.date,
      value: parseFloat(item.value),
      originalData: item
    }));
  }, [data]);

  // Determine if overall portfolio return is positive
  const isPositive = useMemo(() => {
    if (isPositiveOverride !== undefined) return isPositiveOverride;
    if (chartData.length === 0) return true;
    const first = chartData[0];
    const last = chartData[chartData.length - 1];
    return last.y >= first.y;
  }, [chartData, isPositiveOverride]);

  const handleDataPointSelected = (dataPoint: any) => {
    if (onDataPointSelected) {
      onDataPointSelected(dataPoint);
    }
  };

  return (
    <>
      <FinancialChart
        data={chartData}
        onDataPointSelected={handleDataPointSelected}
        isLoading={isLoading}
        isCached={isCached}
        isPositive={isPositive}
        showGradient={true}
        height={196}
      />
      
      <View style={styles.durationSelectorContainer}>
        <PortfolioDurationSelector
          selectedDuration={selectedGranularity as any}
          onDurationChange={onGranularityChange as any}
          isPositive={isPositive}
        />
      </View>
    </>
  );
}

const styles = createStyles({
  durationSelectorContainer: {
    marginTop: theme.spacing.xs,
    zIndex: 999,
    elevation: 999,
  },
});