// All telecaller API calls — one place per endpoint.
//
// Backend wraps every response in `{ success: true, data: ..., message? }`,
// so each helper here unwraps `.data` and returns just the payload. Errors
// (4xx/5xx) become thrown ApiError instances from lib/api/client.ts.
//
// The mapping from "what the form submits" → "what the backend expects" lives
// in this file too, so forms can pass their schema-shaped values straight in.

import { api } from "./client"
import type { DripRetrack, DripRetrackLogEntry, DripTrackJoined } from "@/lib/drip-retrack"
import type { ServerJourney } from "@/lib/lead-journey"
import { endpoints } from "@/lib/api-config"
import type { LeadIntakeValues } from "@/lib/schemas/lead-intake"
import type { QualificationValues } from "@/lib/schemas/qualification"
import type { LeadEditValues } from "@/lib/schemas/lead-edit"
import type { ZoomMeetingValues } from "@/lib/schemas/zoom-meeting"
import type { PhysicalMeetingValues } from "@/lib/schemas/physical-meeting"
import type { CallOutcome } from "@/lib/schemas/call-attempt"
import type { QuotationValues } from "@/lib/schemas/quotation"
import type { DateRange } from "@/lib/types/lead"

// ─── Shared envelope ────────────────────────────────────────────────────
interface Envelope<T> {
  success: boolean
  message?: string
  data: T
}

const unwrap = <T,>(p: Promise<Envelope<T>>): Promise<T> =>
  p.then((res) => res.data)

export interface QueueFilters {
  state?: string
  flagged?: boolean
  salesPerson?: string
}

// Created-date range + global filters → query string for the pipeline queue
// endpoints. `state` is a lead_extensions.state NAME, `salesPerson` the assigned
// sales_assigned_code (both exact match server-side); "__all__" / empty = no filter.
const qs = (r?: DateRange, f?: QueueFilters): string => {
  const p = new URLSearchParams()
  if (r?.from) p.set("from", r.from)
  if (r?.to) p.set("to", r.to)
  if (f?.state && f.state !== "__all__") p.set("state", f.state)
  if (f?.flagged) p.set("flagged", "1")
  if (f?.salesPerson && f.salesPerson !== "__all__") p.set("salesPerson", f.salesPerson)
  const s = p.toString()
  return s ? `?${s}` : ""
}

// Result of the on-booking meeting WhatsApp send (Zoom join link / physical venue).
// `ok` = sent (or dry-run logged); `skipped` = no phone; `error` = provider/template failure.
export type MeetingWhatsAppResult = {
  ok: boolean
  dryRun?: boolean
  skipped?: boolean
  reason?: string
  error?: string
  summary?: string
  templateName?: string
  messageId?: string | null
} | null

// Issue 3 — reply-indicator columns the queue endpoints attach to each row.
export interface ReplyRowFields {
  has_unread_reply?: 0 | 1 | boolean
  // True while the customer's latest reply is still un-answered by the rep (cleared
  // only by SENDING a reply, not by viewing). Drives the "Needs reply" row badge.
  awaiting_reply?: 0 | 1 | boolean
  last_inbound_at?: string | null
  last_inbound_body?: string | null
  last_inbound_intent?: "stop" | "meeting" | "zoom" | "vague" | null
  // Telecaller high-priority flag — every queue endpoint returns it (via replyFields) so the
  // flag indicator can render on the lead in any tab.
  flagged?: 0 | 1 | boolean
  sales_assigned_name?: string | null
}

// Issue 4 — projected nurture closure returned by drip endpoints.
export interface DripProjectionPayload {
  projectedCompletionAt: string
  stageIndex: number
  totalStages: number
  stageLabel: string
}

// ─── Row shapes returned by the backend ─────────────────────────────────
export interface CreateLeadResponse {
  opportunityDocEntry: number
  cardCode: string
  // Present only for the merged "enter + first response" (quick intake) flow —
  // where routeOutcome sent the lead: 'drip' | 'meeting_pending' | 'callback_scheduled' | 'archived' | ...
  route?: string | null
}

// Merged daily entry (Meta-ads flow): the telecaller already called, so the
// entry doubles as the first call disposition.
export interface QuickFirstResponse {
  outcome: "engaged" | "no_response" | "wrong_number" | "not_interested" | "call_back_requested"
  readyNow?: boolean
  notInterestedReason?: "genuine_no" | "timing_budget" | "already_purchased"
  boughtFromUs?: boolean
  callbackAt?: string
  notes?: string
  // Predicted close (YYYY-MM-DD) captured on first entry — becomes the SAP opportunity's
  // PredictedClosingDate instead of the old "tomorrow" placeholder. `manual` = rep set it,
  // `auto_track` = they accepted the timeline-derived default.
  predictedClosingDate?: string
  predictedCloseSource?: "manual" | "auto_track"
}

export interface QuickLeadInput {
  leadName: string
  phoneNumber: string
  whatsappNumber?: string
  email?: string
  state?: string
  city?: string
  budget: string
  interestLevel: string
  source?: string
  equipmentInterest?: string
  timeline?: "1_month" | "3_months" | "6_plus_months"
  flagged?: boolean
  firstResponse?: QuickFirstResponse
  purchaseType?: string
  decisionMaker?: string
  dentistType?: string
  practiceType?: string
  fundingMethod?: string
  competitors?: string
  qualifyRoute?: "physical_meeting" | "online_meeting" | "drip_info"
  // Set when this lead is being created from an upload-queue row — the backend marks that
  // staging row processed so it leaves the to-call queue.
  intakeId?: string | number
}

// Bulk-upload "to-call" queue (staging rows; not real leads yet).
export interface IntakeRow {
  id: number
  batch_id: string
  customer_name: string
  phone: string
  whatsapp_number: string | null
  email: string | null
  state: string | null
  city: string | null
  source: string | null
  source_type: "excel" | "google_sheet"
  sheet_row: number | null
  lead_date: string | null
  raw_date: string | null
  budget: string | null
  timeline: string | null
  best_time: string | null
  job_title: string | null
  is_callable: number
  invalid_reason: string | null
  uploaded_by: string | null
  created_at: string
  dup_crm?: { docEntry: number | null; name: string | null; stage: string | null }[]
  dup_crm_count?: number
  dup_queue_count?: number
}

export interface IntakeUploadResult {
  batchId: string
  inserted: number
  skipped: { row: number; reason: string }[]
}

export interface SheetSyncStatus {
  enabled: boolean
  sheetId: string
  baselineSet: boolean
  baselineRow: number | null
  lastRow: number
  lastRunAt: string | null
  lastOk: boolean
  lastError: string | null
  lastNewCount: number
  lastSkippedCount: number
  syncedUpTo: { id: number; name: string; phone: string; sheetRow: number | null; leadDate: string | null; rawDate: string | null } | null
}

export interface SheetSyncResult {
  ok: boolean
  baseline?: boolean
  seeded?: number
  totalRows?: number
  newCount?: number
  flagged?: number
}

