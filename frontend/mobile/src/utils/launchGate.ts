import { useSyncExternalStore } from 'react';

/**
 * Coordinates the logo overlay with the Portfolio chart, so the app appears with its line drawing in instead of an
 * empty chart that fills in a moment later. Portfolio reports when its chart has data (or an error); the overlay
 * says when it starts fading, so the chart draws its line just then. A sign-in starts a new launch: the overlay comes
 * back over the app until the new chart is ready.
 */
type GateState = { launch: number; chartReady: boolean; launchFading: boolean };

let state: GateState = { launch: 0, chartReady: false, launchFading: false };
const listeners = new Set<() => void>();

const update = (next: Partial<GateState>): void => {
  state = { ...state, ...next };
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const markChartReady = (): void => {
  if (state.chartReady) return;
  update({ chartReady: true });
};

export const markLaunchFading = (): void => {
  if (state.launchFading) return;
  update({ launchFading: true });
};

/** Starts a new launch after a sign-in: the overlay covers the app again and the chart waits to draw. */
export const startNewLaunch = (): void => {
  update({ launch: state.launch + 1, chartReady: false, launchFading: false });
};

export const useChartReady = (): boolean => useSyncExternalStore(subscribe, () => state.chartReady);

export const useLaunchFading = (): boolean => useSyncExternalStore(subscribe, () => state.launchFading);

/** Which launch this is: 0 for the app opening, then one more for each sign-in. */
export const useLaunchNumber = (): number => useSyncExternalStore(subscribe, () => state.launch);
