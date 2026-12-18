import React, { useMemo } from 'react';
import { View, Text, Image } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';
import { Asset } from '../data/types';
import { getAssetLogo } from '../utils/assetRegistry';
import { formatCurrentShare, formatTargetShare, rebalanceAction } from '../data/rebalance';

interface AssetAllocationChartProps {
  assets: Asset[];
}

// The longest bar takes this share of the row, leaving room for its percent label
const MAX_BAR_SHARE = 0.78;

/**
 * AssetAllocationChart - Every asset as a holding-style row: logo, name and what to do to get back on target, over
 * two bars, its current share (green at or over target, red under) and its target share in grey.
 */
export default function AssetAllocationChart({ assets }: AssetAllocationChartProps) {
  const totalValue = useMemo(() => assets.reduce((total, asset) => total + parseFloat(asset.value), 0), [assets]);

  // Every bar is scaled to the largest share, current or target, so they compare across rows
  const maxAllocation = useMemo(() => {
    if (assets.length === 0) return 1;
    return Math.max(
      ...assets.map(asset => Math.max(parseFloat(asset.current_allocation), parseFloat(asset.target_allocation)))
    );
  }, [assets]);

  // Largest target first, the order of the plan
  const sortedAssets = useMemo(
    () => [...assets].sort((a, b) => parseFloat(b.target_allocation) - parseFloat(a.target_allocation)),
    [assets]
  );

  if (assets.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyText}>No assets to display</Text>
      </View>
    );
  }

  return (
    <View>
      {sortedAssets.map(asset => (
        <AllocationRow key={asset.asset} asset={asset} totalValue={totalValue} maxAllocation={maxAllocation} />
      ))}
    </View>
  );
}

function AllocationRow({ asset, totalValue, maxAllocation }: { asset: Asset; totalValue: number; maxAllocation: number }) {
  const current = parseFloat(asset.current_allocation);
  const target = parseFloat(asset.target_allocation);
  const dollarsOverTarget = parseFloat(asset.value) - (target / 100) * totalValue;
  const currentColor = current >= target ? theme.colors.success : theme.colors.destructive;
  const logoSource = getAssetLogo(asset.asset);

  return (
    <View style={styles.row}>
      {logoSource ? (
        <Image source={logoSource} style={styles.logo} resizeMode="contain" />
      ) : (
        <View style={[styles.logo, styles.logoPlaceholder]}>
          <Text style={styles.logoPlaceholderText}>{asset.asset.slice(0, 2)}</Text>
        </View>
      )}

      <View style={styles.details}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1}>{asset.description}</Text>
          <Text style={styles.action}>{rebalanceAction(dollarsOverTarget)}</Text>
        </View>
        <ShareBar
          label={formatCurrentShare(current)}
          share={current}
          maxAllocation={maxAllocation}
          color={currentColor}
          labelColor={currentColor}
        />
        <ShareBar
          label={formatTargetShare(target)}
          share={target}
          maxAllocation={maxAllocation}
          color={theme.colors.allocationTargetBar}
          labelColor={theme.colors.muted}
        />
      </View>
    </View>
  );
}

function ShareBar({
  label,
  share,
  maxAllocation,
  color,
  labelColor,
}: {
  label: string;
  share: number;
  maxAllocation: number;
  color: string;
  labelColor: string;
}) {
  const width = `${(share / maxAllocation) * MAX_BAR_SHARE * 100}%` as const;
  return (
    <View style={styles.barRow}>
      <View style={[styles.bar, { width, backgroundColor: color }]} />
      <Text style={[styles.barLabel, { color: labelColor }]}>{label}</Text>
    </View>
  );
}

const styles = createStyles({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: theme.spacing.md,
  },
  logoPlaceholder: {
    backgroundColor: theme.colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoPlaceholderText: {
    color: theme.colors.foreground,
    ...getTextStyle('sm', 'bold'),
    fontSize: 11,
  },
  details: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  name: {
    flex: 1,
    color: theme.colors.foreground,
    fontSize: 15,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    marginRight: theme.spacing.sm,
  },
  action: {
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 14,
  },
  // A sliver still shows for a tiny share, so a 0.4% holding isn't invisible
  bar: {
    height: 6,
    minWidth: 6,
    borderRadius: 3,
  },
  barLabel: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xxl,
  },
  emptyText: {
    color: theme.colors.muted,
    ...getTextStyle('md'),
  },
});