export interface LeadExtensionRow {
  id: number
  opportunity_doc_entry: number
  customer_card_code: string | null
  customer_name: string | null
  phone: string | null
  phone2: string | null
  whatsapp_number: string | null
  email: string | null
  city: string | null
  state: string | null
  pincode: string | null
  address: string | null
  purchase_type: string | null
  equipment_interest: string | null
  product1_id: string | null
  product2_id: string | null
  category: string | null
  interest_level: string | null
  source: string | null
  phone_verified: 0 | 1
  flagged: 0 | 1
  timeline: string | null
  decision_maker: string | null
  dentist_type: string | null
  practice_type: string | null
  budget_range: string | null
  funding_method: string | null
  competitor_evaluated: string | null
  assigned_to: string
  sales_assigned_code: string | null
  sales_assigned_name: string | null
  sales_assigned_at: string | null
  stage: string
  drip_cycles?: number
  handed_off_at: string | null
  handoff_from: string | null
  first_call_route: "online_meeting" | "physical_meeting" | "drip_info" | "pending" | "not_interested" | "nurture"
  // Amendment 2 (decision #1): SAP-native, overlaid live by getLeadDetail (predicted
  // close + closing %); cached column values when SAP is unreachable.
  predicted_closing_date: string | null
  // Predicted-close provenance: how the date above was set (auto_track = derived from the
  // drip track, manual = rep override, drip_confirmed = customer confirmed timing).
  predicted_close_source: "auto_track" | "manual" | "drip_confirmed" | null
  predicted_close_confirmed_at: string | null
  closing_percentage: number | null
  crm_locked: 0 | 1
  crm_locked_reason: string | null
  dormant_since: string | null
  archive_reason: string | null
  // Phase 6 — routing/lifecycle columns (backend SELECT * already returns them)
  whatsapp_opted_out: 0 | 1
  // DND — doctor asked not to be called (warning label only).
  call_dnd?: 0 | 1 | null
  call_dnd_at?: string | null
  call_dnd_by?: string | null
  call_dnd_note?: string | null
  requalify_pending: 0 | 1
  requalify_reason: string | null
  requalify_at: string | null
  wrong_number_at: string | null
  last_inbound_at: string | null
  callback_at: string | null
  callback_retry_count: number
  created_at: string
  updated_at: string
}

export interface AttemptRow {
  id: number
  attempt_type: "call" | "whatsapp_recovery" | "retry_call"
  attempt_number: number
  outcome: CallOutcome
  not_interested_reason: "genuine_no" | "timing_budget" | "already_purchased" | null
  attempted_by: string
  notes: string | null
  attempted_at: string
  edited_at: string | null
}

export interface DripStateRow {
  id: number
  opportunity_doc_entry: number
  track: "1_month" | "3_month" | "6_plus_month"
  current_message_index: number
  started_at: string
  last_message_sent_at: string | null
  next_message_at: string | null
  status: "active" | "exited_replied" | "exited_meeting_booked" | "exited_completed" | "exited_manual"
  exited_at: string | null
  exit_reason: string | null
  // Issue 4 — projected completion + current stage (null when not active).
  projection?: DripProjectionPayload | null
}

export interface MeetingRow {
  id: number
  opportunity_doc_entry: number
  meeting_type: "zoom" | "physical"
  meeting_at: string
  layout_shared: 0 | 1 | null
  design_fee_discussed: 0 | 1 | null
  design_fee_paid: 0 | 1 | null
  design_fee_declined: 0 | 1 | null
  payment_proof_url: string | null
  location: string | null
  scheduled_by: string | null
  assigned_salesperson: string | null
  notes: string | null
  created_at: string
  // Zoom integration fields (persisted by scheduleZoomMeeting)
  zoom_meeting_id: number | null
  zoom_join_url: string | null
  zoom_start_url: string | null
  zoom_passcode: string | null
  duration_minutes: number | null
  // Phase 3 SLA fields
  meeting_summary_url: string | null
  meeting_summary_uploaded_at: string | null
  quotation_id: number | null
  decision_timeline_confirmed: 0 | 1
  sla_summary_breached: 0 | 1
  sla_quote_breached: 0 | 1
  // Soft-cancel (migration 060) — a cancelled meeting is hidden from the worklist & cockpit list.
  cancelled_at: string | null
  cancelled_by: string | null
}

export interface QuotationRow {
  id: number
  opportunity_doc_entry: number
  quote_number: string
  version: number
  is_latest: 0 | 1
  customer_card_code: string
  customer_name: string | null
  subtotal: string
  discount_pct: string
  discount_amount: string
  tax_total: string
  grand_total: string
  validity_date: string
  payment_terms: string
  status: "draft" | "sent" | "delivered" | "read" | "accepted" | "rejected" | "expired" | "failed"
  wa_message_id: string | null
  sent_at: string | null
  delivered_at: string | null
  read_at: string | null
  pdf_url: string | null
  sap_doc_entry: number | null
  created_by: string
  // Origin dashboard the quote was created from (migration 052): 'telecaller' | 'sales'.
  source: string | null
  created_at: string
  updated_at: string
}

export interface QuotationLineItemRow {
  id: number
  quotation_id: number
  line_number: number
  item_code: string
  description: string | null
  quantity: number
  unit_price: string
  tax_group: string | null
  tax_amount: string
  line_total: string
}

export interface QuotationDetailRow extends QuotationRow {
  lineItems: QuotationLineItemRow[]
}

export interface QuotationVersionRow {
  id: number
  quote_number: string
  version: number
  is_latest: 0 | 1
  subtotal: string
  discount_pct: string
  discount_amount: string
  tax_total: string
  grand_total: string
  status: string
  created_by: string
  created_at: string
}

export interface SapItemRow {
  itemCode: string
  itemName: string
  price: number
  stock: number
}

export interface FollowUpTaskRow {
  id: number
  opportunity_doc_entry: number
  quotation_id: number | null
  task_number: number
  due_at: string
  status: "pending" | "completed" | "overdue" | "cancelled"
  objection_type: string | null
  next_action_date: string | null
  notes: string | null
  assigned_to: string
  completed_at: string | null
  completed_by: string | null
  created_at: string
  // joined fields
  quote_number?: string
  grand_total?: string
  customer_name?: string
  equipment_interest?: string
}

export interface DiscountApprovalRow {
  id: number
  quotation_id: number
  discount_pct: string
  threshold_pct: string
  status: "pending" | "approved" | "rejected"
  requested_by: string
  requested_at: string
  reviewed_by: string | null
  reviewed_at: string | null
  review_notes: string | null
  // joined fields
  quote_number?: string
  grand_total?: string
  customer_name?: string
  opportunity_doc_entry?: number
}

export interface ApprovalStatusResponse {
  quotationId: number
  discountPct: number
  thresholdPct: number
  needsApproval: boolean
  approval: DiscountApprovalRow | null
  canSend: boolean
}

export interface ClosureRecordRow {
  id: number
  opportunity_doc_entry: number
  outcome: "won" | "lost"
  signed_quote_url: string | null
  advance_payment_proof_url: string | null
  dispatch_date: string | null
  installation_date: string | null
  lost_reason: string | null
  competitor_name: string | null
  price_gap_range: string | null
  reactivation_flag: 0 | 1
  sap_order_doc_entry: number | null
  sap_order_source: "created" | "linked" | null
  sap_order_doc_num: number | null
  closed_by: string
  closed_at: string
}

export interface SapOrderLine {
  itemCode: string
  description: string | null
  quantity: number
  unitPrice: number | null
  lineTotal: number | null
}

export interface SapOrderHeader {
  docEntry: number
  docNum: number
  docDate: string | null
  docDueDate: string | null
  docTotal: number | null
  documentStatus: string | null
  cardName: string | null
}

export interface ClosureOrderContext {
  customer: { cardCode: string | null; cardName: string | null }
  quotation: {
    id: number
    quoteNumber: string
    grandTotal: number
    lines: SapOrderLine[]
  } | null
  existingOrders: SapOrderHeader[]
}

export interface SapOrderLookup {
  order: SapOrderHeader & { cardCode: string | null; lines: SapOrderLine[] }
  leadCardCode: string | null
  cardCodeMatches: boolean
  alreadyLinked: { leadId: number } | null
}

