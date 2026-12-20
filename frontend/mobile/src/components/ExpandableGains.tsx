import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { theme } from '../styles/theme';
import { formatCurrency, formatPercentage } from '../styles/utils';
import { Ionicons } from '@expo/vector-icons';

interface ExpandableGainsProps {
  totalReturn: number;
  totalReturnPercent: number;
  realizedGains: number;
  unrealizedGains: number;
  onExpandChange?: (isExpanded: boolean) => void;
}

export default function ExpandableGains({
  totalReturn,
  totalReturnPercent,
  onExpandChange
}: ExpandableGainsProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isPositiveReturn = totalReturn >= 0;

  const handleToggle = () => {
    const newExpanded = !isExpanded;
    setIsExpanded(newExpanded);
    onExpandChange?.(newExpanded);
  };

  return (
    <TouchableOpacity onPress={handleToggle} activeOpacity={0.7}>
      <View style={styles.labelContainer}>
        <Text style={styles.summaryLabel}>{isPositiveReturn ? 'Total Gains' : 'Total Losses'}</Text>
        <Ionicons 
          name={isExpanded ? 'chevron-up' : 'chevron-down'} 
          size={14} 
          color={theme.colors.muted}
          style={styles.chevron}
        />
      </View>
      <View style={styles.combinedGainsContainer}>
        <Text style={[
          styles.summaryValue,
          { color: isPositiveReturn ? theme.colors.success : theme.colors.destructive }
        ]}>
          {totalReturn >= 0 ? '+' : ''}{formatCurrency(totalReturn)}
        </Text>
        <View style={[
          styles.returnPercentContainer,
          { backgroundColor: isPositiveReturn ? theme.colors.successBackground : theme.colors.destructiveBackground }
        ]}>
          <Text style={[
            styles.returnPercent,
            { color: isPositiveReturn ? theme.colors.success : theme.colors.destructive }
          ]}>
            {formatPercentage(totalReturnPercent)}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// Sized like the other cells of the Holdings grid
const styles = {
  labelContainer: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    marginBottom: 2,
  },
  summaryLabel: {
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
  },
  summaryValue: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums' as const],
  },
  combinedGainsContainer: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  returnPercentContainer: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  returnPercent: {
    fontSize: 12,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums' as const],
  },
  chevron: {
    marginLeft: 4,
  },
};
