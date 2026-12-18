import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import ReturnArrow from './ReturnArrow';
import { createStyles, formatCurrency } from '../styles/utils';

interface PortfolioSummaryProps {
  totalValue: number;
  totalReturn: number;
  totalReturnPercent: number;
  selectedDate?: string;
  periodLabel: string; // e.g. "past week", "all time"
}

/**
 * PortfolioSummary - Displays portfolio's total worth and performance metrics
 *
 * Shows the total portfolio value and its return over the selected chart range; while the chart
 * is scrubbed, the values run from the start of the range to the selected date.
 */
export default function PortfolioSummary({ totalValue, totalReturn, totalReturnPercent, selectedDate, periodLabel }: PortfolioSummaryProps) {
  const isPositiveReturn = totalReturn >= 0;
  const returnColor = isPositiveReturn ? theme.colors.success : theme.colors.destructive;
  const returnAmount = formatCurrency(Math.abs(totalReturn));
  const returnBackground = isPositiveReturn ? theme.colors.successBackground : theme.colors.destructiveBackground;
  const returnPercent = `${totalReturnPercent >= 0 ? '+' : '-'}${Math.abs(totalReturnPercent).toFixed(2)}%`;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Total worth</Text>
      <Text style={styles.totalValue}>{formatCurrency(totalValue)}</Text>

      <View style={styles.returnRow}>
        <ReturnArrow isUp={isPositiveReturn} color={returnColor} size={11} style={styles.returnArrow} />
        <Text
          style={[styles.returnText, { color: returnColor }]}
          accessibilityLabel={`${isPositiveReturn ? 'up' : 'down'} ${returnAmount}`}
        >
          {returnAmount}
        </Text>
        <View style={[styles.percentPill, { backgroundColor: returnBackground }]}>
          <Text style={[styles.percentText, { color: returnColor }]}>{returnPercent}</Text>
        </View>
        <Text style={styles.returnPeriod}>{selectedDate ? `on ${selectedDate}` : periodLabel}</Text>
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
  totalValue: {
    color: theme.colors.foreground,
    fontSize: 40,
    lineHeight: 46,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    letterSpacing: -1.2,
    marginTop: 2,
  },
  returnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: theme.spacing.xs,
  },
  returnArrow: {
    marginRight: 6,
  },
  returnText: {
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
  returnPeriod: {
    marginLeft: 7,
    color: theme.colors.muted,
    fontSize: 15,
    fontWeight: theme.typography.weights.normal,
    fontFamily: theme.typography.fontFamily,
  },
});
