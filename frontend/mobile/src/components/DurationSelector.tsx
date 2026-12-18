import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles } from '../styles/utils';
import { DURATIONS } from '../constants';
import { PortfolioDuration, AssetDuration } from '../data/assetTypes';

export interface DurationSelectorProps<T extends string> {
  durations: T[];
  selectedDuration?: T;
  onDurationChange: (duration: T) => void;
  defaultDuration?: T;
  // The selected range takes the chart's color: green when the period is up, red when down
  isPositive?: boolean;
}

function DurationSelector<T extends string>({ 
  durations, 
  selectedDuration, 
  onDurationChange,
  defaultDuration,
  isPositive = true,
}: DurationSelectorProps<T>) {
  const tint = isPositive ? theme.colors.success : theme.colors.destructive;
  const tintBackground = isPositive ? theme.colors.successBackground : theme.colors.destructiveBackground;

  const [internalSelected, setInternalSelected] = useState<T>(
    selectedDuration || defaultDuration || durations[0]
  );

  const currentSelection = selectedDuration !== undefined ? selectedDuration : internalSelected;

  const handlePress = (duration: T) => {
    if (selectedDuration === undefined) {
      setInternalSelected(duration);
    }
    onDurationChange(duration);
  };

  return (
    <View style={styles.container}>
      {durations.map((duration) => (
        <TouchableOpacity
          key={duration}
          style={[
            styles.button,
            currentSelection === duration && { backgroundColor: tintBackground },
          ]}
          onPress={() => handlePress(duration)}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.text,
              currentSelection === duration && { color: tint },
            ]}
          >
            {duration}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// Convenience components for specific use cases
export function PortfolioDurationSelector({ 
  selectedDuration,
  onDurationChange,
  isPositive,
}: {
  selectedDuration?: PortfolioDuration;
  onDurationChange: (duration: PortfolioDuration) => void;
  isPositive?: boolean;
}) {
  return (
    <DurationSelector
      durations={DURATIONS.PORTFOLIO as unknown as PortfolioDuration[]}
      selectedDuration={selectedDuration}
      onDurationChange={onDurationChange}
      defaultDuration={DURATIONS.INITIAL_PORTFOLIO}
      isPositive={isPositive}
    />
  );
}

export function AssetDurationSelector({ 
  selectedDuration,
  onDurationChange,
  isPositive,
}: {
  selectedDuration?: AssetDuration;
  onDurationChange: (duration: AssetDuration) => void;
  isPositive?: boolean;
}) {
  return (
    <DurationSelector
      durations={DURATIONS.ASSET as unknown as AssetDuration[]}
      selectedDuration={selectedDuration}
      onDurationChange={onDurationChange}
      defaultDuration={DURATIONS.INITIAL_ASSET}
      isPositive={isPositive}
    />
  );
}

const styles = createStyles({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: -theme.spacing.xs,
    marginTop: 2,
  },
  button: {
    width: 50,
    paddingVertical: theme.spacing.sm,
    borderRadius: 10,
    backgroundColor: theme.colors.background,
    alignItems: 'center',
  },
  text: {
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
    fontWeight: theme.typography.weights.bold,
  },
});

export default DurationSelector;
