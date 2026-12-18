import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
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
  const returnPercent = `${Math.abs(totalReturnPercent).toFixed(2)}%`;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Total worth</Text>
      <Text style={styles.totalValue}>{formatCurrency(totalValue)}</Text>
      {/* TEMP font comparison, not for merge */}
      {([
        ['SF, proportional digits', {}],
        ['SF Rounded, tabular', { fontFamily: 'ui-rounded' }],
        ['SF Rounded, proportional', { fontFamily: 'ui-rounded', fontVariant: [] }],
        ['SF, proportional, bold', { fontVariant: [], fontWeight: '700' }],
        ['SF Mono (fixed width, footed 1)', { fontFamily: 'ui-monospace', letterSpacing: -2 }],
      ] as const).map(([label, extra]) => (
        <View key={label} style={{ marginTop: 6 }}>
          <Text style={styles.label}>{label}</Text>
          <Text style={[styles.totalValue, label.startsWith('SF, proportional') ? { fontVariant: [] } : null, extra as any]}>$473,611.15</Text>
          <Text style={[styles.totalValue, label.startsWith('SF, proportional') ? { fontVariant: [] } : null, extra as any]}>{formatCurrency(totalValue)}</Text>
        </View>
      ))}

      <View style={styles.returnRow}>
        <Text style={[styles.returnArrow, { color: returnColor }]}>{isPositiveReturn ? '▲' : '▼'}</Text>
        <Text style={[styles.returnText, { color: returnColor }]}>
          {returnAmount} ({returnPercent})
        </Text>
        <Text style={styles.returnPeriod}>{selectedDate ? ` on ${selectedDate}` : ` ${periodLabel}`}</Text>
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
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  returnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: theme.spacing.xs,
  },
  returnArrow: {
    fontSize: 10,
    marginRight: theme.spacing.xs,
  },
  returnText: {
    fontSize: 15,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  returnPeriod: {
    color: theme.colors.muted,
    fontSize: 15,
    fontWeight: theme.typography.weights.normal,
    fontFamily: theme.typography.fontFamily,
  },
});
