import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';

export default function AssetChartLegend() {
  return (
    <View style={styles.container}>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={styles.currentIndicators}>
            <View style={[styles.colorIndicator, { backgroundColor: theme.colors.success }]} />
            <View style={[styles.colorIndicator, styles.secondIndicator, { backgroundColor: theme.colors.destructive }]} />
          </View>
          <Text style={styles.labelText}>Current</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.colorIndicator, { backgroundColor: theme.colors.allocationTargetBar }]} />
          <Text style={styles.labelText}>Target</Text>
        </View>
      </View>
    </View>
  );
}

const styles = createStyles({
  container: {
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.xs,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.lg,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Short bars, like the ones they stand for
  colorIndicator: {
    width: 14,
    height: 6,
    borderRadius: 3,
    marginRight: theme.spacing.xs,
  },
  labelText: {
    color: theme.colors.muted,
    fontSize: 12,
    fontFamily: theme.typography.fontFamily,
  },
  currentIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: theme.spacing.xs,
  },
  secondIndicator: {
    marginLeft: 2,
  },
});