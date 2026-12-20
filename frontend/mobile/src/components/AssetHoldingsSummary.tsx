import React, { ReactNode } from 'react';
import { View, Text } from 'react-native';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle, formatCurrency, formatTradeDate } from '../styles/utils';
import { isClosedPosition } from '../constants';
import { AssetHoldings } from '../data/assetTypes';
import ExpandableGains from './ExpandableGains';

interface AssetHoldingsSummaryProps {
  symbol: string;
  holdings: AssetHoldings;
}

// Percent of total cash invested that a given gain/loss represents (0 when nothing was invested).
function percentOfInvested(amount: number, invested: number): number {
  return invested > 0 ? (amount / invested) * 100 : 0;
}

// The full quantity held, up to 8 decimals (enough for satoshis); toLocaleString already omits
// trailing fractional zeros, so no extra stripping is needed.
function formatOwned(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 8 });
}

// A currency amount with an explicit "+" prefix for non-negative values (formatCurrency
// already renders the "-" for negative ones).
function signedCurrency(value: number): string {
  return `${value >= 0 ? '+' : ''}${formatCurrency(value)}`;
}

// One-decimal signed percentage for the Market Value sub-line (±x.x%), distinct from
// formatPercentage's two decimals used elsewhere.
function signedPercent1dp(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

// Lifetime strip detail: open assets just show the trade count, closed assets add
// either the sell-out date (nothing left) or the leftover dust (still holding some).
function formatLifetimeDetail(symbol: string, holdings: AssetHoldings): string {
  const { tradeCount, owned, marketValue, lastSellDate } = holdings;
  const tradesLabel = `${tradeCount} trades`;

  if (!isClosedPosition(marketValue)) {
    return tradesLabel;
  }

  if (owned === 0) {
    return lastSellDate ? `${tradesLabel} · sold out ${formatTradeDate(lastSellDate)}` : tradesLabel;
  }

  return `${tradesLabel} · ${formatOwned(owned)} ${symbol} left (${formatCurrency(marketValue)})`;
}

/**
 * One label-and-value cell of the two-column grid. Cells come in pairs on a row (cost basis beside market value,
 * invested beside sold) so the numbers that are read against each other sit side by side.
 */
function Cell({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <View style={styles.cell}>
      {label !== undefined && <Text style={styles.label}>{label}</Text>}
      {children}
    </View>
  );
}

function GainPill({ value, text }: { value: number; text: string }) {
  const isUp = value >= 0;
  return (
    <View style={[styles.pill, { backgroundColor: isUp ? theme.colors.successBackground : theme.colors.destructiveBackground }]}>
      <Text style={[styles.pillText, { color: isUp ? theme.colors.success : theme.colors.destructive }]}>{text}</Text>
    </View>
  );
}

function BreakdownRow({ label, amount, invested }: { label: string; amount: number; invested: number }) {
  const percent = percentOfInvested(amount, invested);
  return (
    <View style={styles.breakdownRow}>
      <Text style={styles.breakdownLabel}>{label}</Text>
      <View style={styles.breakdownRight}>
        <Text style={[styles.breakdownValue, { color: amount >= 0 ? theme.colors.success : theme.colors.destructive }]}>
          {formatCurrency(amount)}
        </Text>
        <Text style={styles.breakdownPercent}>{signedPercent1dp(percent)}</Text>
      </View>
    </View>
  );
}

/**
 * AssetHoldingsSummary - The holding in two parts: the open position (cost basis against market value) and its
 * lifetime cash flows (invested, sold, net invested, total gains), as a two-column grid divided by hairlines.
 */
export default function AssetHoldingsSummary({ symbol, holdings }: AssetHoldingsSummaryProps) {
  const {
    owned,
    averagePrice,
    costBasis,
    marketValue,
    unrealized,
    invested,
    sold,
    netInvested,
    realized,
    totalReturn,
    totalReturnPercent,
  } = holdings;
  const [isGainsExpanded, setIsGainsExpanded] = React.useState(false);

  const closed = isClosedPosition(marketValue);
  const unrealizedPercent = costBasis !== 0 ? (unrealized / costBasis) * 100 : 0;
  const unrealizedColor = unrealized >= 0 ? theme.colors.success : theme.colors.destructive;
  const netInvestedIsHouseMoney = netInvested < 0;

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Holdings</Text>

      {!closed && (
        <>
          <View style={styles.stripRow}>
            <Text style={styles.stripLabel}>Position</Text>
            <Text style={styles.stripDetail}>{formatOwned(owned)} {symbol}</Text>
          </View>
          <View style={styles.row}>
            <Cell label="Cost Basis">
              <Text style={styles.value}>{formatCurrency(costBasis)}</Text>
              <Text style={styles.subLine}>avg {formatCurrency(averagePrice)}</Text>
            </Cell>
            <Cell label="Market Value">
              <Text style={styles.value}>{formatCurrency(marketValue)}</Text>
              <View style={styles.gainLine}>
                <Text style={[styles.gainAmount, { color: unrealizedColor }]}>{signedCurrency(unrealized)}</Text>
                <GainPill value={unrealized} text={signedPercent1dp(unrealizedPercent)} />
              </View>
            </Cell>
          </View>
        </>
      )}

      <View style={[styles.stripRow, !closed && styles.stripRowSpaced]}>
        <Text style={styles.stripLabel}>Lifetime</Text>
        <Text style={styles.stripDetail}>{formatLifetimeDetail(symbol, holdings)}</Text>
      </View>
      <View style={styles.row}>
        <Cell label="Invested">
          <Text style={styles.value}>{formatCurrency(invested)}</Text>
        </Cell>
        <Cell label="Sold">
          <Text style={styles.value}>{formatCurrency(sold)}</Text>
        </Cell>
      </View>
      <View style={styles.row}>
        <Cell label="Net Invested">
          <Text style={[styles.value, netInvestedIsHouseMoney && { color: theme.colors.success }]}>
            {formatCurrency(netInvested)}
          </Text>
          {netInvestedIsHouseMoney && (
            <Text style={[styles.subLine, { color: theme.colors.success }]}>house money</Text>
          )}
        </Cell>
        <Cell>
          <ExpandableGains
            totalReturn={totalReturn}
            totalReturnPercent={totalReturnPercent}
            realizedGains={realized}
            unrealizedGains={unrealized}
            onExpandChange={setIsGainsExpanded}
          />
        </Cell>
      </View>

      {isGainsExpanded && (
        <View style={styles.breakdown}>
          <BreakdownRow label="Realized" amount={realized} invested={invested} />
          <BreakdownRow label="Unrealized" amount={unrealized} invested={invested} />
        </View>
      )}
    </View>
  );
}

