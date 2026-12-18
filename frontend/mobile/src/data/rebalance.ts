// Below this, a holding counts as on target: moving less than a dollar isn't a trade anyone would make
const ON_TARGET_DOLLARS = 1;

/**
 * What to do to bring a holding back to its target, from how far its value is above (positive) or below it:
 * "Sell $505", "Buy $540" or "On target".
 */
export const rebalanceAction = (dollarsOverTarget: number): string => {
  const amount = Math.round(Math.abs(dollarsOverTarget));
  if (amount < ON_TARGET_DOLLARS) return 'On target';
  return `${dollarsOverTarget > 0 ? 'Sell' : 'Buy'} $${amount.toLocaleString('en-US')}`;
};

/** A current share, always to one decimal so a column of them lines up: 61.6%, 4.0%. */
export const formatCurrentShare = (percent: number): string => `${percent.toFixed(1)}%`;

/** A target share, which is set by hand and usually round: 62%, 2.5%. */
export const formatTargetShare = (percent: number): string => `${parseFloat(percent.toFixed(1))}%`;

/**
 * How far a share is off its target, signed. A drift too small for one decimal gets two, so a holding that still
 * needs a trade never reads +0.0%.
 */
export const formatDrift = (points: number): string => {
  const decimals = Math.abs(points) > 0 && Math.abs(points) < 0.05 ? 2 : 1;
  return `${points >= 0 ? '+' : '-'}${Math.abs(points).toFixed(decimals)}%`;
};

/** The money that has to move to put every holding on target: the total held above target, which buys the rest. */
export const dollarsToRebalance = (dollarsOverTarget: number[]): number =>
  dollarsOverTarget.reduce((total, delta) => total + Math.max(delta, 0), 0);
