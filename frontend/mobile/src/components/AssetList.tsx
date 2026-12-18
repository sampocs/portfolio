import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';
import { UI, isClosedPosition } from '../constants';
import { Asset } from '../data/types';
import AssetRow from './AssetRow';
import SortDropdown, { SortOption, ASSET_SORT_OPTIONS } from './SortDropdown';

interface AssetListProps {
  assets: Asset[];
  selectedCategories: {
    stocks: boolean;
    crypto: boolean;
    alternatives: boolean;
  };
  onAssetPress?: (asset: Asset) => void;
}

// Sort a group of assets by the currently selected sort option
const sortAssets = (assets: Asset[], selectedSort: SortOption): Asset[] => {
  const assetsCopy = [...assets];

  switch (selectedSort) {
    case 'alphabetical':
      return assetsCopy.sort((a, b) => a.asset.localeCompare(b.asset));

    case 'highest-value':
      return assetsCopy.sort((a, b) => parseFloat(b.value) - parseFloat(a.value));

    case 'lowest-value':
      return assetsCopy.sort((a, b) => parseFloat(a.value) - parseFloat(b.value));

    case 'highest-gains':
      return assetsCopy.sort((a, b) => parseFloat(b.total_return) - parseFloat(a.total_return));

    case 'lowest-gains':
      return assetsCopy.sort((a, b) => parseFloat(a.total_return) - parseFloat(b.total_return));

    case 'highest-returns':
      return assetsCopy.sort((a, b) => parseFloat(b.returns) - parseFloat(a.returns));

    case 'lowest-returns':
      return assetsCopy.sort((a, b) => parseFloat(a.returns) - parseFloat(b.returns));

    default:
      return assetsCopy;
  }
};

export default function AssetList({ assets, selectedCategories, onAssetPress }: AssetListProps) {
  const [selectedSort, setSelectedSort] = useState<SortOption>('highest-value');
  const [showClosedPositions, setShowClosedPositions] = useState(false);

  // Filter assets based on selected categories
  const filteredAssets = useMemo(() => {
    return assets.filter(asset => {
      const isStocksMarket = asset.market === 'Stocks';
      const isCryptoMarket = asset.market === 'Crypto';
      const isAlternativesMarket = asset.market === 'Alternatives';

      const showStocks = selectedCategories.stocks && isStocksMarket;
      const showCrypto = selectedCategories.crypto && isCryptoMarket;
      const showAlternatives = selectedCategories.alternatives && isAlternativesMarket;

      return showStocks || showCrypto || showAlternatives;
    });
  }, [assets, selectedCategories]);

  // Split into currently held (open) positions and closed positions (market value
  // below the closed-position threshold, including dust) - closed positions render
  // collapsed under their own section at the bottom
  const openAssets = useMemo(
    () => filteredAssets.filter(asset => !isClosedPosition(parseFloat(asset.value))),
    [filteredAssets]
  );
  const closedAssets = useMemo(
    () => filteredAssets.filter(asset => isClosedPosition(parseFloat(asset.value))),
    [filteredAssets]
  );

  const sortedOpenAssets = useMemo(
    () => sortAssets(openAssets, selectedSort),
    [openAssets, selectedSort]
  );
  const sortedClosedAssets = useMemo(
    () => sortAssets(closedAssets, selectedSort),
    [closedAssets, selectedSort]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.heading}>Holdings</Text>
        <SortDropdown
          selectedSort={selectedSort}
          onSortChange={setSelectedSort}
          options={ASSET_SORT_OPTIONS}
          variant="plain"
        />
      </View>

      <View style={styles.assetsList}>
        {sortedOpenAssets.map((asset) => (
          <AssetRow
            key={asset.asset}
            asset={asset}
            onPress={onAssetPress}
          />
        ))}
      </View>

      {sortedClosedAssets.length > 0 && (
        <View style={styles.closedSection}>
          <TouchableOpacity
            style={styles.closedHeader}
            activeOpacity={UI.TOUCHABLE_OPACITY_ACTIVE}
            onPress={() => setShowClosedPositions(!showClosedPositions)}
          >
            <Text style={styles.closedHeaderText}>
              Closed positions ({sortedClosedAssets.length})
            </Text>
            {showClosedPositions ? (
              <ChevronUp size={16} color={theme.colors.muted} />
            ) : (
              <ChevronDown size={16} color={theme.colors.muted} />
            )}
          </TouchableOpacity>

          {showClosedPositions && (
            <View style={styles.assetsList}>
              {sortedClosedAssets.map((asset) => (
                <AssetRow
                  key={asset.asset}
                  asset={asset}
                  onPress={onAssetPress}
                />
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = createStyles({
  container: {
    marginTop: theme.spacing.xxl,
    // Clears the tab bar so the last row isn't hidden under it
    paddingBottom: theme.spacing.xl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  heading: {
    color: theme.colors.foreground,
    fontSize: 20,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
  },
  assetsList: {
    // Assets list styling
  },
  closedSection: {
    marginTop: theme.spacing.md,
  },
  closedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.xs,
    marginBottom: theme.spacing.xs,
  },
  closedHeaderText: {
    color: theme.colors.muted,
    ...getTextStyle('xs'),
  },
});