// ─── Sales handover / pipeline ──────────────────────────────────────────
export interface SalesUserRow {
  username: string
  full_name: string | null
  role: "sale_staff" | "coordinator" | "sale_head"
  sales_person_code: number | null
  sap_employee_id: number | null
  territory_label?: string | null
  territory_states?: string[]
  match_tier?: 0 | 1 | 2
  match_reason?: "state_city" | "state" | null
  match_label?: string | null
}

export interface SalesPipelineRow {
  id: number
  customer_name: string | null
  equipment: string | null
  budget_range: string | null
  stage: string
  assigned_to: string
  handoff_from: string | null
  handed_off_at: string | null
}

export interface DashboardAnalytics {
  today: {
    totalCalls: number
    connected: number
    noAnswer: number
    meetings: number
    conversions: number
  }
  weekly: Array<{ day: string; calls: number; connected: number }>
  pipeline: { stages: Record<string, number>; total: number }
  quotations: { total: number; sent: number; read: number; pipelineValue: number }
  closures: { won: number; lost: number }
  sla: { summaryBreaches: number; quoteBreaches: number }
  recentActivity: Array<{
    type: string; result: string; leadName: string; leadId: number; time: string; actor?: string
  }>
  /** Present only for manager / admin roles */
  teamBreakdown?: Array<{
    username: string
    totalLeads: number
    callsToday: number
    connectedToday: number
    meetingsWeek: number
    won: number
    lost: number
  }>
}

// P7.3/P7.4/P7.5 — manager flow-oversight payload (team-wide).
export interface FlowOversightAnalytics {
  dispositions: Array<{ outcome: string; count: number }>
  callbacks: { pending: number; exhausted: number }
  firstContact: { active: number; reached: number; exhausted: number; cancelled: number }
  inbound: {
    byIntent: { stop: number; meeting: number; zoom: number; vague: number }
    total: number
    matched: number
    unmatched: number
  }
  endStates: { archived: number; dormant: number; requalPending: number; optedOut: number; totalLeads: number }
  nudges: { pending: number; overdue: number }
  drip: { active: number; parked: number }
  unmatchedInbound: Array<{ id: number; fromPhone: string; body: string | null; intent: string | null; receivedAt: string }>
  engine: {
    drip: { ranAt: string; processed: number; sent: number; parked: number; staleMinutes: number | null } | null
    reconciliation: { ranAt: string; orphans: number; staleMinutes: number | null } | null
  }
}

// P7.1 — on-demand orphan reconciliation report.
export interface ReconciliationReport {
  count: number
  orphans: Array<{ id: number; name: string; assignedTo: string | null; stage: string; updatedAt: string }>
}

export interface NotificationRow {
  id: number
  recipient: string
  type: string
  title: string
  body: string | null
  link: string | null
  is_read: 0 | 1
  created_at: string
}

export interface ScoreBreakdownRow {
  score_date: string
  cri: number
  cri_base: number
  flag_bonus: number
  q: number; r: number; v: number; m: number; n: number
  penalty: number
  penalty_reasons: string[]
  gear: number
  competitive_risk: boolean
  capacity_held: boolean
  flagged: boolean
  reasons: string[]
  model_version: string
  computed_at: string
}

export interface ScoreHistory {
  weights: { Q: number; R: number; V: number; M: number; N: number }
  flagBonus: number
  history: ScoreBreakdownRow[]
}

export interface LeadDetail {
  extension: LeadExtensionRow
  attempts: AttemptRow[]
  pastAttempts?: AttemptRow[]
  drip: DripStateRow | null
  meetings: MeetingRow[]
  whatsapp: Array<{
    id: number
    template_name: string
    message_type: "recovery" | "drip" | "manual" | "quotation" | "meeting" | "sales_nudge" | "marketing" | "dispatch" | "service"
    sent_by?: string | null
    sent_at: string
    delivered_at?: string | null
    read_at?: string | null
    whatsapp_message_id: string | null
    // Manual replies carry their free text here ({ text, sentBy }); template sends are null.
    payload?: { text?: string; sentBy?: string | null } | string | null
  }>
  quotations: QuotationRow[]
  // P6.6 — classified inbound WhatsApp replies (newest first). P6.7 — first-contact state.
  inbound?: Array<{ id: number; intent: "stop" | "meeting" | "zoom" | "vague"; body: string; received_at: string; from_sales?: 0 | 1 | boolean; msg_type?: string | null; media_id?: string | null; media_mime?: string | null }>
  firstContact?: { current_touch_index: number; call_attempts_used: number; status: string } | null
  // Coordinator/sales-rep updates shown in the call log's Sales tab (newest first).
  // follow_up_at/follow_up_note = a display-only "next follow-up" reminder (no scheduled task).
  sales_updates?: Array<{
    id: number
    event: string | null
    notes: string | null
    amount?: number | null
    logged_by: string | null
    source: string
    logged_at?: string | null
    follow_up_at?: string | null
    follow_up_note?: string | null
  }>
  // Amendment 2 (decision #1): stage + predicted_closing_date on `extension` are read
  // LIVE from SAP. `sapLive` is false when that read failed and the values shown are the
  // MySQL last-known cache (decision #6) — the UI surfaces a "cached" indicator.
  sapLive?: boolean
  // Real drip send log: the actual whatsapp_messages row per touch index (message_type='drip').
  // Lets the Drip tab show TRUE send dates instead of a nominal back-projection. Absent when
  // the backend predates this field (the tab then omits per-touch dates rather than faking them).
  dripSends?: Array<{ index: number; sentAt: string; template: string }>
  // Past completed drip rounds (re-qualified "second round" leads) — one entry per completed
  // cycle, oldest first. Powers the per-round tabs; the current/active round is not in here.
  // `sends` can be empty for a same-track re-run (its per-message rows weren't re-logged).
  dripRounds?: Array<{
    round: number
    track: string
    endIndex: number
    startedAt: string | null
    endedAt: string | null
    sends: Array<{ index: number; sentAt: string; template: string }>
    calls: Array<{ index: number; at: string; done: boolean }>
  }>
  // The current round's anchor/engaged date — fills the "Day 0" anchor touch (skipped for
  // engaged leads, so it has no send of its own).
  dripRoundStartedAt?: string | null
  // Drip CALL touch dates for the current round (from call_nudges) — calls aren't in
  // whatsapp_messages, so this fills the dates on call stages (check-in / closing calls).
  dripCallDates?: Array<{ index: number; at: string; done: boolean }>
  // The track the lead actually ENTERED the drip on (earliest send), for the Journey's
  // "Entered drip · <track>" label — the current drip track can be a later promoted one.
  dripEntryTrack?: string | null
  // Drip track switches by predicted closing date (engaged call, qualification,
  // daily run, backfill), oldest first.
  dripRetracks?: DripRetrackLogEntry[]
  dripTrackJoined?: DripTrackJoined | null
}

export interface PipelineRow extends ReplyRowFields {
  id: number
  equipment: string | null
  source: string | null
  budget_range: string | null
  stage: string
  first_call_route: string
  assigned_to: string
  phone_verified: 0 | 1
  flagged: 0 | 1
  customer_name: string | null
  phone: string | null
  city: string | null
  state?: string | null
  created_at: string
  updated_at: string
  predicted_closing_date?: string | null
  failed_attempts: number
  last_attempt_time: string | null
  last_outcome?: CallOutcome | null
  last_outcome_at?: string | null
  last_outcome_by?: string | null
  // 1 when the lead's route is a meeting (physical/online) but no meeting is booked yet —
  // drives the "Meeting pending" list badge so an engaged lead can't be forgotten.
  meeting_pending?: 0 | 1 | boolean
  // The lead's active drip track (null when not on a running drip) — powers the
  // Active-tab drip-track filter.
  drip_track?: "1_month" | "3_month" | "6_plus_month" | null
  // Drip detail (present only when the lead is on an active 1/3/6-month drip) — lets the
  // merged Active row render the same progress / next / projection block as the old Nurturing tab.
  drip_index?: number | null
  drip_started_at?: string | null
  drip_next_at?: string | null
  drip_last_engagement?: string | null
  drip_next_channel?: "call" | "whatsapp" | null
  drip_next_label?: string | null
  drip_last_channel?: "call" | "whatsapp" | null
  drip_last_label?: string | null
  projection?: DripProjectionPayload | null
  // Close-Readiness Index — latest persisted daily score (0..100), null until first scored.
  cri?: number | null
  // 1 when the lead has finished a drip and is being re-worked (re-qualification) — i.e. a
  // "second round" lead. Powers the Second-round filter so it isn't shown as a stale 1-Month.
  requalify_pending?: 0 | 1 | boolean
}

