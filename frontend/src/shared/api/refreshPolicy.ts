export const refreshPolicy = { ledger: null, cockpit: 30 * 60 * 1000 } as const;

export function scheduleRefresh(target: keyof typeof refreshPolicy, refresh: () => void) {
  const period = refreshPolicy[target];
  if (period === null) return () => {};
  const timer = window.setInterval(refresh, period);
  return () => window.clearInterval(timer);
}
