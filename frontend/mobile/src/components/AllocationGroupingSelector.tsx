import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles } from '../styles/utils';

export type AllocationGroupingType = 'markets' | 'segments' | 'assets';

interface AllocationGroupingSelectorProps {
  selectedGrouping: AllocationGroupingType;
  onGroupingChange: (grouping: AllocationGroupingType) => void;
}

/**
 * AllocationGroupingSelector - Toggle buttons for choosing allocation display mode
 * 
 * Allows users to switch between different ways of viewing their portfolio allocations:
 * by markets (stocks, crypto, alternatives), segments (specific categories), or individual assets.
 */
export default function AllocationGroupingSelector({ selectedGrouping, onGroupingChange }: AllocationGroupingSelectorProps) {
  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[
          styles.button,
          selectedGrouping === 'markets' && styles.selectedButton
        ]}
        onPress={() => onGroupingChange('markets')}
      >
        <Text style={[
          styles.buttonText,
          selectedGrouping === 'markets' && styles.selectedButtonText
        ]}>
          Markets
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[
          styles.button,
          selectedGrouping === 'segments' && styles.selectedButton
        ]}
        onPress={() => onGroupingChange('segments')}
      >
        <Text style={[
          styles.buttonText,
          selectedGrouping === 'segments' && styles.selectedButtonText
        ]}>
          Segments
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[
          styles.button,
          selectedGrouping === 'assets' && styles.selectedButton
        ]}
        onPress={() => onGroupingChange('assets')}
      >
        <Text style={[
          styles.buttonText,
          selectedGrouping === 'assets' && styles.selectedButtonText
        ]}>
          Assets
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// Same chips as Portfolio's filters: the selected one is filled, the others keep a faint outline
const styles = createStyles({
  container: {
    flexDirection: 'row',
    marginTop: theme.spacing.xs,
  },
  button: {
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: theme.colors.chip,
    borderRadius: 16,
    backgroundColor: theme.colors.background,
    marginRight: theme.spacing.sm,
  },
  selectedButton: {
    backgroundColor: theme.colors.chip,
  },
  buttonText: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
  },
  selectedButtonText: {
    color: theme.colors.foreground,
  },
});
