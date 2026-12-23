// Repository layer — translates raw backend rows into the shapes the views
// already expect (lib/types/lead.ts). The view code doesn't change when a
// backend field is renamed; only this file changes.
//
// What's missing: the backend currently only stores opportunity_doc_entry +
// telecaller-owned fields. Customer name / phone / source live in SAP. Until
// the backend enriches its responses (or we add a /lookup endpoint that
// pulls from SAP cache), we show "Lead #<docEntry>" as a placeholder name.
// The pipeline can be replaced as soon as the backend enriches.

import type {
  PipelineLead,
  DripLead,
  NoResponseLead,
  IdleLead,
  DormantLead,
  DripCompletedLead,
  LostLead,
  SuggestionLead,
  WonLead,
  RepliesDueLead,
  ReactivationLead,
  SixMonthLead,
  RequalificationLead,
  CallsDueLead,
  LeadDnd,
  MeetingsDueLead,
  UpcomingDripCall,
  ScheduledCall,
  UpcomingCalls,
  QueueCounts,
  LeadStatus,
  DripTrack,
} from "@/lib/types/lead"
import { leadsApi } from "@/lib/api/leads"
import type {
  PipelineRow,
  DripQueueRow,
  NoResponseRow,
  IdleRow,
  DormantRow,
  DripCompletedRow,
  LostRow,
  SuggestionRow,
  WonRow,
  RepliesDueRow,
  ReactivationRow,
  SixMonthRow,
  RequalificationRow,
  CallNudgeRow,
  MeetingDueRow,
  DripCallRow,
  ScheduledCallRow,
  ReplyRowFields,
} from "@/lib/api/leads"
import type { QueueFilters } from "@/lib/api/leads"
import type { ReplyIndicator, DripProjection, DateRange } from "@/lib/types/lead"

// ─── helpers ────────────────────────────────────────────────────────────
const placeholderName = (id: number | string) => `Lead #${id}`
const placeholderPhone = "—"

const parseDate = (s: string | null | undefined): Date | undefined =>
  s ? new Date(s) : undefined

const stageToStatus = (stage: string): LeadStatus => {
  if (stage === "physical_meeting_scheduled" || stage === "zoom_meeting_done")
    return "meeting-scheduled"
  // Amendment 2 (Theme 2): the collapsed single-bar stage is `qualified`; the older
  // rapid/full names still map here for legacy rows.
  if (stage === "qualified" || stage === "full_qualified" || stage === "rapid_qualified")
    return "qualified"
  // Amendment 2 (Theme 2): a manually-exited lead is reset to `unqualified` and must
  // be visible AS unqualified in the pipeline (not silently shown as "Contacted").
  if (stage === "unqualified") return "unqualified"
  if (stage === "new") return "new"
  return "contacted"
}

const trackBackToFront = (t: string): DripTrack => {
  if (t === "1_month") return "1-month"
  if (t === "3_month") return "3-month"
  return "6-month"
}

// Issue 3 — fold the backend reply columns into a ReplyIndicator, or undefined
// when the lead has never received an inbound reply (so rows stay clean).
const toReplied = (r: ReplyRowFields): ReplyIndicator | undefined => {
  if (!r.last_inbound_at && !r.last_inbound_body) return undefined
  return {
    hasUnread: !!r.has_unread_reply,
    awaitingReply: !!r.awaiting_reply,
    body: r.last_inbound_body ?? null,
    intent: r.last_inbound_intent ?? null,
    at: r.last_inbound_at ?? null,
  }
}

// Issue 4 — pass the backend projection straight through (shapes match).
const toProjection = (p?: { projectedCompletionAt: string; stageIndex: number; totalStages: number; stageLabel: string } | null): DripProjection | undefined =>
  p ? { ...p } : undefined

// DND label — rows from queues that select replyFields carry call_dnd + details.
const toDnd = (row: object): LeadDnd | null => {
  const r = row as { call_dnd?: 0 | 1 | boolean | null; call_dnd_at?: string | null; call_dnd_by?: string | null; call_dnd_note?: string | null }
  return r.call_dnd ? { at: r.call_dnd_at ?? null, by: r.call_dnd_by ?? null, note: r.call_dnd_note ?? null } : null
}

