import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles } from '../styles/utils';
import { GenericAllocation } from '../data/types';
import { formatAllocationPercent, rebalanceAction } from '../data/rebalance';

interface AllocationLegendProps {
  data: GenericAllocation[];
  getColor: (name: string) => string;
}

/**
 * AllocationLegend - One row per market or segment, in the holding-row style: colour dot, name over its current share
 * of the target share, then its value over what to do to get back on target and how far off it is.
 */
export default function AllocationLegend({ data, getColor }: AllocationLegendProps) {
  return (
    <View style={styles.container}>
      {data.map(item => (
        <LegendRow key={item.name} item={item} color={getColor(item.name)} />
      ))}
    </View>
  );
}

function LegendRow({ item, color }: { item: GenericAllocation; color: string }) {
  const drift = item.currentAllocation - item.targetAllocation;
  const isOver = drift >= 0;
  const driftColor = isOver ? theme.colors.success : theme.colors.destructive;
  const driftBackground = isOver ? theme.colors.successBackground : theme.colors.destructiveBackground;

  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View style={styles.nameSection}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.shares}>
          {formatAllocationPercent(item.currentAllocation)} of {formatAllocationPercent(item.targetAllocation)} target
        </Text>
      </View>
      <View style={styles.rightSection}>
        <Text style={styles.value}>${Math.round(item.currentValue).toLocaleString('en-US')}</Text>
        <View style={styles.actionRow}>
          <Text style={styles.action}>{rebalanceAction(item.dollarDelta)}</Text>
          <View style={[styles.driftPill, { backgroundColor: driftBackground }]}>
            <Text style={[styles.driftText, { color: driftColor }]}>
              {isOver ? '+' : '-'}{Math.abs(drift).toFixed(1)}%
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = createStyles({
  container: {
    marginTop: theme.spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: theme.spacing.md,
  },
  nameSection: {
    flex: 1,
  },
  name: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
  },
  shares: {
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  rightSection: {
    alignItems: 'flex-end',
  },
  value: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  action: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: theme.typography.weights.medium,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginRight: 6,
  },
  driftPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  driftText: {
    fontSize: 12,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
});
