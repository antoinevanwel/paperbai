// Number formatting. Pure.

/** 850 -> "850", 2300 -> "2.3K", 41000 -> "41K", 1200000 -> "1.2M". */
export function formatTokens(n: number): string {
  if (n < 1000) return String(n)
  if (n < 10000) return `${(n / 1000).toFixed(1)}K`
  if (n < 1000000) return `${Math.round(n / 1000)}K`
  return `${(n / 1000000).toFixed(1)}M`
}

/** 512 -> "1 KB", 34000 -> "33 KB". */
export function formatBytes(n: number): string {
  return `${Math.max(1, Math.round(n / 1024))} KB`
}

/** The local time, as "14:05:09". */
export function formatTime(date: Date): string {
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(n => String(n).padStart(2, "0")).join(":")
}
