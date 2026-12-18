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

/** An allocation share with at most one decimal and no trailing zero: 61.6%, 62%. */
export const formatAllocationPercent = (percent: number): string => `${parseFloat(percent.toFixed(1))}%`;

/** The money that has to move to put every holding on target: the total held above target, which buys the rest. */
export const dollarsToRebalance = (dollarsOverTarget: number[]): number =>
  dollarsOverTarget.reduce((total, delta) => total + Math.max(delta, 0), 0);
