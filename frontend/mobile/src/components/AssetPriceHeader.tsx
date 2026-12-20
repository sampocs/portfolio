import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, formatCurrency } from '../styles/utils';
import { AssetPriceChange } from '../data/assetTypes';
import ReturnArrow from './ReturnArrow';
import RollingText from './RollingText';

interface AssetPriceHeaderProps {
  priceChange: AssetPriceChange;
  assetName?: string;
  periodLabel: string; // e.g. "past year", "today"
  selectedDate?: string; // Already formatted; replaces the period while the chart is scrubbed
  animateChanges?: boolean;
}

/**
 * AssetPriceHeader - The asset's name, the big figure (a holding's value or the asset's price) and its change over
 * the selected range, laid out like Portfolio's total worth so the two pages read alike.
 */
export default function AssetPriceHeader({
  priceChange,
  assetName,
  periodLabel,
  selectedDate,
  animateChanges = false,
}: AssetPriceHeaderProps) {
  const { currentPrice, changeAmount, changePercent, isPositive } = priceChange;
  const changeColor = isPositive ? theme.colors.success : theme.colors.destructive;
  const changeBackground = isPositive ? theme.colors.successBackground : theme.colors.destructiveBackground;
  const amount = formatCurrency(Math.abs(changeAmount));
  const percent = `${changePercent >= 0 ? '+' : '-'}${Math.abs(changePercent).toFixed(2)}%`;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{assetName || 'Asset'}</Text>
      <Text style={styles.value}>{formatCurrency(currentPrice)}</Text>

      <View style={styles.changeRow}>
        <ReturnArrow isUp={isPositive} color={changeColor} size={11} style={styles.changeArrow} />
        <RollingText text={amount} style={[styles.changeAmount, { color: changeColor }]} animate={animateChanges} />
        <View style={[styles.percentPill, { backgroundColor: changeBackground }]}>
          <RollingText text={percent} style={[styles.percentText, { color: changeColor }]} animate={animateChanges} />
        </View>
        <Text style={styles.period}>{selectedDate ? `on ${selectedDate}` : periodLabel}</Text>
      </View>
    </View>
  );
}

const styles = createStyles({
  container: {
    marginBottom: theme.spacing.lg,
  },
  label: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    letterSpacing: 0.2,
  },
  value: {
    color: theme.colors.foreground,
    fontSize: 40,
    lineHeight: 46,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.2,
    marginTop: 2,
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: theme.spacing.xs,
  },
  changeArrow: {
    marginRight: 6,
  },
  changeAmount: {
    fontSize: 15,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginRight: 7,
  },
  percentPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  percentText: {
    fontSize: 14,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  period: {
    marginLeft: 7,
    color: theme.colors.muted,
    fontSize: 15,
    fontWeight: theme.typography.weights.normal,
    fontFamily: theme.typography.fontFamily,
  },
});
