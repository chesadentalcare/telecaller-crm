// Drip Completed: a lead whose drip finished waits for Approve (archive) or
// Reject (second round). If nobody decides in 48 hours the backend sends it to
// Re-qualify automatically; this words the countdown shown on each row.

export const DRIP_COMPLETED_AUTO_REJECT_HOURS = 48

/** "Auto re-qualify in 31h", "Auto re-qualify within the hour", or null when off/unknown. */
export function autoRejectCountdown(autoRejectAt: Date | null | undefined, now: Date = new Date()): string | null {
  if (!autoRejectAt) return null
  const ms = autoRejectAt.getTime() - now.getTime()
  if (!Number.isFinite(ms)) return null
  if (ms <= 60 * 60 * 1000) return "Auto re-qualify within the hour"
  return `Auto re-qualify in ${Math.ceil(ms / (60 * 60 * 1000))}h`
}
