// Number formatting for the tablet screen. Pure.

/** 850 -> "850", 2300 -> "2.3K", 41000 -> "41K", 1200000 -> "1.2M". */
export function formatTokens(n: number): string {
  if (n < 1000) return String(n)
  if (n < 10000) return `${(n / 1000).toFixed(1)}K`
  if (n < 1000000) return `${Math.round(n / 1000)}K`
  return `${(n / 1000000).toFixed(1)}M`
}