// ─── mappers ────────────────────────────────────────────────────────────
const toPipeline = (r: PipelineRow): PipelineLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  source: r.source || "—",
  city: r.city || "—",
  state: r.state ?? null,
  status: stageToStatus(r.stage),
  phoneVerified: !!r.phone_verified,
  failedAttempts: Number(r.failed_attempts) || 0,
  createdAt: new Date(r.created_at),
  lastAttemptTime: parseDate(r.last_attempt_time),
  value: r.budget_range || undefined,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
  salesAssignedName: r.sales_assigned_name ?? null,
  lastOutcome: r.last_outcome ?? null,
  lastOutcomeAt: r.last_outcome_at ?? null,
  lastOutcomeBy: r.last_outcome_by ?? null,
  meetingPending: !!r.meeting_pending,
  requalifyPending: !!r.requalify_pending,
  dripTrack: r.drip_track ? trackBackToFront(r.drip_track) : null,
  messagesSent: r.drip_track ? (r.drip_index ?? 0) : undefined,
  totalMessages: r.drip_track ? (r.drip_track === "1_month" ? 9 : r.drip_track === "3_month" ? 22 : r.drip_track === "6_plus_month" ? 29 : r.drip_track === "24_month" ? 16 : 13) : undefined,
  nextMessageIn: r.drip_next_at ? Math.max(0, Math.floor((new Date(r.drip_next_at).getTime() - Date.now()) / 1000)) : undefined,
  dripNextAt: r.drip_next_at ? new Date(r.drip_next_at) : null,
  lastEngagement: r.drip_last_engagement ? new Date(r.drip_last_engagement) : null,
  dripNextChannel: r.drip_next_channel ?? null,
  dripNextLabel: r.drip_next_label ?? null,
  dripLastChannel: r.drip_last_channel ?? null,
  dripLastLabel: r.drip_last_label ?? null,
  projection: toProjection(r.projection),
  projectedClose: r.predicted_closing_date ? new Date(r.predicted_closing_date) : null,
  cri: typeof r.cri === "number" ? r.cri : null,
})

const toDrip = (r: DripQueueRow): DripLead => {
  const next = r.next_message_at ? new Date(r.next_message_at).getTime() : null
  const nextMessageIn = next ? Math.max(0, Math.floor((next - Date.now()) / 1000)) : 0
  return {
    id: String(r.id),
    name: r.customer_name || placeholderName(r.id),
    phone: r.phone || placeholderPhone,
    // Keep 24-month (existing customers) on its own: trackBackToFront would file it as 6-month.
    track: r.track === "24_month" ? "24-month" : trackBackToFront(r.track),
    nextMessageIn,
    lastEngagement: r.last_engagement ? new Date(r.last_engagement) : new Date(0),
    messagesSent: r.messages_sent,
    totalMessages: r.track === "1_month" ? 9 : r.track === "3_month" ? 22 : r.track === "6_plus_month" ? 29 : r.track === "24_month" ? 16 : 13,
    equipment: r.equipment ?? "—",
    city: r.city ?? null,
    state: r.state ?? null,
    replied: toReplied(r),
    flagged: !!r.flagged,
    dnd: toDnd(r),
    dripNextChannel: r.drip_next_channel ?? null,
    dripNextLabel: r.drip_next_label ?? null,
    dripLastChannel: r.drip_last_channel ?? null,
    dripLastLabel: r.drip_last_label ?? null,
    projection: toProjection(r.projection),
  }
}

const toNoResponse = (r: NoResponseRow): NoResponseLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  attempts: r.attempts,
  lastAttempt: humanAgo(r.last_attempt),
  equipment: r.equipment ?? "—",
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})

const toIdle = (r: IdleRow): IdleLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  idleDays: r.idle_days,
  lastActivity: humanAgo(r.last_activity),
  equipment: r.equipment ?? "—",
  currentTrack: r.drip_track ?? null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})

const toDormant = (r: DormantRow): DormantLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  dormantDays: r.dormant_days,
  reason: r.reason ?? "no response",
  dripTrack: r.drip_track ? trackBackToFront(r.drip_track) : null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})
