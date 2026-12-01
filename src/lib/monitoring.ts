/** Net-savings thresholds (PLN over 5 years) the user can pick for "Strażnik Stóp" alerts. */
export const MONITOR_SAVINGS_THRESHOLDS = [5000, 10000, 15000] as const;
export type MonitorSavingsThreshold = (typeof MONITOR_SAVINGS_THRESHOLDS)[number];
