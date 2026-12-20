export function calcPercentBps(amountMinor: number, bps: number): number {
  return Math.round((amountMinor * bps) / 10_000);
}

export function clampNonNegative(amountMinor: number): number {
  return Math.max(0, Math.round(amountMinor));
}