export interface NoResponseRow extends ReplyRowFields {
  id: number
  equipment: string | null
  customer_name: string | null
  phone: string | null
  attempts: number
  last_attempt: string
}

export interface DripQueueRow extends ReplyRowFields {
  id: number
  track: "1_month" | "3_month" | "6_plus_month" | "24_month"
  messages_sent: number
  started_at: string | null
  next_message_at: string | null
  last_engagement: string | null
  equipment: string | null
  customer_name: string | null
  phone: string | null
  city?: string | null
  state?: string | null
  drip_next_channel?: "call" | "whatsapp" | null
  drip_next_label?: string | null
  drip_last_channel?: "call" | "whatsapp" | null
  drip_last_label?: string | null
  // Issue 4 — projected completion + current stage for the queue row.
  projection?: DripProjectionPayload | null
}

export interface IdleRow extends ReplyRowFields {
  id: number
  equipment: string | null
  customer_name: string | null
  phone: string | null
  idle_days: number
  last_activity: string
  // The lead's currently-running drip track (null when it isn't on an active drip) —
  // pre-selects the track picker on the "Add to Drip" button.
  drip_track?: "1_month" | "3_month" | "6_plus_month" | null
}

export interface DormantRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  dormant_days: number
  reason: string | null
  // The lead's drip track (1_month/3_month/6_plus_month) when it was archived after a
  // completed drip — powers the Archived reason chips' 1/3/6-month sub-filter. Null otherwise.
  drip_track?: "1_month" | "3_month" | "6_plus_month" | null
}

// Drip-completed leads awaiting manager/admin approval before they land in Archived.
export interface DripCompletedRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  state: string | null
  reason: string | null
  completed_days: number
  completed_at?: string | null
  auto_reject_at?: string | null
  drip_track?: "1_month" | "3_month" | "6_plus_month" | null
}

export interface LostRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  city: string | null
  state: string | null
  lost_days: number
  reason: string | null
  lost_reason: string | null
  handed_off_at: string | null
  sales_person: string | null
  meeting_count: number | null
  last_meeting_at: string | null
}

// Live SAP status for a lost lead — does SAP agree the opportunity is Lost?
export type LostSapStatus = "lost" | "won" | "open" | "not_found"
export interface LostSapCheckEntry {
  sapStatus: LostSapStatus
  sapStatusRaw: string | null
  sapSalesPerson: number | null
}
export type LostSapCheckMap = Record<string, LostSapCheckEntry>

// Close Today — an agent-generated pick from the latest run of the Close Today analysis.
export interface SuggestionRow extends ReplyRowFields {
  suggestion_id: number
  id: number
  priority: "hot" | "at_risk"
  readiness: number | null
  urgency: number | null
  why_hot: string | null
  why_closeable: string | null
  closing_lever: string | null
  risk_if_delayed: string | null
  evidence: string | null
  suggested_action: string | null
  confidence: "high" | "medium" | null
  status: "new" | "acted" | "dismissed"
  rank_order: number | null
  run_at: string
  // Overlap flags — this pick also has a scheduled call / meeting due today.
  call_due_today?: 0 | 1 | boolean
  meeting_due_today?: 0 | 1 | boolean
  customer_name: string | null
  phone: string | null
  city: string | null
  state: string | null
  equipment: string | null
  assigned_to: string | null
  last_outcome?: CallOutcome | null
  last_outcome_at?: string | null
  last_outcome_by?: string | null
}

export interface WonRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  won_days: number
  won_at: string | null
  installation_date: string | null
  won_by: string | null
}

export interface WonOrderDetail {
  id: string
  orderNumber: string | null
  amount: number | null
  postingDate: string | null
  salesEmployee: string | null
  customerName: string | null
}

export interface OrderLine {
  itemCode: string
  description: string | null
  quantity: number | null
  unitPrice: number | null
  lineTotal: number | null
}

export interface OrderLinesData {
  docNum: number
  docTotal: number | null
  docDate: string | null
  cardName: string | null
  lines: OrderLine[]
}

export interface LeadSapOrder {
  orderNumber: string
  amount: number | null
  postingDate: string | null
  salesEmployee: string | null
  customerName: string | null
}

export interface RepliesDueRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  city: string | null
  state: string | null
  stage: string | null
  last_outcome: string | null
  last_outcome_at: string | null
  last_outcome_by: string | null
  cri?: number | null
}

// Segment queues now carry the same identity as the Active pipeline so every
// pipeline-hub segment renders the canonical LeadQueueRow.
export interface ReactivationRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  handed_back_at: string
  handed_back_by: string
  reason: string
  drip_track: string | null
  drip_message_index: number | null
  drip_next_at: string | null
}
export interface SixMonthRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  source: string | null
  timeline: string
  reactivate_by: string | null
  reason: string | null
  retouch?: number | boolean
}
export interface RequalificationRow extends ReplyRowFields {
  id: number
  customer_name: string | null
  phone: string | null
  equipment: string | null
  reason: string
  requalify_at: string
  timeline: string | null
}

// P6.8 — Calls-Due worklist row (over call_nudges, with enriched phone).
export interface CallNudgeRow extends ReplyRowFields {
  id: number
  reason: "first_contact" | "callback" | "drip_anchor" | "requalification" | "post_meeting"
  scheduled_at: string
  slot: string | null
  status: string
  assigned_to: string
  equipment: string | null
  customer_name?: string | null
  phone: string
  city?: string | null
  state?: string | null
  whatsapp_number?: string | null
  last_outcome?: CallOutcome | null
  last_outcome_at?: string | null
  last_outcome_by?: string | null
  requalify_attempts?: number
  drip_cycles?: number
  // Post-meeting follow-up only — the rep to also call + their latest reported update.
  sales_name?: string | null
  sales_phone?: string | null
  sales_update?: {
    event: string | null
    notes: string | null
    logged_by: string | null
    source: string
    at: string
  } | null
  cri?: number | null
}

// Meetings-Due worklist row (over meeting_records, enriched identity).
export interface MeetingDueRow {
  meeting_id: number
  id: number
  meeting_type: "zoom" | "physical"
  meeting_at: string
  location: string | null
  assigned_salesperson: string | null
  zoom_join_url: string | null
  duration_minutes: number | null
  meeting_summary_url: string | null
  stage: string
  equipment: string | null
  customer_name: string | null
  phone: string | null
  flagged?: 0 | 1 | boolean
  cri?: number | null
}

