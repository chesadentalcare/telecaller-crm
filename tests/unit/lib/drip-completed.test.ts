import { describe, it, expect } from "vitest"
import { autoRejectCountdown } from "@/lib/drip-completed"

describe("autoRejectCountdown", () => {
  const now = new Date("2027-01-01T10:00:00Z")
  const at = (h: number) => new Date(now.getTime() + h * 3600_000)
  it("counts the hours left, rounding up", () => {
    expect(autoRejectCountdown(at(48), now)).toBe("Auto re-qualify in 48h")
    expect(autoRejectCountdown(at(30.2), now)).toBe("Auto re-qualify in 31h")
  })
  it("last hour and overdue (job runs hourly)", () => {
    expect(autoRejectCountdown(at(0.5), now)).toBe("Auto re-qualify within the hour")
    expect(autoRejectCountdown(at(-2), now)).toBe("Auto re-qualify within the hour")
  })
  it("off or unknown", () => {
    expect(autoRejectCountdown(null, now)).toBeNull()
    expect(autoRejectCountdown(new Date("x"), now)).toBeNull()
  })
})