const toDripCompleted = (r: DripCompletedRow): DripCompletedLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  completedDays: r.completed_days,
  completedAt: r.completed_at ? new Date(r.completed_at) : null,
  autoRejectAt: r.auto_reject_at ? new Date(r.auto_reject_at) : null,
  reason: r.reason ?? "Drip track completed",
  dripTrack: r.drip_track ? trackBackToFront(r.drip_track) : null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})
const toLost = (r: LostRow): LostLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  city: r.city ?? null,
  state: r.state ?? null,
  reason: r.reason ?? "—",
  lostReason: r.lost_reason ?? null,
  lostDaysAgo: r.lost_days,
  handedOffAt: r.handed_off_at ?? null,
  salesPerson: r.sales_person ?? null,
  salesEmployee: r.sales_assigned_name ?? null,
  meetingCount: r.meeting_count ?? 0,
  lastMeetingAt: r.last_meeting_at ?? null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})
const toWon = (r: WonRow): WonLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  wonDaysAgo: r.won_days,
  wonAt: r.won_at ?? null,
  installationDate: r.installation_date ?? null,
  wonBy: r.won_by ?? null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})
const toRepliesDue = (r: RepliesDueRow): RepliesDueLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  city: r.city ?? null,
  state: r.state ?? null,
  stage: r.stage ?? null,
  lastOutcome: (r.last_outcome as RepliesDueLead["lastOutcome"]) ?? null,
  lastOutcomeAt: r.last_outcome_at ?? null,
  lastOutcomeBy: r.last_outcome_by ?? null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
  cri: r.cri ?? null,
})

const toReactivation = (r: ReactivationRow): ReactivationLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  handedBackAt: humanAgo(r.handed_back_at),
  handedBackBy: r.handed_back_by,
  reason: r.reason ?? "—",
  dripTrack: r.drip_track ?? null,
  dripMessageIndex: r.drip_message_index ?? null,
  dripNextAt: r.drip_next_at ?? null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})

const toSixMonth = (r: SixMonthRow): SixMonthLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  reactivateBy: r.reactivate_by ?? "—",
  source: r.source ?? "—",
  reason: r.reason ?? "—",
  retouch: !!r.retouch, // MySQL boolean expr → 0/1; coerce to bool
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})

const toRequalification = (r: RequalificationRow): RequalificationLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  reason: r.reason ?? "—",
  timeline: r.timeline ?? "—",
  requestedAgo: humanAgo(r.requalify_at),
  equipment: r.equipment ?? "—",
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})

const toCallsDue = (r: CallNudgeRow): CallsDueLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone, // P6.8 — enriched phone passes through (not the placeholder)
  reason: r.reason,
  scheduledAt: new Date(r.scheduled_at),
  slot: r.slot,
  equipment: r.equipment ?? "—",
  city: r.city ?? null,
  state: r.state ?? null,
  whatsappNumber: r.whatsapp_number ?? undefined,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
  salesAssignedName: r.sales_assigned_name ?? null,
  lastOutcome: r.last_outcome ?? null,
  lastOutcomeAt: r.last_outcome_at ?? null,
  lastOutcomeBy: r.last_outcome_by ?? null,
  requalifyAttempts: r.requalify_attempts ?? 0,
  dripCycles: r.drip_cycles ?? 0,
  salesName: r.sales_name ?? null,
  salesPhone: r.sales_phone ?? null,
  salesUpdate: r.sales_update
    ? {
        event: r.sales_update.event ?? null,
        notes: r.sales_update.notes ?? null,
        loggedBy: r.sales_update.logged_by ?? null,
        source: r.sales_update.source,
        at: r.sales_update.at,
      }
    : null,
  cri: r.cri ?? null,
})

const toMeetingsDue = (r: MeetingDueRow): MeetingsDueLead => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  meetingId: String(r.meeting_id),
  meetingType: r.meeting_type,
  meetingAt: new Date(r.meeting_at),
  equipment: r.equipment ?? "—",
  location: r.location,
  joinUrl: r.zoom_join_url,
  assignedSalesperson: r.assigned_salesperson,
  summaryUploaded: !!r.meeting_summary_url,
  flagged: !!r.flagged,
  dnd: toDnd(r),
  stage: r.stage,
  cri: r.cri ?? null,
})

