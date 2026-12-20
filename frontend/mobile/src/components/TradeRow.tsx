import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, formatCurrency, formatTradeDate } from '../styles/utils';
import { AssetTrade } from '../data/assetTypes';

interface TradeRowProps {
  trade: AssetTrade;
  symbol: string;
}

// Trade fields can arrive from the API as numeric strings, so they are coerced before any math
function toNumber(value: number | string): number {
  return typeof value === 'number' ? value : parseFloat(value);
}

function formatQuantity(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

/**
 * TradeRow - One trade as a full-width row divided by a hairline, like the holding rows on Portfolio: a Buy / Sell
 * tag, the date over "quantity SYMBOL @ price", and the trade's total on the right.
 */
export default function TradeRow({ trade, symbol }: TradeRowProps) {
  const quantity = toNumber(trade.quantity);
  const price = toNumber(trade.price);
  const isBuy = trade.action === 'BUY';

  return (
    <View style={styles.container}>
      <View style={[styles.tag, { backgroundColor: isBuy ? theme.colors.successBackground : theme.colors.destructiveBackground }]}>
        <Text style={[styles.tagText, { color: isBuy ? theme.colors.success : theme.colors.destructive }]}>
          {isBuy ? 'Buy' : 'Sell'}
        </Text>
      </View>

      <View style={styles.info}>
        <Text style={styles.date}>{formatTradeDate(trade.date)}</Text>
        <Text style={styles.details}>
          {formatQuantity(quantity)} {symbol} @ {formatCurrency(price)}
        </Text>
      </View>

      <Text style={styles.total}>{formatCurrency(quantity * price)}</Text>
    </View>
  );
}

const styles = createStyles({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  // A rounded square, the size of the logos on the holding rows
  tag: {
    width: 40,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing.md,
  },
  tagText: {
    fontSize: 12,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
  },
  info: {
    flex: 1,
  },
  date: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
  },
  details: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: theme.typography.weights.normal,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  total: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
});
