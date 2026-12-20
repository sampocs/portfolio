/**
 * Application Constants
 * 
 * Centralized location for all magic numbers, timing values,
 * and other constants used throughout the application.
 */

// Timing Constants
export const TIMING = {
  CACHE_EXPIRY_MINUTES: 60, // 1 hour cache expiry for performance data
  ANIMATION_DURATION: 1000, // 1 second for loading animations
  PULSE_ANIMATION_DURATION: 1000, // 1 second pulse duration
  SMOOTH_TRANSITION_DELAY: 30, // 30ms delay for smooth transitions
  LAUNCH_BREATHE_CYCLE: 1600, // One shrink-and-grow cycle of the launch pie
  LAUNCH_FADE_OUT: 250, // Launch overlay fade once the app is ready
} as const;

// UI Constants
export const UI = {
  CHART_HEIGHT: 200,
  DONUT_CHART_SIZE: 258,
  ASSET_ROW_HEIGHT: 60,
  LEGEND_ROW_HEIGHT: 72,
  CATEGORY_BUTTON_HEIGHT: 32,
  DURATION_BUTTON_HEIGHT: 28,
  LOADING_OPACITY_MIN: 0.3,
  LOADING_OPACITY_MAX: 0.8,
  TOUCHABLE_OPACITY_ACTIVE: 0.5,
  LAUNCH_MARK_SIZE: 150, // Must match the expo-splash-screen imageWidth in app.json
  LAUNCH_BREATHE_MIN_SCALE: 0.94,
} as const;

// Data Constants
export const DATA = {
  MIN_PORTFOLIO_VALUE_PERCENTAGE: 85, // Never go below 85% of cost basis in mock data
  MOCK_DATA_DAYS: 120, // Number of days of mock performance data
  STARTING_PORTFOLIO_VALUE: 95000,
  FINAL_PORTFOLIO_VALUE: 139652.52,
  FINAL_PORTFOLIO_COST: 118296.62,
  FINAL_PORTFOLIO_BUYS: 123496.62, // Sum of mockPositions buys, including the closed position
  FINAL_PORTFOLIO_SELLS: 3800, // Sum of mockPositions sells (realized proceeds from the closed position)
} as const;

// Storage Keys
export const STORAGE_KEYS = {
  // The Sign in with Apple session key, sent as the API's bearer token
  API_KEY: 'PORTFOLIO_SESSION_KEY',
  // Where the pasted access code used to live; cleared on launch so the app never sends it
  LEGACY_ACCESS_CODE: 'PORTFOLIO_API_KEY',
  ONBOARDING_COMPLETED: 'PORTFOLIO_ONBOARDING_COMPLETED',
  DATA_MODE: 'PORTFOLIO_DATA_MODE',
  // The last watch list fetched, so the tab opens on it while a fresh one loads
  WATCHLIST_CACHE: 'PORTFOLIO_WATCHLIST_CACHE',
} as const;

// API Configuration
export const API = {
  // Override locally with EXPO_PUBLIC_API_BASE_URL (e.g. a backend on localhost) - it is
  // read at bundler start, so restart `expo start` after changing it
  BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL || 'https://portfolio-backend-production-29dc.up.railway.app',
  REQUEST_TIMEOUT: 120000, // 2 minutes default timeout
} as const;

// Chart Configuration
export const CHART = {
  VOLATILITY: {
    SHORT_TERM_MULTIPLIER: 0.2,
    MEDIUM_TERM_MULTIPLIER: 0.05,
    SHORT_TERM_AMPLITUDE: 2000,
    MEDIUM_TERM_AMPLITUDE: 5000,
    RANDOM_AMPLITUDE: 3000,
    CORRECTION_AMPLITUDE: 8000,
    CORRECTION_START_DAY: 60,
    CORRECTION_END_DAY: 80,
  },
} as const;

// Duration Configuration
export const DURATIONS = {
  // All available portfolio durations
  PORTFOLIO: ['1W', '1M', 'YTD', '1Y', '5Y', 'ALL'] as const,
  
  // All available asset durations  
  ASSET: ['1D', '1W', '1M', 'YTD', '1Y', '5Y'] as const,
  
  // Initial load durations (what gets loaded first)
  INITIAL_PORTFOLIO: '1Y' as const,
  INITIAL_ASSET: '1Y' as const,
  
  // Helper function to get background preload durations
  getBackgroundPreloadDurations: () => {
    return DURATIONS.PORTFOLIO.filter(duration => duration !== DURATIONS.INITIAL_PORTFOLIO);
  }
} as const;

// How a return line names each chart range ("+$120 past year")
export const PERIOD_LABELS: Record<string, string> = {
  '1D': 'today',
  '1W': 'past week',
  '1M': 'past month',
  'YTD': 'this year',
  '1Y': 'past year',
  '5Y': 'past 5 years',
  'ALL': 'all time',
};

// Color Constants (extracted from theme but as constants for reference)
export const COLORS = {
  SKELETON: '#404040', // Loading screen skeleton color
} as const;

// A position's market value below this is treated as a closed/dust position
// everywhere in the mobile app (portfolio list, asset page, allocations).
export const CLOSED_POSITION_VALUE_USD = 50;

// True when an asset's market value is below the closed-position threshold.
export function isClosedPosition(value: number): boolean {
  return value < CLOSED_POSITION_VALUE_USD;
}