const toDripCall = (r: DripCallRow): UpcomingDripCall => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  track: r.track,
  messagesSent: r.messages_sent,
  lastOutcome: r.last_outcome ?? null,
  calls: r.calls.map((c) => ({
    at: new Date(c.at),
    label: c.label,
    dripDay: c.drip_day,
    touchIndex: c.touch_index,
  })),
  whatsappNumber: r.whatsapp_number ?? undefined,
})

const toScheduledCall = (r: ScheduledCallRow): ScheduledCall => ({
  id: String(r.id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  reason: r.reason,
  scheduledAt: new Date(r.scheduled_at),
  equipment: r.equipment ?? "—",
  whatsappNumber: r.whatsapp_number ?? undefined,
  lastOutcome: r.last_outcome ?? null,
})

// Tiny relative-time helper. The mock data already used strings like
// "30 min ago", so views format these directly. Keeps the type shape stable.
function humanAgo(iso: string): string {
  if (!iso) return "—"
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.round(diff / 60_000)
  if (m < 1)   return "just now"
  if (m < 60)  return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24)  return `${h} hour${h === 1 ? "" : "s"} ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? "" : "s"} ago`
}

// ─── public fetchers ────────────────────────────────────────────────────
export const fetchPipelineLeads = async (range?: DateRange, f?: QueueFilters): Promise<PipelineLead[]> => {
  const rows = await leadsApi.queues.pipeline(range, f)
  return rows.map(toPipeline)
}

export const fetchDripLeads = async (range?: DateRange, f?: QueueFilters): Promise<DripLead[]> => {
  const rows = await leadsApi.queues.drip(range, f)
  return rows.map(toDrip)
}

export const fetchNoResponseLeads = async (range?: DateRange, f?: QueueFilters): Promise<NoResponseLead[]> => {
  const rows = await leadsApi.queues.noResponse(range, f)
  return rows.map(toNoResponse)
}

export const fetchIdleLeads = async (range?: DateRange, f?: QueueFilters): Promise<IdleLead[]> => {
  const rows = await leadsApi.queues.idle(range, f)
  return rows.map(toIdle)
}

export const fetchDormantLeads = async (range?: DateRange, f?: QueueFilters): Promise<DormantLead[]> => {
  const rows = await leadsApi.queues.dormant(range, f)
  return rows.map(toDormant)
}

export const fetchDripCompletedLeads = async (range?: DateRange, f?: QueueFilters): Promise<DripCompletedLead[]> => {
  const rows = await leadsApi.queues.dripCompleted(range, f)
  return rows.map(toDripCompleted)
}

export const fetchLostLeads = async (range?: DateRange, f?: QueueFilters): Promise<LostLead[]> => {
  const rows = await leadsApi.queues.lost(range, f)
  return rows.map(toLost)
}

const toSuggestion = (r: SuggestionRow): SuggestionLead => ({
  id: String(r.id),
  suggestionId: String(r.suggestion_id),
  name: r.customer_name || placeholderName(r.id),
  phone: r.phone || placeholderPhone,
  equipment: r.equipment ?? "—",
  city: r.city ?? null,
  state: r.state ?? null,
  priority: r.priority,
  readiness: r.readiness ?? null,
  urgency: r.urgency ?? null,
  whyHot: r.why_hot ?? null,
  whyCloseable: r.why_closeable ?? null,
  closingLever: r.closing_lever ?? null,
  riskIfDelayed: r.risk_if_delayed ?? null,
  evidence: r.evidence ?? null,
  suggestedAction: r.suggested_action ?? null,
  confidence: r.confidence ?? null,
  status: r.status,
  callDueToday: !!r.call_due_today,
  meetingDueToday: !!r.meeting_due_today,
  runAt: r.run_at ?? null,
  assignedTo: r.assigned_to ?? null,
  lastOutcome: r.last_outcome ?? null,
  lastOutcomeAt: r.last_outcome_at ?? null,
  replied: toReplied(r),
  flagged: !!r.flagged,
  dnd: toDnd(r),
})