const styles = createStyles({
  container: {
    marginTop: theme.spacing.xxl,
  },
  sectionTitle: {
    color: theme.colors.foreground,
    fontSize: 20,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    marginBottom: theme.spacing.sm,
  },
  stripRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  stripRowSpaced: {
    marginTop: theme.spacing.xl,
  },
  stripLabel: {
    color: theme.colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    ...getTextStyle('xs', 'semibold'),
  },
  stripDetail: {
    color: theme.colors.muted,
    ...getTextStyle('xs', 'medium'),
  },
  row: {
    flexDirection: 'row',
    gap: theme.spacing.lg,
  },
  cell: {
    flex: 1,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  label: {
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
    marginBottom: 2,
  },
  value: {
    color: theme.colors.foreground,
    fontSize: 16,
    fontWeight: theme.typography.weights.semibold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  subLine: {
    color: theme.colors.muted,
    fontSize: 12,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  gainLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  gainAmount: {
    fontSize: 12,
    fontWeight: theme.typography.weights.medium,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  pill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
  },
  pillText: {
    fontSize: 11,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  breakdown: {
    paddingTop: theme.spacing.xs,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.hairline,
  },
  breakdownLabel: {
    color: theme.colors.muted,
    fontSize: 13,
    fontFamily: theme.typography.fontFamily,
  },
  breakdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  breakdownValue: {
    fontSize: 14,
    fontWeight: theme.typography.weights.medium,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
  },
  breakdownPercent: {
    color: theme.colors.muted,
    fontSize: 12,
    fontFamily: theme.typography.fontFamily,
    fontVariant: ['tabular-nums'],
    minWidth: 50,
    textAlign: 'right',
  },
});
