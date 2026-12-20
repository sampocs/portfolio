import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';
import { AssetTrade } from '../data/assetTypes';
import TradeRow from './TradeRow';

interface TradesListProps {
  trades: AssetTrade[];
  symbol: string;
}

/**
 * TradesList - Every trade in the asset, newest first.
 */
export default function TradesList({ trades, symbol }: TradesListProps) {
  const sortedTrades = [...trades].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Trades</Text>

      {sortedTrades.length === 0 ? (
        <Text style={styles.emptyText}>No trades yet</Text>
      ) : (
        sortedTrades.map((trade, index) => (
          <TradeRow key={`${trade.date}-${trade.action}-${index}`} trade={trade} symbol={symbol} />
        ))
      )}
    </View>
  );
}

const styles = createStyles({
  container: {
    marginTop: theme.spacing.xxl,
    // Clears the home indicator so the last row isn't cramped against it
    paddingBottom: theme.spacing.xxxl,
  },
  sectionTitle: {
    color: theme.colors.foreground,
    fontSize: 20,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    marginBottom: theme.spacing.xs,
  },
  emptyText: {
    color: theme.colors.muted,
    ...getTextStyle('sm'),
    paddingVertical: theme.spacing.md,
  },
});
