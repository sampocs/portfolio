import {
  Asset,
  PerformanceData,
  PortfolioSummary,
  MarketAllocation,
  SegmentAllocation,
  AllocationDelta,
  GenericAllocation,
} from "./types";

export const calculatePortfolioSummary = (
  positions: Asset[]
): PortfolioSummary => {
  const totalValue = positions.reduce(
    (sum, asset) => sum + parseFloat(asset.value),
    0
  );
  const totalCost = positions.reduce(
    (sum, asset) => sum + parseFloat(asset.cost),
    0
  );
  const totalBuys = positions.reduce(
    (sum, asset) => sum + parseFloat(asset.buys),
    0
  );
  const totalReturn = positions.reduce(
    (sum, asset) => sum + parseFloat(asset.total_return),
    0
  );
  const totalReturnPercent = totalBuys > 0 ? (totalReturn / totalBuys) * 100 : 0;

  return {
    totalValue,
    totalCost,
    totalReturn,
    totalReturnPercent,
  };
};

export const calculateCurrentAllocations = (positions: Asset[]): Asset[] => {
  const totalValue = positions.reduce(
    (sum, asset) => sum + parseFloat(asset.value),
    0
  );

  const assetsWithAllocations = positions.map((asset) => {
    const allocation = ((parseFloat(asset.value) / totalValue) * 100).toFixed(
      2
    );
    return {
      ...asset,
      current_allocation: allocation,
    };
  });

  return assetsWithAllocations;
};

export const filterAssetsByMarket = (
  assets: Asset[],
  market: "Crypto" | "Stocks"
): Asset[] => {
  if (market === "Crypto") {
    return assets.filter((asset) => asset.market === "Crypto");
  } else {
    return assets.filter(
      (asset) => asset.market === "Stocks" || asset.market === "Alternatives"
    );
  }
};

export const getLatestPerformanceData = (
  performanceData: PerformanceData[]
): PerformanceData | null => {
  if (performanceData.length === 0) return null;
  return performanceData[performanceData.length - 1];
};

export const getPerformanceRange = (
  performanceData: PerformanceData[]
): { min: number; max: number } => {
  if (performanceData.length === 0) return { min: 0, max: 0 };

  const values = performanceData.map((data) => parseFloat(data.value));
  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
};

export const aggregateAssetsByMarket = (
  assets: Asset[]
): MarketAllocation[] => {
  const marketMap = new Map<string, MarketAllocation>();
  const totalPortfolioValue = assets.reduce(
    (sum, asset) => sum + parseFloat(asset.value),
    0
  );

  // Group assets by market
  assets.forEach((asset) => {
    const market = asset.market;
    const currentValue = parseFloat(asset.value);
    const currentAllocation = parseFloat(asset.current_allocation);
    const targetAllocation = parseFloat(asset.target_allocation);

    if (!marketMap.has(market)) {
      marketMap.set(market, {
        market,
        currentValue: 0,
        currentAllocation: 0,
        targetAllocation: 0,
        assets: [],
        dollarDelta: 0,
        percentageDelta: 0,
      });
    }

    const marketData = marketMap.get(market)!;
    marketData.currentValue += currentValue;
    marketData.currentAllocation += currentAllocation;
    marketData.targetAllocation += targetAllocation;
    marketData.assets.push(asset);
  });

  // Calculate deltas for each market
  const markets = Array.from(marketMap.values()).map((market) => {
    const targetValue = (market.targetAllocation / 100) * totalPortfolioValue;
    const dollarDelta = market.currentValue - targetValue;
    const percentageDelta = market.currentAllocation - market.targetAllocation;

    return {
      ...market,
      dollarDelta,
      percentageDelta,
    };
  });

  // Sort by target allocation (largest first)
  return markets.sort((a, b) => b.targetAllocation - a.targetAllocation);
};

export const calculateAllocationDelta = (
  current: number,
  target: number,
  totalValue: number
): AllocationDelta => {
  const targetValue = (target / 100) * totalValue;
  const currentValue = (current / 100) * totalValue;
  const dollarDelta = currentValue - targetValue;
  const percentageDelta = current - target;

  return {
    dollarDelta,
    percentageDelta,
    isOverAllocated: dollarDelta > 0,
  };
};

export const getMarketColor = (market: string): string => {
  const marketColors: { [key: string]: string } = {
    Stocks: "#34D86C", // Green
    Crypto: "#06A9C6", // Purple
    Alternatives: "#8B5CF6", // Light blue
  };

  return marketColors[market] || "#999999"; // Default to muted color
};

