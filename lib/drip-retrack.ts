// Drip track follows the predicted closing date (backend: src/utils/dripRetrack.js).
// The server switches the track when an Engaged call or qualification saves a
// date, and once a day as days pass. These helpers word the result for the
// telecaller and flag dates that are probably a mistake before they're saved.

export type DripTrack = "1_month" | "3_month" | "6_plus_month"

export interface DripRetrack {
  switched: boolean
  fromTrack: DripTrack
  toTrack: DripTrack
  daysLeft: number
}

export interface DripRetrackLogEntry {
  fromTrack: string
  toTrack: string
  fromIndex: number | null
  toIndex: number | null
  daysLeft: number | null
  predictedDate: string | null
  trigger: "engaged" | "qualification" | "quick_lead" | "daily" | "backfill" | string
  changedBy: string | null
  at: string
  /** What happened on the OLD track before this switch (newer backends only). */
  previous?: {
    track: string
    startedAt: string | null
    sends: { index: number; sentAt: string; template: string }[]
    calls: { index: number; at: string; done: boolean }[]
  }
}

/** The switch that put the lead on its current track. */
export interface DripTrackJoined {
  at: string
  fromTrack: string
  startIndex: number | null
  trigger: string
}

/** Short "why" for a switch: "engaged call", "date getting closer", ... */
export function retrackReason(trigger: string): string {
  return TRIGGER_LABEL[trigger] ?? trigger
}

/** One-line extra detail for the journey: date, days left, how far the old track got. */
export function retrackDetail(e: DripRetrackLogEntry): string {
  const parts: string[] = []
  if (e.predictedDate) parts.push(`closing date ${prettyYmd(String(e.predictedDate).slice(0, 10))}`)
  if (e.daysLeft != null) parts.push(`${e.daysLeft} days left`)
  if (e.fromIndex != null) {
    const sent = e.previous?.sends.length
    parts.push(e.fromIndex > 0
      ? `${trackLabel(e.fromTrack)} had reached #${e.fromIndex}${sent != null ? ` (${sent} WhatsApp sent)` : ""}`
      : `nothing sent yet on ${trackLabel(e.fromTrack)}`)
  }
  if (e.toIndex != null) parts.push(`continues at #${e.toIndex + 1}`)
  return parts.join(" · ")
}

export const DRIP_TRACK_LABEL: Record<string, string> = {
  "1_month": "1-month",
  "3_month": "3-month",
  "6_plus_month": "6-month",
  "24_month": "24-month",
}

export const trackLabel = (track: string | null | undefined): string =>
  (track && DRIP_TRACK_LABEL[track]) || String(track ?? "").replace(/_/g, " ")

/** Toast text after a save that moved the drip, or null when nothing moved. */
export function retrackMessage(r: DripRetrack | null | undefined): string | null {
  if (!r?.switched) return null
  return `Drip moved to the ${trackLabel(r.toTrack)} track`
}

const TRIGGER_LABEL: Record<string, string> = {
  engaged: "engaged call",
  qualification: "qualification",
  quick_lead: "quick lead",
  daily: "date getting closer",
  backfill: "date check",
  finished_track: "track already finished",
}

/** One line for the lead journey, e.g. "Drip moved 6-month → 3-month (date getting closer)". */
export function retrackLogLine(e: DripRetrackLogEntry): string {
  const why = TRIGGER_LABEL[e.trigger] ?? e.trigger
  return `Drip moved ${trackLabel(e.fromTrack)} → ${trackLabel(e.toTrack)} (${why})`
}

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/

const ymdToUtc = (ymd: string): number => {
  const m = ymd.match(YMD)
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Number.NaN
}

const todayYmd = (now: Date): string => {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/** Whole days from today to the date (negative when past), or null for a bad date. */
export function daysUntil(dateYmd: string, now: Date = new Date()): number | null {
  const diff = (ymdToUtc(dateYmd) - ymdToUtc(todayYmd(now))) / 86_400_000
  return Number.isFinite(diff) ? Math.round(diff) : null
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "2028-01-15" -> "15 Jan 2028" */
export function prettyYmd(dateYmd: string): string {
  const m = dateYmd.match(YMD)
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : dateYmd
}

/** The same day in another year, as YYYY-MM-DD (29 Feb falls back to 28 Feb). */
const shiftYear = (dateYmd: string, by: number): string | null => {
  const m = dateYmd.match(YMD)
  if (!m) return null
  const y = Number(m[1]) + by
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  const day = m[2] === "02" && m[3] === "29" && !leap ? "28" : m[3]
  return `${y}-${m[2]}-${day}`
}

const howFar = (days: number): string => {
  if (days < 60) return days === 1 ? "1 day" : `${days} days`
  return `about ${Math.round(days / 30.4)} months`
}

/**
 * A predicted date that is probably a typo (often the wrong year): already
 * past, or more than a year away. Returns the question to confirm with the
 * telecaller, with the likely intended date, or null when the date looks fine.
 */
export function unusualDateQuestion(dateYmd: string, now: Date = new Date()): string | null {
  const days = daysUntil(dateYmd, now)
  if (days == null) return null
  const ok = (d: string | null) => {
    const left = d ? daysUntil(d, now) : null
    return d && left != null && left >= 0 && left <= 365 ? d : null
  }
  let problem: string
  let guess: string | null
  if (days < 0) {
    problem = `That date has already passed (${howFar(-days)} ago).`
    guess = ok(shiftYear(dateYmd, 1))
  } else if (days > 365) {
    problem = `That is ${howFar(days)} away, which is very far.`
    guess = ok(shiftYear(dateYmd, -1))
  } else {
    return null
  }
  return [
    `You entered ${prettyYmd(dateYmd)} as the closing date. ${problem}`,
    guess ? `Did you mean ${prettyYmd(guess)}?` : "Please check the year.",
    "",
    `OK = save ${prettyYmd(dateYmd)}    Cancel = go back and correct it`,
  ].join("\n")
}