// Upcoming calls (future-dated, beyond today). Two parts: real scheduled call_nudges
// (callbacks etc.) and the projected forward drip-call timeline per active drip lead.
export interface ScheduledCallRow {
  id: number
  reason: "callback" | "first_contact" | "requalification" | "drip_anchor"
  scheduled_at: string
  customer_name: string | null
  phone: string
  whatsapp_number: string | null
  equipment: string | null
  last_outcome?: CallOutcome | null
  last_outcome_at?: string | null
}
export interface DripCallRow {
  id: number
  customer_name: string | null
  phone: string
  whatsapp_number: string | null
  equipment: string | null
  track: "1_month" | "3_month" | "6_plus_month"
  messages_sent: number
  last_outcome?: CallOutcome | null
  last_outcome_at?: string | null
  calls: {
    at: string
    label: string
    drip_day: number | null
    touch_index: number
  }[]
}
export interface UpcomingCallsResponse {
  scheduled: ScheduledCallRow[]
  drip: DripCallRow[]
}

export interface QueueCountsResponse {
  // Close Today — live agent picks from the latest run.
  closeToday: number
  pipeline: number
  drip: number
  dormant: number
  dripCompleted: number
  noResponse: number
  idle: number
  reactivation: number
  sixMonth: number
  // P7.6
  archived: number
  requalification: number
  lost: number
  won: number
  callsDue: number
  // WhatsApp awaiting-reply badges — leads (in each surface) whose customer replied
  // and the rep hasn't replied back yet. Replace the raw queue-size badges on the nav.
  callsDueAwaitingReply: number
  pipelineAwaitingReply: number
  repliesDue: number
  reTouch: number
  // Amendment 2 (Theme 6) — brand-new leads with zero activity past 24h.
  neglected: number
}

export interface AttemptResponse {
  attemptNumber: number
  triggerRecovery: boolean
  route?: string // present when ROUTE_OUTCOMES=true (Phase 6 dispatcher)
  predictedClosingDate?: string
  // How the stored date was sourced after this log (auto_track / manual / drip_confirmed),
  // or null when nothing was written (e.g. a stronger source already held the date).
  predictedCloseSource?: "auto_track" | "manual" | "drip_confirmed" | null
  predictedCloseSynced?: boolean // did the SAP PredictedClosingDate push succeed
  // Present when this call's date moved the lead to another drip track.
  retrack?: DripRetrack | null
  // Live SAP Conversation-Activity push result (null for non-call rows).
  sapActivity?: {
    synced: boolean
    skipped?: boolean
    activityCode?: number | null
    error?: string
  } | null
}

