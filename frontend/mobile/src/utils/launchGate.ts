import { useEffect, useState } from 'react';

/**
 * Lets the launch screen wait for the Portfolio chart's first data, so the app appears with its line instead of an
 * empty chart that fills in a moment later. Portfolio reports once (data or an error); the launch overlay listens.
 */
let chartReady = false;
const listeners = new Set<() => void>();

export const markChartReady = (): void => {
  if (chartReady) return;
  chartReady = true;
  listeners.forEach(listener => listener());
  listeners.clear();
};

export const useChartReady = (): boolean => {
  const [ready, setReady] = useState(chartReady);
  useEffect(() => {
    if (chartReady) {
      setReady(true);
      return;
    }
    const listener = () => setReady(true);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return ready;
};
