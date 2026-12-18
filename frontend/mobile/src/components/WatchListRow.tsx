import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import { Svg, Polyline } from 'react-native-svg';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';
import { WatchlistAsset } from '../data/types';
import { PortfolioDuration } from '../data/assetTypes';
import { getAssetLogo } from '../utils/assetRegistry';
import ReturnArrow from './ReturnArrow';

const SPARKLINE_WIDTH = 64;
const SPARKLINE_HEIGHT = 24;

interface SparklineProps {
  points: number[];
  color: string;
}

// Price line over the selected duration. The points are already downsampled by the
// backend, so this only scales them into the box.
function Sparkline({ points, color }: SparklineProps) {
  if (points.length < 2) {
    return <View style={styles.sparkline} />;
  }

  const low = Math.min(...points);
  const high = Math.max(...points);
  const range = high - low || 1;
  const coordinates = points
    .map((price, index) => {
      const x = (index * SPARKLINE_WIDTH) / (points.length - 1);
      const y = SPARKLINE_HEIGHT - 1 - ((price - low) / range) * (SPARKLINE_HEIGHT - 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <Svg width={SPARKLINE_WIDTH} height={SPARKLINE_HEIGHT} style={styles.sparkline}>
      <Polyline points={coordinates} fill="none" stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

interface WatchListRowProps {
  asset: WatchlistAsset;
  duration: PortfolioDuration;
  onPress?: (asset: WatchlistAsset) => void;
}

/**
 * WatchListRow - One watched asset, laid out like a holding row: logo, ticker and name on the left, a sparkline,
 * then the price over the change for the selected duration (arrow, dollar change per share, signed percent pill).
 */
export default function WatchListRow({ asset, duration, onPress }: WatchListRowProps) {
  const imageSource = getAssetLogo(asset.asset);

  const currentPrice = parseFloat(asset.current_price);
  const changePercent = parseFloat(asset.changes[duration]);
  const isPositive = changePercent >= 0;
  const changeColor = isPositive ? theme.colors.success : theme.colors.destructive;
  const changeBackground = isPositive ? theme.colors.successBackground : theme.colors.destructiveBackground;
  const sparklinePoints = (asset.sparklines[duration] ?? []).map(parseFloat);

  // The API gives only the percent, so the dollar change per share comes from the price it implies at the start
  const startPrice = currentPrice / (1 + changePercent / 100);
  const changeAmount = Number.isFinite(startPrice) ? currentPrice - startPrice : 0;

  // Format numbers - matches AssetRow's formatPrice
  const formatPrice = (value: number): string => {
    if (value >= 1000) {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    }
    return value.toFixed(2);
  };

  const formatPercent = (value: number): string => {
    const sign = value >= 0 ? '+' : '-';
    return `${sign}${Math.abs(value).toFixed(2)}%`;
  };

  const handlePress = () => {
    if (onPress) {
      onPress(asset);
    }
  };

  const Component = onPress ? TouchableOpacity : View;
  const touchableProps = onPress ? {
    onPress: handlePress,
    activeOpacity: 0.7,
  } : {};

  return (
    <Component style={styles.container} {...touchableProps}>
      <View style={styles.leftSection}>
        {imageSource ? (
          <Image
            source={imageSource}
            style={styles.logoImage}
            resizeMode="contain"
          />
        ) : (
          <View style={styles.logoContainer}>
            <Text style={styles.logoText}>{asset.asset}</Text>
          </View>
        )}
        <View style={styles.assetInfo}>
          <Text style={styles.ticker}>{asset.asset}</Text>
          <Text style={styles.details} numberOfLines={1}>{asset.description}</Text>
        </View>
        <Sparkline points={sparklinePoints} color={changeColor} />
      </View>

      <View style={styles.rightSection}>
        <Text style={styles.currentPrice}>${formatPrice(currentPrice)}</Text>
        <View style={styles.changeRow}>
          <ReturnArrow isUp={isPositive} color={changeColor} size={9} style={styles.changeArrow} />
          <Text
            style={[styles.changeValue, { color: changeColor }]}
            accessibilityLabel={`${isPositive ? 'up' : 'down'} $${formatPrice(Math.abs(changeAmount))}`}
          >
            ${formatPrice(Math.abs(changeAmount))}
          </Text>
          <View style={[styles.percentPill, { backgroundColor: changeBackground }]}>
            <Text style={[styles.percentText, { color: changeColor }]}>{formatPercent(changePercent)}</Text>
          </View>
        </View>
      </View>
    </Component>
  );
}

// Matches AssetRow: full-width rows divided by hairlines, with no card behind them
const styles = createStyles({
  container: {
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  logoContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing.md,
  },
  logoImage: {
    width: 36,
    height: 36,
    marginRight: theme.spacing.md,
  },
  logoText: {
    color: theme.colors.foreground,
    ...getTextStyle('sm', 'bold'),
    fontSize: 11,
  },
  assetInfo: {
    flex: 1,
  },
  ticker: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
  },
  details: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: theme.typography.weights.normal,
    fontFamily: theme.typography.fontFamily,
    marginTop: 1,
  },
  sparkline: {
    width: SPARKLINE_WIDTH,
    height: SPARKLINE_HEIGHT,
    marginHorizontal: theme.spacing.sm,
  },
  // Wide enough for the widest change line, so the sparklines line up in a column
  rightSection: {
    alignItems: 'flex-end',
    minWidth: 150,
  },
  currentPrice: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  changeArrow: {
    marginRight: 4,
  },
  changeValue: {
    fontSize: 13,
    fontWeight: theme.typography.weights.medium,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginRight: 6,
  },
  percentPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  percentText: {
    fontSize: 12,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
});
