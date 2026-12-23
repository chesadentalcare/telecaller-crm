import { describe, expect, it } from "vitest"
import {
  daysUntil, retrackDetail, retrackLogLine, retrackMessage, trackLabel, unusualDateQuestion,
} from "@/lib/drip-retrack"

const NOW = new Date(2027, 0, 1, 10, 0, 0) // 1 Jan 2027, local

describe("drip-retrack", () => {
  it("labels tracks", () => {
    expect(trackLabel("1_month")).toBe("1-month")
    expect(trackLabel("3_month")).toBe("3-month")
    expect(trackLabel("6_plus_month")).toBe("6-month")
  })

  it("words a switch for the toast", () => {
    expect(retrackMessage({ switched: true, fromTrack: "6_plus_month", toTrack: "3_month", daysLeft: 60 }))
      .toBe("Drip moved to the 3-month track")
    expect(retrackMessage(null)).toBeNull()
  })

  it("words a log entry for the journey", () => {
    expect(retrackLogLine({
      fromTrack: "6_plus_month", toTrack: "3_month", fromIndex: 5, toIndex: 0,
      daysLeft: 90, predictedDate: "2027-04-01", trigger: "daily", changedBy: "system", at: "2027-01-01",
    })).toBe("Drip moved 6-month → 3-month (date getting closer)")
  })

  it("counts days from today", () => {
    expect(daysUntil("2027-01-21", NOW)).toBe(20)
    expect(daysUntil("2026-12-29", NOW)).toBe(-3)
    expect(daysUntil("bad", NOW)).toBeNull()
  })

  it("asks to confirm past and far dates only", () => {
    const past = unusualDateQuestion("2026-12-15", NOW)!
    expect(past).toMatch(/You entered 15 Dec 2026 as the closing date\. That date has already passed \(17 days ago\)\./)
    expect(past).toMatch(/Did you mean 15 Dec 2027\?/)
    // typed next year by mistake
    const far = unusualDateQuestion("2028-03-10", NOW)!
    expect(far).toMatch(/You entered 10 Mar 2028 .* about 14 months away/)
    expect(far).toMatch(/Did you mean 10 Mar 2027\?/)
    expect(far).toMatch(/OK = save 10 Mar 2028/)
    // no sensible guess -> ask to check the year
    expect(unusualDateQuestion("2030-05-01", NOW)).toMatch(/Please check the year\./)
    expect(unusualDateQuestion("2027-01-01", NOW)).toBeNull()
    expect(unusualDateQuestion("2028-01-01", NOW)).toBeNull()
  })

  it("details a switch: date, days left, how far the old track got, where it continues", () => {
    const base = { fromTrack: "6_plus_month", toTrack: "3_month", daysLeft: 75, predictedDate: "2027-03-07",
      trigger: "daily", changedBy: "system", at: "2026-12-22T00:00:00Z" }
    expect(retrackDetail({ ...base, fromIndex: 4, toIndex: 3,
      previous: { track: "6_plus_month", startedAt: null, sends: [
        { index: 1, sentAt: "x", template: "t" }, { index: 2, sentAt: "x", template: "t" }], calls: [] } }))
      .toBe("closing date 7 Mar 2027 · 75 days left · 6-month had reached #4 (2 WhatsApp sent) · continues at #4")
    expect(retrackDetail({ ...base, fromIndex: 0, toIndex: 0 }))
      .toBe("closing date 7 Mar 2027 · 75 days left · nothing sent yet on 6-month · continues at #1")
  })

  it("typo check boundaries: today, 365 and 366 days, leap day, bad input", () => {
    expect(unusualDateQuestion("2027-01-01", NOW)).toBeNull() // today
    expect(unusualDateQuestion("2028-01-01", NOW)).toBeNull() // 365 days
    expect(unusualDateQuestion("2028-01-02", NOW)).toMatch(/Did you mean 2 Jan 2027\?/) // 366
    expect(unusualDateQuestion("2026-12-31", NOW)).toMatch(/already passed \(1 day ago\)/)
    // 29 Feb 2028 typed for 2027 -> suggests 28 Feb 2027 (no 29 Feb in 2027)
    expect(unusualDateQuestion("2028-02-29", NOW)).toMatch(/Did you mean 28 Feb 2027\?/)
    expect(unusualDateQuestion("not-a-date", NOW)).toBeNull()
    expect(unusualDateQuestion("", NOW)).toBeNull()
  })
})
