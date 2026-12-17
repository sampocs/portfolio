import { ImageStyle, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { theme } from './theme';

type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

export const createStyles = <T extends NamedStyles>(styles: T & NamedStyles): Readonly<T> => {
  return StyleSheet.create(styles);
};

export const getTextStyle = (size: keyof typeof theme.typography.sizes, weight: keyof typeof theme.typography.weights = 'normal') => ({
  fontSize: theme.typography.sizes[size],
  fontWeight: theme.typography.weights[weight],
  fontFamily: theme.typography.fontFamily,
});

export const formatCurrency = (value: number): string => {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const formatPercentage = (value: number): string => {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
};

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses an API date string. `new Date('YYYY-MM-DD')` reads a bare date as UTC midnight,
 * which renders as the previous day anywhere west of UTC, so bare dates are built in local time.
 */
export const parseLocalDate = (dateString: string): Date => {
  const match = DATE_ONLY_PATTERN.exec(dateString);
  if (!match) {
    return new Date(dateString);
  }
  const [, year, month, day] = match;
  return new Date(Number(year), Number(month) - 1, Number(day));
};

/**
 * Formats a Date as the local calendar day (YYYY-MM-DD); `toISOString` would give the UTC
 * day, which is already tomorrow on a US evening.
 */
export const toLocalDateString = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

export const formatTradeDate = (dateString: string): string => {
  return parseLocalDate(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};