export const fetchSuggestions = async (): Promise<SuggestionLead[]> => {
  const rows = await leadsApi.queues.suggestions()
  return rows.map(toSuggestion)
}

export const fetchWonLeads = async (range?: DateRange, f?: QueueFilters): Promise<WonLead[]> => {
  const rows = await leadsApi.queues.won(range, f)
  return rows.map(toWon)
}

export const fetchRepliesDueLeads = async (): Promise<RepliesDueLead[]> => {
  const rows = await leadsApi.queues.repliesDue()
  return rows.map(toRepliesDue)
}

export const fetchReactivationLeads = async (range?: DateRange, f?: QueueFilters): Promise<ReactivationLead[]> => {
  const rows = await leadsApi.queues.reactivation(range, f)
  return rows.map(toReactivation)
}

export const fetchSixMonthLeads = async (range?: DateRange, f?: QueueFilters): Promise<SixMonthLead[]> => {
  const rows = await leadsApi.queues.sixMonth(range, f)
  return rows.map(toSixMonth)
}

export const fetchRequalificationLeads = async (range?: DateRange, f?: QueueFilters): Promise<RequalificationLead[]> => {
  const rows = await leadsApi.queues.requalification(range, f)
  return rows.map(toRequalification)
}

export const fetchCallsDueLeads = async (): Promise<CallsDueLead[]> => {
  const rows = await leadsApi.queues.calling()
  return rows.map(toCallsDue)
}

export const fetchMeetingsDueLeads = async (): Promise<MeetingsDueLead[]> => {
  const rows = await leadsApi.queues.meetingsDue()
  return rows.map(toMeetingsDue)
}

export const fetchUpcomingCalls = async (): Promise<UpcomingCalls> => {
  const res = await leadsApi.queues.dripCalls()
  return {
    scheduled: (res.scheduled ?? []).map(toScheduledCall),
    drip: (res.drip ?? []).map(toDripCall),
  }
}

export const fetchQueueCounts = async (range?: DateRange, f?: QueueFilters): Promise<QueueCounts> => {
  const c = await leadsApi.queues.counts(range, f)
  return {
    closeToday: c.closeToday ?? 0,
    pipeline: c.pipeline,
    noResponse: c.noResponse,
    drip: c.drip,
    idle: c.idle,
    dormant: c.dormant,
    dripCompleted: c.dripCompleted ?? 0,
    reactivation: c.reactivation,
    sixMonth: c.sixMonth,
    archived: c.archived,
    requalification: c.requalification,
    lost: c.lost,
    won: c.won ?? 0,
    callsDue: c.callsDue,
    callsDueAwaitingReply: c.callsDueAwaitingReply ?? 0,
    pipelineAwaitingReply: c.pipelineAwaitingReply ?? 0,
    repliesDue: c.repliesDue ?? c.pipelineAwaitingReply ?? 0,
    reTouch: c.reTouch,
    neglected: c.neglected ?? 0,
  }
}

// Pipeline-level "find by id" used by lead-detail. The detail endpoint
// returns much richer data — for the existing PipelineLead-shaped consumer
// (hooks/use-leads.ts: useLeadById), we synthesize the shape from the
// extension row.
export async function fetchLeadById(id: string): Promise<PipelineLead | null> {
  try {
    const detail = await leadsApi.detail(id)
    return {
      id: String(detail.extension.opportunity_doc_entry),
      name: detail.extension.customer_name || placeholderName(detail.extension.opportunity_doc_entry),
      phone: placeholderPhone,
      equipment: detail.extension.equipment_interest ?? "—",
      source: "—",
      city: "—",
      status: stageToStatus(detail.extension.stage),
      phoneVerified: !!detail.extension.phone_verified,
      failedAttempts: detail.attempts.filter(
        (a) => a.attempt_type === "call" && a.outcome === "no_response",
      ).length,
      createdAt: new Date(detail.extension.created_at),
      lastAttemptTime: detail.attempts[0] ? new Date(detail.attempts[0].attempted_at) : undefined,
    }
  } catch {
    return null
  }
}
