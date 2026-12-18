import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';

interface AssetCategorySelectorProps {
  selectedCategories: { stocks: boolean; crypto: boolean; alternatives: boolean };
  onCategoryToggle: (category: 'stocks' | 'crypto' | 'alternatives') => void;
}

/**
 * AssetCategorySelector - Toggle buttons for filtering portfolio by asset categories
 * 
 * Allows users to filter their portfolio view by selecting/deselecting
 * different asset categories (stocks, crypto, alternatives).
 */
export default function AssetCategorySelector({ selectedCategories, onCategoryToggle }: AssetCategorySelectorProps) {
  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[
          styles.button,
          selectedCategories.stocks && styles.selectedButton
        ]}
        onPress={() => onCategoryToggle('stocks')}
      >
        <Text style={[
          styles.buttonText,
          selectedCategories.stocks && styles.selectedButtonText
        ]}>
          Stocks
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[
          styles.button,
          selectedCategories.crypto && styles.selectedButton
        ]}
        onPress={() => onCategoryToggle('crypto')}
      >
        <Text style={[
          styles.buttonText,
          selectedCategories.crypto && styles.selectedButtonText
        ]}>
          Crypto
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[
          styles.button,
          selectedCategories.alternatives && styles.selectedButton
        ]}
        onPress={() => onCategoryToggle('alternatives')}
      >
        <Text style={[
          styles.buttonText,
          selectedCategories.alternatives && styles.selectedButtonText
        ]}>
          Alternatives
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = createStyles({
  container: {
    flexDirection: 'row',
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.md,
  },
  // Selected chips are filled; deselected ones keep only a faint outline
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