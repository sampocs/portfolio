import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';
import { Asset } from '../data/types';
import { getAssetLogo } from '../utils/assetRegistry';

interface AssetRowProps {
  asset: Asset;
  onPress?: (asset: Asset) => void;
}

export default function AssetRow({ asset, onPress }: AssetRowProps) {
  // Get image source from centralized registry
  const imageSource = getAssetLogo(asset.asset);
  
  // Calculate values - total return is cash out over cash in (value + sells - buys),
  // not unrealized gain over remaining cost basis
  const totalValue = parseFloat(asset.value);
  const totalReturn = parseFloat(asset.total_return);
  const returnsPercent = parseFloat(asset.returns);
  const isPositive = totalReturn >= 0;

  // Format numbers
  const formatCurrency = (value: number): string => {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  };

  const formatReturn = (value: number): string => {
    const sign = value >= 0 ? '+' : '-';
    return `${sign}$${formatCurrency(Math.abs(value))}`;
  };

  const formatPercent = (value: number): string => {
    const sign = value >= 0 ? '+' : '-';
    return `${sign}${Math.abs(value).toFixed(2)}%`;
  };

  const formatQuantity = (value: number): string => {
    // Format with 4 decimal places, then remove trailing zeros
    return value.toFixed(4).replace(/\.?0+$/, '');
  };

  const formatPrice = (value: number): string => {
    if (value >= 1000) {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    }
    return value.toFixed(2);
  };

  // Dynamic container style based on position
  const containerStyle = styles.container;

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
    <Component style={containerStyle} {...touchableProps}>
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
          <Text style={styles.details}>
            {formatQuantity(parseFloat(asset.quantity))} · ${formatPrice(parseFloat(asset.current_price))}
          </Text>
        </View>
      </View>
      
      <View style={styles.rightSection}>
        <Text style={styles.totalValue}>
          ${formatCurrency(totalValue)}
        </Text>
        <Text style={[styles.returnValue, { color: isPositive ? theme.colors.success : theme.colors.destructive }]}>
          {formatReturn(totalReturn)} · {formatPercent(returnsPercent)}
        </Text>
      </View>
    </Component>
  );
}

const styles = createStyles({
  // Full-width rows divided by hairlines, with no card behind them
  container: {
    paddingVertical: theme.spacing.md,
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
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  rightSection: {
    alignItems: 'flex-end',
  },
  totalValue: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  returnValue: {
    fontSize: 13,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
});
