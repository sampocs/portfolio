import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles } from '../styles/utils';
import { GenericAllocation } from '../data/types';

interface AllocationBarsProps {
  data: GenericAllocation[];
  getColor: (name: string) => string;
}

// The target bar uses the same colours, faded, like the old donut's inner ring
const TARGET_OPACITY = 0.5;

/**
 * AllocationBars - The split across markets or segments as two stacked bars, current over target. Lengths that start
 * from the same edge compare more easily than arcs on two rings, so a slice that's short or over shows where its
 * segment ends.
 */
export default function AllocationBars({ data, getColor }: AllocationBarsProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Current</Text>
      <StackedBar data={data} getColor={getColor} share={item => item.currentAllocation} />
      <Text style={[styles.label, styles.targetLabel]}>Target</Text>
      <StackedBar
        data={data}
        getColor={getColor}
        share={item => item.targetAllocation}
        opacity={TARGET_OPACITY}
      />
    </View>
  );
}

function StackedBar({
  data,
  getColor,
  share,
  opacity = 1,
}: AllocationBarsProps & { share: (item: GenericAllocation) => number; opacity?: number }) {
  const visible = data.filter(item => share(item) > 0);

  return (
    <View style={styles.bar}>
      {visible.map(item => (
        <View
          key={item.name}
          style={{ flex: share(item), backgroundColor: getColor(item.name), opacity }}
        />
      ))}
    </View>
  );
}

const styles = createStyles({
  container: {
    marginTop: theme.spacing.lg,
  },
  label: {
    color: theme.colors.muted,
    fontSize: 12,
    fontFamily: theme.typography.fontFamily,
    marginBottom: 6,
  },
  targetLabel: {
    marginTop: theme.spacing.sm,
  },
  bar: {
    flexDirection: 'row',
    height: 14,
    borderRadius: 7,
    overflow: 'hidden',
    gap: 2,
  },
});