// ─── Mutations ──────────────────────────────────────────────────────────
export const leadsApi = {
  create: (values: LeadIntakeValues) =>
    unwrap(api.post<Envelope<CreateLeadResponse>>(endpoints.leads, values)),

  // Merged daily entry: create the lead AND record the first call response in one
  // call — the backend routes it (drip / meeting / callback / archive) atomically.
  quickCreate: (input: QuickLeadInput) =>
    unwrap(api.post<Envelope<CreateLeadResponse>>(endpoints.leads, input)),

  // Bulk Excel upload → staging queue (no lead/attempt created here).
  uploadIntake: (file: File) => {
    const fd = new FormData()
    fd.append("file", file)
    return unwrap(api.post<Envelope<IntakeUploadResult>>(endpoints.intakeUpload, fd))
  },
  getIntakeQueue: (params?: { from?: string; to?: string; status?: "pending" | "discarded" }) => {
    const qs = new URLSearchParams()
    if (params?.from) qs.set("from", params.from)
    if (params?.to) qs.set("to", params.to)
    if (params?.status) qs.set("status", params.status)
    const q = qs.toString()
    return unwrap(
      api.get<Envelope<{ count: number; rows: IntakeRow[] }>>(`${endpoints.intakeList}${q ? `?${q}` : ""}`),
    )
  },
  discardIntake: (id: number | string) =>
    unwrap(api.post<Envelope<{ discarded: number }>>(endpoints.intakeDiscard(String(id)), {})),
  restoreIntake: (id: number | string) =>
    unwrap(api.post<Envelope<{ restored: number }>>(endpoints.intakeRestore(String(id)), {})),
  getSheetSyncStatus: () =>
    unwrap(api.get<Envelope<SheetSyncStatus>>(endpoints.intakeSheetStatus)),
  syncSheet: () =>
    unwrap(api.post<Envelope<SheetSyncResult>>(endpoints.intakeSheetSync, {})),

  detail: (id: number | string) =>
    unwrap(api.get<Envelope<LeadDetail>>(endpoints.leadDetail(String(id)))),

  /** Server-built Journey ({ steps, summary, meta }); throws on 404/500 so callers can fall back. */
  journey: (id: number | string) =>
    unwrap(api.get<Envelope<ServerJourney>>(endpoints.leadJourney(String(id)))),

  scoreHistory: (id: number | string) =>
    unwrap(api.get<Envelope<ScoreHistory>>(endpoints.leadScoreHistory(String(id)))),

  logAttempt: (
    id: number | string,
    body: {
      outcome: CallOutcome
      notes?: string
      attempt_type?: "call" | "retry_call"
      // Predicted close (YYYY-MM-DD) — pushed to SAP. Amendment 2 (Theme 4): optional;
      // not-interested outcomes may omit it (the server no longer forces a date there).
      predicted_closing_date?: string
      // Provenance of the date the rep submitted: 'manual' = they overrode the auto value;
      // 'auto_track' = they confirmed the projection. Server upgrades to 'drip_confirmed'
      // for an engaged call after a customer reply, and precedence-guards the write.
      predicted_close_source?: "manual" | "auto_track"
      // Phase 6 routing inputs (honored when ROUTE_OUTCOMES=true; additive, ignored otherwise)
      ready_now?: boolean
      not_interested_reason?: "genuine_no" | "timing_budget" | "already_purchased"
      bought_from_us?: boolean
      callback_at?: string
      interest_level?: string
    },
  ) => unwrap(api.post<Envelope<AttemptResponse>>(endpoints.leadAttempt(String(id)), body)),

  editAttempt: (
    id: number | string,
    attemptId: number | string,
    body: { outcome: CallOutcome; notes?: string },
  ) =>
    unwrap(
      api.patch<Envelope<{ id: number; outcome: CallOutcome; notes: string | null }>>(
        endpoints.leadAttemptEdit(String(id), String(attemptId)),
        body,
      ),
    ),

  // Amendment 2 — full-field lead edit (PATCH). Sends only changed fields; backend
  // writes MySQL + SAP BusinessPartner (awaited) and reports sapSynced.
  update: (id: number | string, body: Partial<LeadEditValues>) =>
    unwrap(
      api.patch<Envelope<{ opportunityDocEntry: number; phoneReset: boolean; sapSynced: boolean; sapReason?: string }>>(
        endpoints.leadUpdate(String(id)),
        body,
      ),
    ),

  // Toggle the telecaller "flagged" state on a pipeline lead. Uses the same
  // PATCH /leads/:id endpoint — only the `flagged` field is sent.
  flag: (id: number | string, flagged: boolean) =>
    unwrap(
      api.patch<Envelope<{ opportunityDocEntry: number; phoneReset: boolean; sapSynced: boolean }>>(
        endpoints.leadUpdate(String(id)),
        { flagged },
      ),
    ),

  // Amendment 2 — single qualification bar. Backend commits the MySQL capture and
  // reports `sapSynced` for the awaited SAP write (predicted close + competitors + stage).
  qualify: (id: number | string, values: QualificationValues) =>
    unwrap(
      api.put<Envelope<{
        opportunityDocEntry: number
        stage: string
        route: string
        predictedClosingDate: string
        wasRequalification: boolean
        retrack?: DripRetrack | null
        sapSynced: boolean
        sapReason?: string
      }>>(
        endpoints.leadQualify(String(id)),
        values,
      ),
    ),

  /**
   * Zoom meeting carries an optional file upload (paymentProof), so we use
   * multipart/form-data. Fields the backend reads: meeting_at, layout_shared,
   * design_fee_discussed, design_fee_paid, design_fee_declined, notes,
   * paymentProof (file).
   */
  zoomMeeting: (id: number | string, values: ZoomMeetingValues) => {
    const fd = new FormData()
    fd.append("meeting_at", values.meetingAt)
    fd.append("customer_email", values.customerEmail)
    fd.append("layout_shared", values.layoutShared === "yes" ? "true" : "false")
    // Any of the 3 enum values means the fee topic was discussed; the
    // schema enforces a non-empty value at submit time, so this is always true.
    fd.append("design_fee_discussed", "true")
    fd.append("design_fee_paid", values.designFeeStatus === "paid" ? "true" : "false")
    fd.append("design_fee_declined", values.designFeeStatus === "declined" ? "true" : "false")
    if (values.durationMinutes) fd.append("duration_minutes", String(values.durationMinutes))
    if (values.notes) fd.append("notes", values.notes)
    if (values.extraEmails) fd.append("extra_emails", values.extraEmails)
    if (values.paymentProof) fd.append("paymentProof", values.paymentProof)
    return unwrap(
      api.post<
        Envelope<{
          meetingId: number
          paymentProofUrl: string | null
          stage: string | null
          stageChanged: boolean
          zoomCreated: boolean
          zoomJoinUrl: string | null
          zoomStartUrl: string | null
          zoomPasscode: string | null
          meetingWhatsApp: MeetingWhatsAppResult
        }>
      >(endpoints.leadZoomMeeting(String(id)), fd),
    )
  },

  physicalMeeting: (id: number | string, values: PhysicalMeetingValues) =>
    unwrap(
      api.post<
        Envelope<{ meetingId: number; assignedSalesperson: string; sapSynced: boolean; event: string; meetingWhatsApp: MeetingWhatsAppResult }>
      >(endpoints.leadPhysicalMeeting(String(id)), {
        meetingAt: values.meetingAt,
        location: values.location,
        // Amendment 2 — named sales employee + reconfirmed address fire the handover.
        salesUsername: values.salesUsername,
        address: values.address,
        extraEmails: values.extraEmails || undefined,
      }),
    ),

  // Amendment 2 (Theme 8) — edit the Zoom call-log outcome post-meeting (no stage re-trigger).
  updateZoomOutcome: (
    meetingId: number | string,
    body: { outcome_notes?: string; design_fee_discussed?: boolean; design_fee_paid?: boolean; design_fee_declined?: boolean },
  ) => unwrap(api.put<Envelope<{ meetingId: number }>>(endpoints.meetingZoomOutcome(String(meetingId)), body)),

  // Resend the meeting invite (email + WhatsApp) for an existing Zoom meeting — same time,
  // same join link.
  resendMeeting: (meetingId: number | string) =>
    unwrap(
      api.post<Envelope<{ meetingId: number; joinUrl: string | null; meetingWhatsApp: MeetingWhatsAppResult }>>(
        endpoints.meetingResend(String(meetingId)),
        {},
      ),
    ),

  // Item 10c — upload a custom PDF brochure and send it to the customer as a WhatsApp document.
  sendBrochure: (id: number | string, file: File) => {
    const fd = new FormData()
    fd.append("brochure", file)
    return unwrap(
      api.post<Envelope<{ dryRun: boolean; messageId: string | null; url: string }>>(
        `/leads/${id}/send-brochure`,
        fd,
      ),
    )
  },

  // Reschedule an existing Zoom meeting to a new time — keeps the same join link and
  // re-sends the invite (email + WhatsApp) with the new time.
  rescheduleMeeting: (
    meetingId: number | string,
    body: { meeting_at: string; duration_minutes?: number; notes?: string },
  ) =>
    unwrap(
      api.patch<
        Envelope<{
          meetingId: number
          meetingAt: string
          zoomUpdated: boolean
          joinUrl: string | null
          meetingWhatsApp: MeetingWhatsAppResult
        }>
      >(endpoints.meetingReschedule(String(meetingId)), body),
    ),

  // Soft-cancel a booked meeting (migration 060) — removes it from the meetings-due
  // worklist and the cockpit scheduled-meetings list. Reversible (clears cancelled_at).
  cancelMeeting: (meetingId: number | string) =>
    unwrap(
      api.patch<Envelope<{ meetingId: number; meetingType: "zoom" | "physical" }>>(
        endpoints.meetingCancel(String(meetingId)),
        {},
      ),
    ),

  // Amendment 2 (Theme 8) — send the ₹5,000 designer-fee payment link (stubbed seam).
  sendDesignerFeeLink: (meetingId: number | string) =>
    unwrap(
      api.post<Envelope<{
        meetingId: number; amount: number; url: string | null; ref: string | null; provider: string; enabled: boolean
        // Best-effort WhatsApp delivery result — ok:false means the rep should copy the URL and send manually.
        whatsapp?: { ok: boolean; via?: string; messageId?: string | null; dryRun?: boolean; reason?: string }
      }>>(
        endpoints.meetingDesignFeeLink(String(meetingId)),
        {},
      ),
    ),

  recoveryWhatsapp: (
    id: number | string,
    body: { phone: string; dentistName?: string; telecallerName?: string; equipmentInterest?: string },
  ) =>
    unwrap(
      api.post<Envelope<{ messageId: string | null; dryRun: boolean }>>(
        endpoints.leadRecoveryWhatsapp(String(id)),
        body,
      ),
    ),

  // P6.5 — correct a wrong number; backend re-seeds first contact on the new number.
  recoverNumber: (
    id: number | string,
    body: { phone: string; whatsappNumber?: string },
  ) =>
    unwrap(
      api.post<Envelope<{ opportunityDocEntry: number }>>(
        endpoints.leadRecoverNumber(String(id)),
        body,
      ),
    ),

  // P6.14 — manual classifier override: correct the intent of an inbound reply.
  reclassifyInbound: (
    id: number | string,
    body: { inboundId: number; intent: "stop" | "meeting" | "zoom" | "vague" },
  ) =>
    unwrap(
      api.post<Envelope<{ intent: string; unchanged?: boolean }>>(
        endpoints.leadReclassify(String(id)),
        body,
      ),
    ),

  enterDrip: (
    id: number | string,
    body: { timelineBucket?: string; track?: "1_month" | "3_month" | "6_plus_month" },
  ) =>
    unwrap(
      api.post<Envelope<{ opportunityDocEntry: number; track: string; projection: DripProjectionPayload | null }>>(
        endpoints.dripEnter(String(id)),
        body,
      ),
    ),

  // Issue 3 — mark a lead's inbound replies as read (clears the "Replied" badge).
  ackReplies: (id: number | string) =>
    unwrap(
      api.post<Envelope<{ acknowledged: number }>>(endpoints.leadAckReplies(String(id))),
    ),

  // Two-way reply — send a free-text WhatsApp message to the customer. Rejected with a
  // 409 (code WINDOW_CLOSED) outside the 24h customer-care window.
  sendReply: (id: number | string, body: { text: string }) =>
    unwrap(
      api.post<Envelope<{ messageId: string | null; dryRun: boolean; text: string }>>(
        endpoints.leadSendReply(String(id)),
        body,
      ),
    ),

  sendSalesReply: (id: number | string, body: { text: string }) =>
    unwrap(
      api.post<Envelope<{ messageId: string | null; dryRun: boolean; text: string }>>(
        endpoints.leadSendSalesReply(String(id)),
        body,
      ),
    ),

  exitDrip: (id: number | string, body: { reason: string; status?: string }) =>
    unwrap(
      api.post<Envelope<{ opportunityDocEntry: number; status: string; reason: string }>>(
        endpoints.dripExit(String(id)),
        body,
      ),
    ),

  updateTimeline: (id: number | string, body: { stage: string }) =>
    unwrap(
      api.put<Envelope<{ opportunityDocEntry: number; stage: string }>>(
        endpoints.leadTimeline(String(id)),
        body,
      ),
    ),

  verifyPhone: (id: number | string) =>
    unwrap(
      api.put<Envelope<{ opportunityDocEntry: number }>>(
        endpoints.leadVerifyPhone(String(id)),
      ),
    ),

  handBack: (id: number | string, body: { reason: string }) =>
    unwrap(
      api.post<Envelope<{ opportunityDocEntry: number }>>(
        endpoints.leadHandBack(String(id)),
        body,
      ),
    ),

  // One-button revive: un-archive a filed lead back to No Response + flag re-qualification.
  unarchiveToNoResponse: (id: number | string) =>
    unwrap(
      api.post<Envelope<{ opportunityDocEntry: number }>>(
        endpoints.leadUnarchiveNoResponse(String(id)),
        {},
      ),
    ),

  // DND — remove the "do not call" label (anyone may). Past DND call logs stay as history.
  clearDnd: (id: number | string) =>
    unwrap(
      api.post<Envelope<{ id: number; call_dnd: false; clearedBy: string }>>(
        endpoints.leadClearDnd(String(id)),
        {},
      ),
    ),

  // Re-claim a handed-back lead: resumes its drip exactly where it left off.
  assumeOwnership: (id: number | string) =>
    unwrap(
      api.post<Envelope<{ opportunityDocEntry: number; resumedDrip: { track: string; messageIndex: number } | null }>>(
        endpoints.leadAssumeOwnership(String(id)),
        {},
      ),
    ),

  // Post-meeting follow-up — record the sales rep's response when the telecaller had to
  // call them (the rep's side is otherwise reported via the sales app / their WhatsApp).
  addSalesUpdate: (
    id: number | string,
    body: { notes: string; event?: string; amount?: number; follow_up_at?: string; follow_up_note?: string; sap_stage_key?: number },
  ) =>
    unwrap(
      api.post<Envelope<{ success: true }>>(endpoints.leadSalesUpdate(String(id)), body),
    ),

  // ─── Meeting SLAs ────────────────────────────────────────────────────
  uploadMeetingSummary: (meetingId: number | string, file: File) => {
    const fd = new FormData()
    fd.append("meetingSummary", file)
    return unwrap(
      api.put<Envelope<{ meetingId: number; summaryUrl: string; withinSla: boolean; hoursElapsed: number }>>(
        endpoints.meetingSummaryUpload(String(meetingId)),
        fd,
      ),
    )
  },

  getMeetingSlaStatus: (meetingId: number | string) =>
    unwrap(
      api.get<Envelope<{
        meetingId: number
        meetingType: string
        meetingAt: string
        hoursElapsed: number
        summary: { uploaded: boolean; url: string | null; uploadedAt: string | null; deadline: string; breached: boolean; remainingMs: number }
        quotation: { created: boolean; quotationId: number | null; deadline: string; breached: boolean; remainingMs: number }
        decisionTimelineConfirmed: boolean
      }>>(endpoints.meetingSlaStatus(String(meetingId))),
    ),

  confirmDecisionTimeline: (meetingId: number | string) =>
    unwrap(
      api.put<Envelope<{ meetingId: number }>>(
        endpoints.meetingConfirmTimeline(String(meetingId)),
      ),
    ),

  // ─── Quotations ─────────────────────────────────────────────────────
  createQuotation: (values: QuotationValues) =>
    unwrap(
      api.post<Envelope<{ quotationId: number; quoteNumber: string; version: number; grandTotal: number }>>(
        endpoints.quotations,
        values,
      ),
    ),

  getQuotation: (id: number | string) =>
    unwrap(api.get<Envelope<QuotationDetailRow>>(endpoints.quotationDetail(String(id)))),

  updateQuotation: (id: number | string, values: Partial<QuotationValues>) =>
    unwrap(
      api.put<Envelope<{ quotationId: number; previousId: number; quoteNumber: string; version: number; grandTotal: number }>>(
        endpoints.quotationDetail(String(id)),
        values,
      ),
    ),

  getLeadQuotations: (leadId: number | string) =>
    unwrap(api.get<Envelope<QuotationRow[]>>(endpoints.leadQuotations(String(leadId)))),

  getQuotationVersions: (id: number | string) =>
    unwrap(api.get<Envelope<QuotationVersionRow[]>>(endpoints.quotationVersions(String(id)))),

  syncQuotationToSap: (id: number | string) =>
    unwrap(
      api.post<Envelope<{ quotationId: number; sapDocEntry: number }>>(
        endpoints.quotationSyncSap(String(id)),
      ),
    ),

  // ─── SAP Items ──────────────────────────────────────────────────────
  // ─── Quotation Delivery (Phase 5) ───────────────────────────────
  previewQuotationPdf: (id: number | string) =>
    unwrap(api.get<Envelope<{ pdfUrl: string }>>(endpoints.quotationPreviewPdf(String(id)))),

  sendQuotationWhatsapp: (id: number | string, body: { phone: string; customerName?: string }) =>
    unwrap(
      api.post<Envelope<{
        quotationId: number; messageId: string | null; dryRun: boolean;
        pdfUrl: string
      }>>(endpoints.quotationSendWhatsapp(String(id)), body),
    ),

  retryQuotationSend: (id: number | string, body: { phone: string; customerName?: string }) =>
    unwrap(
      api.post<Envelope<{
        quotationId: number; messageId: string | null; dryRun: boolean; pdfUrl: string
      }>>(endpoints.quotationRetrySend(String(id)), body),
    ),

  // ─── Follow-Ups (Phase 5) ─────────────────────────────────────
  getLeadFollowUps: (leadId: number | string) =>
    unwrap(api.get<Envelope<FollowUpTaskRow[]>>(endpoints.leadFollowUps(String(leadId)))),

  getPendingFollowUps: () =>
    unwrap(api.get<Envelope<FollowUpTaskRow[]>>(endpoints.pendingFollowUps)),

  completeFollowUp: (id: number | string, body: {
    objectionType: string; nextActionDate: string; notes?: string
  }) =>
    unwrap(
      api.put<Envelope<{ taskId: number; objectionType: string; nextActionDate: string }>>(
        endpoints.completeFollowUp(String(id)),
        body,
      ),
    ),

  // ─── Discount Approvals (Phase 6) ───────────────────────────────
  getDiscountLimit: () =>
    unwrap(api.get<Envelope<{ thresholdPct: number }>>(endpoints.discountLimit)),

  getApprovalStatus: (id: number | string) =>
    unwrap(api.get<Envelope<ApprovalStatusResponse>>(endpoints.approvalStatus(String(id)))),

  requestApproval: (id: number | string) =>
    unwrap(
      api.post<Envelope<{ approvalId: number; discountPct: number; thresholdPct: number }>>(
        endpoints.requestApproval(String(id)),
      ),
    ),

  approveDiscount: (id: number | string, body?: { notes?: string }) =>
    unwrap(
      api.put<Envelope<{ approvalId: number; quotationId: number }>>(
        endpoints.approveDiscount(String(id)),
        body,
      ),
    ),

  rejectDiscount: (id: number | string, body?: { notes?: string }) =>
    unwrap(
      api.put<Envelope<{ approvalId: number; quotationId: number }>>(
        endpoints.rejectDiscount(String(id)),
        body,
      ),
    ),

  getPendingApprovals: () =>
    unwrap(api.get<Envelope<DiscountApprovalRow[]>>(endpoints.pendingApprovals)),

  // ─── Closure (Phase 6) ────────────────────────────────────────
  closeLead: (id: number | string, formData: FormData) =>
    unwrap(
      api.put<Envelope<{
        opportunityDocEntry: number; outcome: string; orderMode?: "link" | "create";
        sapOrderDocEntry?: number; sapOrderDocNum?: number; stage?: string; reactivationFlag?: boolean
      }>>(endpoints.closeLead(String(id)), formData),
    ),

  markWon: (id: number | string, body?: { salesUsername?: string }) =>
    unwrap(api.post<Envelope<{ opportunityDocEntry: number; outcome: string }>>(endpoints.leadMarkWon(String(id)), body ?? {})),
  leadSapOrder: (id: number | string) =>
    unwrap(api.get<Envelope<LeadSapOrder | null>>(endpoints.leadSapOrderLookup(String(id)))),

  getClosureRecord: (id: number | string) =>
    unwrap(api.get<Envelope<ClosureRecordRow | null>>(endpoints.closureRecord(String(id)))),

  getClosureOrderContext: (id: number | string) =>
    unwrap(api.get<Envelope<ClosureOrderContext>>(endpoints.closureOrderContext(String(id)))),

  lookupSapOrder: (id: number | string, docNum: number | string) =>
    unwrap(
      api.get<Envelope<SapOrderLookup>>(
        `${endpoints.closureSapOrderLookup(String(id))}?docNum=${encodeURIComponent(String(docNum))}`,
      ),
    ),

  // ─── Sales handover / pipeline ──────────────────────────────────
  handover: (id: number | string, body: { salesUsername: string }) =>
    unwrap(
      api.post<Envelope<{
        opportunityDocEntry: number; assignedTo: string;
        salesPersonCode: number; sapEmployeeId: number; sapSynced: boolean
      }>>(endpoints.handover(String(id)), body),
    ),

  allocateSales: (id: number | string, body: { salesUsername: string }) =>
    unwrap(
      api.post<Envelope<{
        opportunityDocEntry: number; salesPersonName: string; salesPersonCode: number; sapSynced: boolean
      }>>(endpoints.allocateSales(String(id)), body),
    ),

  getSalesUsers: (oppId?: number | string) =>
    unwrap(api.get<Envelope<SalesUserRow[]>>(
      oppId != null && oppId !== ""
        ? `${endpoints.salesUsers}?oppId=${encodeURIComponent(String(oppId))}`
        : endpoints.salesUsers,
    )),

  getSalesPipeline: () =>
    unwrap(api.get<Envelope<SalesPipelineRow[]>>(endpoints.salesPipeline)),

  // ─── SAP Items ──────────────────────────────────────────────────
  getSapItems: (q?: string) =>
    unwrap(
      api.get<Envelope<SapItemRow[]>>(
        q ? `${endpoints.sapItems}?q=${encodeURIComponent(q)}` : endpoints.sapItems,
      ),
    ),

  // ─── Analytics (Phase 7) ────────────────────────────────────────────
  getDashboardAnalytics: () =>
    unwrap(api.get<Envelope<DashboardAnalytics>>(endpoints.dashboardAnalytics)),

  // Manager flow-oversight + on-demand orphan reconciliation (manager/admin only).
  getFlowOversight: () =>
    unwrap(api.get<Envelope<FlowOversightAnalytics>>(endpoints.flowOversight)),

  getReconciliation: () =>
    unwrap(api.get<Envelope<ReconciliationReport>>(endpoints.reconciliationReport)),

  // ─── Notifications (Phase 7) ──────────────────────────────────────
  getNotifications: (limit = 20, offset = 0) =>
    unwrap(api.get<Envelope<NotificationRow[]>>(`${endpoints.notifications}?limit=${limit}&offset=${offset}`)),

  getUnreadNotificationCount: () =>
    unwrap(api.get<Envelope<{ count: number }>>(endpoints.notificationCount)),

  markNotificationRead: (id: number | string) =>
    unwrap(api.put<Envelope<unknown>>(endpoints.markNotificationRead(String(id)))),

  markAllNotificationsRead: () =>
    unwrap(api.put<Envelope<unknown>>(endpoints.markAllNotificationsRead)),

  // ─── Queues ───────────────────────────────────────────────────────────
  queues: {
    pipeline:     (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<PipelineRow[]>>(endpoints.queuePipeline + qs(r, f))),
    noResponse:   (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<NoResponseRow[]>>(endpoints.queueNoResponse + qs(r, f))),
    drip:         (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<DripQueueRow[]>>(endpoints.queueDrip + qs(r, f))),
    idle:         (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<IdleRow[]>>(endpoints.queueIdle + qs(r, f))),
    dormant:      (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<DormantRow[]>>(endpoints.queueDormant + qs(r, f))),
    dripCompleted:(r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<DripCompletedRow[]>>(endpoints.queueDripCompleted + qs(r, f))),
    lost:         (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<LostRow[]>>(endpoints.queueLost + qs(r, f))),
    lostSapCheck: () => unwrap(api.get<Envelope<LostSapCheckMap>>(endpoints.queueLostSapCheck)),
    won:          (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<WonRow[]>>(endpoints.queueWon + qs(r, f))),
    wonOrders:    (r?: DateRange) => unwrap(api.get<Envelope<WonOrderDetail[]>>(endpoints.wonOrders + qs(r))),
    orderLines:   (docNum: string | number) => unwrap(api.get<Envelope<OrderLinesData>>(`${endpoints.orderLines}?docNum=${Number(docNum)}`)),
    repliesDue:   () => unwrap(api.get<Envelope<RepliesDueRow[]>>(endpoints.queueRepliesDue)),
    reactivation: (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<ReactivationRow[]>>(endpoints.queueReactivation + qs(r, f))),
    sixMonth:     (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<SixMonthRow[]>>(endpoints.queueSixMonth + qs(r, f))),
    requalification: (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<RequalificationRow[]>>(endpoints.queueRequalification + qs(r, f))),
    calling:      () => unwrap(api.get<Envelope<CallNudgeRow[]>>(endpoints.queueCalling)),
    dripCalls:    () => unwrap(api.get<Envelope<UpcomingCallsResponse>>(endpoints.queueDripCalls)),
    meetingsDue:  () => unwrap(api.get<Envelope<MeetingDueRow[]>>(endpoints.queueMeetingsDue)),
    suggestions:  () => unwrap(api.get<Envelope<SuggestionRow[]>>(endpoints.queueSuggestions)),
    counts:       (r?: DateRange, f?: QueueFilters) => unwrap(api.get<Envelope<QueueCountsResponse>>(endpoints.queueCounts + qs(r, f))),
  },

  // Close Today — telecaller logs what happened with a pick. This verdict is the signal
  // the next analysis run learns from. `hide` clears a pick with no verdict; `snoozeDays`
  // (for needs_time / no_answer) bars re-suggesting the lead until that many days out.
  logSuggestionOutcome: (
    id: number | string,
    body: {
      outcome?: "won" | "progressing" | "needs_time" | "no_answer" | "dead" | "bad_pick"
      snoozeDays?: number
      note?: string
      hide?: boolean
    },
  ) =>
    unwrap(
      api.patch<Envelope<{ id: number; status: string; outcome: string | null; snooze_until: string | null }>>(
        endpoints.queueSuggestionAction(String(id)),
        body,
      ),
    ),

  // Manager/admin approval of drip-completed leads → move to Archived (approve) or
  // back into the pipeline (reject). Both accept one or many lead ids.
  approveArchive: (ids: number[]) =>
    unwrap(api.post<Envelope<{ approved: number; ids: number[] }>>(endpoints.queueDripCompletedApprove, { ids })),
  rejectArchive: (ids: number[]) =>
    unwrap(api.post<Envelope<{ rejected: number; ids: number[] }>>(endpoints.queueDripCompletedReject, { ids })),
}