export const aggregateAssetsBySegment = (
  assets: Asset[]
): SegmentAllocation[] => {
  const segmentMap = new Map<string, SegmentAllocation>();
  const totalPortfolioValue = assets.reduce(
    (sum, asset) => sum + parseFloat(asset.value),
    0
  );

  // Group assets by segment
  assets.forEach((asset) => {
    const segment = asset.segment;
    const currentValue = parseFloat(asset.value);
    const currentAllocation = parseFloat(asset.current_allocation);
    const targetAllocation = parseFloat(asset.target_allocation);

    if (!segmentMap.has(segment)) {
      segmentMap.set(segment, {
        segment,
        currentValue: 0,
        currentAllocation: 0,
        targetAllocation: 0,
        assets: [],
        dollarDelta: 0,
        percentageDelta: 0,
      });
    }

    const segmentData = segmentMap.get(segment)!;
    segmentData.currentValue += currentValue;
    segmentData.currentAllocation += currentAllocation;
    segmentData.targetAllocation += targetAllocation;
    segmentData.assets.push(asset);
  });

  // Calculate deltas for each segment
  const segments = Array.from(segmentMap.values()).map((segment) => {
    const targetValue = (segment.targetAllocation / 100) * totalPortfolioValue;
    const dollarDelta = segment.currentValue - targetValue;
    const percentageDelta =
      segment.currentAllocation - segment.targetAllocation;

    return {
      ...segment,
      dollarDelta,
      percentageDelta,
    };
  });

  // Sort by target allocation (largest first)
  return segments.sort((a, b) => b.targetAllocation - a.targetAllocation);
};

export const getSegmentColor = (segment: string): string => {
  const segmentColors: { [key: string]: string } = {
    "Stock ETFs": "#34D86C",
    "Crypto Stocks": "#B35B8A",
    "Crypto Tokens": "#06A9C6",
    Gold: "#8B5CF6",
    "Real Estate": "#AFD4FD",
  };

  return segmentColors[segment] || "#999999"; // Default to muted color
};

// Helper functions to convert specific allocation types to generic format
export const marketToGeneric = (
  market: MarketAllocation
): GenericAllocation => ({
  name: market.market,
  currentValue: market.currentValue,
  currentAllocation: market.currentAllocation,
  targetAllocation: market.targetAllocation,
  assets: market.assets,
  dollarDelta: market.dollarDelta,
  percentageDelta: market.percentageDelta,
});

export const segmentToGeneric = (
  segment: SegmentAllocation
): GenericAllocation => ({
  name: segment.segment,
  currentValue: segment.currentValue,
  currentAllocation: segment.currentAllocation,
  targetAllocation: segment.targetAllocation,
  assets: segment.assets,
  dollarDelta: segment.dollarDelta,
  percentageDelta: segment.percentageDelta,
});

export interface PeriodReturn {
  amount: number;
  percent: number;
}

/**
 * Profit through a point in time: what the portfolio is worth plus what was sold, less what was paid in. The
 * difference between two of these is the gain over the period, net of deposits.
 */
export const profitAt = (point: PerformanceData): number =>
  parseFloat(point.value) + parseFloat(point.sells) - parseFloat(point.buys);

/**
 * The return over a chart range: the gain from its first point to the end, and that gain as a percent of the money
 * at work during the range. Deposits made during the range aren't gains, and they also join the base only for the
 * share of the range they were invested (Modified Dietz), so a range that starts small and grows mostly by deposits
 * doesn't show a huge percent. With no range (ALL) the all-time figures are returned as they are.
 */
export const calculatePeriodReturn = ({
  rangePoints,
  endProfit,
  endDate,
  allTimePercent,
}: {
  rangePoints: PerformanceData[] | null; // From the range's first point through the end point
  endProfit: number;
  endDate: Date;
  allTimePercent: number;
}): PeriodReturn => {
  if (!rangePoints || rangePoints.length === 0) {
    return { amount: endProfit, percent: allTimePercent };
  }

  const start = rangePoints[0];
  const amount = endProfit - profitAt(start);
  const startTime = new Date(start.date).getTime();
  const span = endDate.getTime() - startTime;

  let base = parseFloat(start.value);
  for (let i = 1; i < rangePoints.length; i++) {
    const previous = rangePoints[i - 1];
    const point = rangePoints[i];
    const netDeposit =
      parseFloat(point.buys) - parseFloat(previous.buys) - (parseFloat(point.sells) - parseFloat(previous.sells));
    if (netDeposit === 0) continue;

    // The share of the range this money was invested for; flows land on the date of the point that records them.
    const invested = span > 0 ? (endDate.getTime() - new Date(point.date).getTime()) / span : 0;
    base += netDeposit * Math.min(1, Math.max(0, invested));
  }

  return { amount, percent: base > 0 ? (amount / base) * 100 : 0 };
};
