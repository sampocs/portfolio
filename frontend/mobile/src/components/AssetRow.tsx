import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';
import { Asset } from '../data/types';
import { getAssetLogo } from '../utils/assetRegistry';
import ReturnArrow from './ReturnArrow';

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

  // The arrow gives the dollar return its direction; the percent pill keeps its sign
  const returnColor = isPositive ? theme.colors.success : theme.colors.destructive;
  const returnBackground = isPositive ? theme.colors.successBackground : theme.colors.destructiveBackground;

  // The list rounds share counts: whole shares from 100 up (fractions are noise there), 2 decimals
  // from 1 to 99, 4 below 1, and at least 2 significant digits for tiny amounts. Trailing zeros are
  // dropped (245.8, 1,460, 0.85). The asset screen shows the full amount.
  const quantityFractionDigits = (value: number): number => {
    if (value >= 100) return 0;
    if (value >= 1) return 2;
    if (value <= 0) return 0;
    return Math.min(8, Math.max(4, 1 - Math.floor(Math.log10(value))));
  };

  const formatQuantity = (value: number): string =>
    new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: quantityFractionDigits(value),
    }).format(value);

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
            {formatQuantity(parseFloat(asset.quantity))} @ ${formatPrice(parseFloat(asset.current_price))}
          </Text>
        </View>
      </View>
      
      <View style={styles.rightSection}>
        <Text style={styles.totalValue}>
          ${formatCurrency(totalValue)}
        </Text>
        <View style={styles.returnsRow}>
          <ReturnArrow isUp={isPositive} color={returnColor} size={9} style={styles.returnArrow} />
          <Text
            style={[styles.returnValue, { color: returnColor }]}
            accessibilityLabel={`${isPositive ? 'up' : 'down'} $${formatCurrency(Math.abs(totalReturn))}`}
          >
            ${formatCurrency(Math.abs(totalReturn))}
          </Text>
          <View style={[styles.percentPill, { backgroundColor: returnBackground }]}>
            <Text style={[styles.percentText, { color: returnColor }]}>
              {returnsPercent >= 0 ? '+' : '-'}{Math.abs(returnsPercent).toFixed(2)}%
            </Text>
          </View>
        </View>
      </View>
    </Component>
  );
}

const styles = createStyles({
  // Full-width rows divided by hairlines, with no card behind them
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
  returnsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  returnValue: {
    fontSize: 13,
    fontWeight: theme.typography.weights.medium,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginRight: 6,
  },
  returnArrow: {
    marginRight: 4,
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
