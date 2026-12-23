"use client"

import { useState, useMemo, useEffect, useRef, Fragment } from "react"
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  FileText,
  IndianRupee,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  PhoneCall,
  PhoneOff,
  MessageSquare,
  Zap,
  Video,
  MapPinned,
  Timer,
  User,
  Building2,
  Wallet,
  Banknote,
  Target,
  Stethoscope,
  Upload,
  Send,
  ChevronRight,
  Inbox,
  History,
  Lock,
  ShieldCheck,
  ArrowRightLeft,
  Briefcase,
  Pencil,
  Check,
  CheckCheck,
  ExternalLink,
  Flag,
  Paperclip,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { NoResponseBanner } from "./no-response-banner"
import { QuotationAshvaBuilder } from "./quotation-ashva-builder"
import { SendCatalogueButton } from "./send-catalogue-button"
import { SendRecoveryButton } from "./send-recovery-button"
import { FollowUpListCard } from "./follow-up-list"
import { ClosureCard } from "./closure-form"
import { SalesLogTab } from "./sales-log-tab"
import { DndNotice } from "./dnd-badge"
import type { LeadDnd } from "@/lib/types/lead"
import { toast } from "sonner"
import { retrackMessage, retrackReason, trackLabel as dripTrackName, unusualDateQuestion, type DripRetrackLogEntry, type DripTrackJoined } from "@/lib/drip-retrack"
import { cn } from "@/lib/utils"
import { repColor } from "@/lib/rep-color"
import { stageLabel } from "@/lib/stage-label"
import { NOT_INTERESTED_REASONS, type NotInterestedReason } from "@/lib/schemas/not-interested"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { RapidQualificationForm } from "./rapid-qualification-form"
import { EditLeadForm } from "./edit-lead-form"
import { OutcomeExplainerDialog } from "./outcome-explainer-dialog"
import { MeetingChooserDialog, type EngagedCallValues } from "./meeting-chooser-dialog"
import { resolveFlow, fillTokens, type OutcomeFlow, type OutcomeContext } from "@/lib/outcome-flows"
import {
  callAttemptSchema,
  callAttemptDefaults,
  CALL_OUTCOMES,
  type CallAttemptValues,
  type CallOutcome,
} from "@/lib/schemas/call-attempt"
import { callLogState, firstEditConflict } from "@/lib/call-log-state"
import { INTEREST_LEVELS } from "@/lib/schemas/lead-edit"
import {
  zoomMeetingSchema,
  zoomMeetingDefaults,
  type ZoomMeetingValues,
} from "@/lib/schemas/zoom-meeting"
import {
  physicalMeetingSchema,
  physicalMeetingDefaults,
  type PhysicalMeetingValues,
} from "@/lib/schemas/physical-meeting"
import { useLeadFullDetail, useMeetingSlaStatus, useSalesUsers, leadKeys } from "@/hooks/use-leads"
import { useQueryClient } from "@tanstack/react-query"
import { SalesUserOptions } from "./sales-user-options"
import {
  useLogAttempt,
  useFlagLead,
  useClearDnd,
  useEditAttempt,
  useZoomMeeting,
  usePhysicalMeeting,
  useExitDrip,
  useRecoveryWhatsapp,
  useRecoverNumber,
  useReclassifyInbound,
  useAckReplies,
  useVerifyPhone,
  useUploadMeetingSummary,
  useConfirmDecisionTimeline,
  useUpdateTimeline,
  useHandBackLead,
  useHandover,
  useUpdateZoomOutcome,
  useSendDesignerFeeLink,
  useResendMeeting,
  useRescheduleMeeting,
  useCancelMeeting,
  useEnterDrip,
  useSendReply,
  useSendSalesReply,
} from "@/hooks/use-lead-mutations"
import { ApiError } from "@/lib/api/client"
import { apiUrl } from "@/lib/api-config"
import { useRole } from "@/hooks/use-role"
import { useProducts } from "@/hooks/use-products"
import type { LeadDetail as ApiLeadDetail } from "@/lib/api/leads"
import type { DripProjection } from "@/lib/types/lead"
import { LeadJourney } from "@/components/telecaller/lead-journey"

// Some backend errors (e.g. the SAP CheckSession 500) return a body with no
// `message` key, so ApiError.message falls back to the bare statusText
// ("Internal Server Error"). Prefer the richer `details`/`error` fields when
// present so the toast is actionable instead of generic.
function readApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const p = err.payload
    if (p && typeof p === "object") {
      const rec = p as Record<string, unknown>
      const detail = rec.message || rec.details || rec.error
      if (typeof detail === "string" && detail.trim()) return detail
    }
    if (err.message && err.message !== "Internal Server Error") return err.message
  }
  return fallback
}

// ─── Mock data — replace with real fetch when backend lands ─────────────
type CallAttempt = {
  id: string
  attemptedAt: Date
  attemptNumber: number
  outcome:
    | "no_response"
    | "wrong_number"
    | "not_interested"
    | "call_back_requested"
    | "engaged"
    | "replied"
    | "dnd"
  notes?: string
  attemptedBy: string
  /** Set when this attempt was corrected after the fact (audit marker). */
  edited?: boolean
  /** not_interested 3-way reason (when outcome is not_interested). */
  notInterestedReason?: "genuine_no" | "timing_budget" | "already_purchased"
  /** call / retry_call / whatsapp_recovery. */
  attemptType?: "call" | "whatsapp_recovery" | "retry_call"
}

type LeadDetail = {
  id: string
  name: string
  phone: string
  whatsappNumber?: string  // Only set if different from `phone`
  email?: string
  city: string
  state?: string
  pincode?: string
  address?: string
  equipment: string
  products?: string[]      // product ids the lead is interested in (resolved to names via useProducts)
  category?: string
  interestLevel?: string
  purchaseType?: string
  source: string
  stage: string
  status: "new" | "contacted" | "qualified" | "meeting-scheduled" | "drip" | "dormant"
  // Amendment 2: false when stage/predicted-close are the MySQL last-known cache
  // (live SAP read failed). Drives the "SAP cached" header indicator.
  sapLive?: boolean
  /** SAP-native predicted closing date (live-read, cached on outage). 'YYYY-MM-DD'. */
  predictedClosingDate?: string
  /** How the predicted close was set: auto_track (drip), manual (rep), drip_confirmed (customer). */
  predictedCloseSource?: "auto_track" | "manual" | "drip_confirmed"
  createdAt: Date
  lastActivityAt: Date
  idleDays: number
  // Customer (Phase 4)
  customerCardCode?: string
  customerName?: string
  // Rapid qual
  rapidQualified: boolean
  phoneVerified: boolean
  flagged?: boolean
  // Current territory-assigned salesperson (SAP SalesPersonCode + name) — the Mark Won
  // dialog requires one and lets the rep (re)assign before closing.
  salesAssignedCode?: string | null
  salesAssignedName?: string | null
  dentistType?: string
  practiceType?: string
  timelineBucket?: string
  budgetRange?: string
  firstCallRoute?: "online_meeting" | "physical_meeting" | "drip_info" | "pending" | "not_interested" | "nurture"
  // Full qual
  decisionMaker?: string
  competitors?: string
  fundingMethod?: string
  // Drip
  inDrip: boolean
  dripTrack?: "1_month" | "3_month" | "6_plus_month"
  dripMessageIndex?: number
  dripTotalMessages?: number
  dripCycles?: number
  dripNextMessageAt?: Date
  dripStartedAt?: Date
  // Issue 4 — projected nurture completion + current stage (from the backend).
  dripProjection?: DripProjection
  // Real per-touch drip sends (actual sent dates from whatsapp_messages) — powers the
  // Drip-tab sequence's TRUE send dates. Undefined when the backend predates the field.
  dripSends?: { index: number; sentAt: Date; template: string }[]
  // Past completed drip rounds (second round, third round…) — oldest first; powers the
  // per-round tabs. `sends` may be empty for a same-track re-run (its sends weren't re-logged).
  dripRounds?: { round: number; track: string; endIndex: number; startedAt: Date | null; endedAt: Date | null; sends: { index: number; sentAt: Date; template: string }[]; calls: { index: number; at: Date; done: boolean }[] }[]
  // Current round's anchor/engaged date — shown on the "Day 0" anchor touch.
  dripRoundStartedAt?: Date
  // Current round's drip CALL dates (from call_nudges) — fills dates on call stages.
  dripCallDates?: { index: number; at: Date; done: boolean }[]
  // Drip track switches by date (oldest first) and the switch that started the current track.
  dripRetracks?: DripRetrackLogEntry[]
  dripTrackJoined?: DripTrackJoined | null
  // CRM lock (SOP §4B — quote SLA breach)
  crmLocked: boolean
  crmLockedReason?: string
  // Meetings (Phase 4 — for meeting linkage)
  latestPhysicalMeetingId?: number
  // Persisted Zoom meetings (join/host link + passcode survive reloads)
  zoomMeetings: ZoomMeetingSummary[]
  // Every active meeting (zoom + physical) for the cockpit "Scheduled meetings" list
  scheduledMeetings: ScheduledMeeting[]
  // Most recent recovery WhatsApp send (so the "sent" state persists past the toast)
  recoveryWhatsappSentAt?: Date
  // Attempts
  attempts: CallAttempt[]
  // Superseded (previous-cycle) attempts — shown read-only under the Call History "Past" tab
  pastAttempts?: CallAttempt[]
  // Phase 6 — lifecycle / routing (all optional so the mock literal stays valid)
  archived?: boolean
  archiveReason?: string
  whatsappOptedOut?: boolean
  // DND — doctor asked not to be called (warning label only; calling is never blocked).
  callDnd?: LeadDnd | null
  requalifyPending?: boolean
  requalifyReason?: string
  requalifyAt?: string
  wrongNumberAt?: string
  callbackAt?: string
  callbackRetryCount?: number
  lastInboundAt?: string
  inbound?: InboundReply[]
  whatsappOutbound?: WhatsappOutbound[]
  firstContact?: { touchIndex: number; callAttemptsUsed: number; status: string }
}

type InboundReply = {
  id: number
  intent: "stop" | "meeting" | "zoom" | "vague"
  body: string
  receivedAt: Date
  fromSales?: boolean
  mediaId?: string | null
  mediaMime?: string | null
  msgType?: string | null
}

// Outbound WhatsApp for the conversation thread: free-text replies the rep sent
// ('manual', text in `text`) plus the system template sends (recovery / drip /
// quotation) the customer received, so the rep sees both sides of the exchange.
type SentMessageButton = { type: string; text?: string | null; url?: string | null; phoneNumber?: string | null }
type SentMessage = {
  body?: string | null
  headerFormat?: string | null
  headerText?: string | null
  footer?: string | null
  buttons?: SentMessageButton[]
  documentUrl?: string | null
  documentName?: string | null
}
type WhatsappOutbound = {
  id: number
  kind: "recovery" | "drip" | "manual" | "quotation" | "meeting" | "sales_nudge" | "marketing" | "dispatch" | "service"
  text: string | null
  message: SentMessage | null
  templateName: string
  sentBy: string | null
  sentAt: Date
  deliveredAt?: Date
  readAt?: Date
  toSales?: boolean
  toCoordinator?: boolean
  sentToName?: string | null
  coordinatorName?: string | null
}

type ZoomMeetingSummary = {
  id: number
  meetingAt: string
  joinUrl: string | null
  startUrl: string | null
  passcode: string | null
}

// Every active (non-cancelled) meeting booked for the lead — powers the cockpit
// "Scheduled meetings" list so reps see what already exists before booking a new one.
type ScheduledMeeting = {
  id: number
  type: "zoom" | "physical"
  meetingAt: string
  location: string | null
  assignedSalesperson: string | null
  scheduledBy: string | null
  createdAt: string
  joinUrl: string | null
  summaryUrl: string | null
}

// ─── Backend → UI mapper ────────────────────────────────────────────────
// The view's LeadDetail type is the rich, UI-friendly shape. The backend
// enriches extension with SAP BP data (phone, email, city, cardName) before
// returning — so these fields are real values, not placeholders.
// Exported so the cockpit panel (calls-due inline surface, Amendment 2 Theme 1) can
// reuse the exact same mapping + tab components instead of duplicating them.
// whatsapp_messages.payload arrives as a JSON object (mysql2) or a JSON string
// (depending on the driver/column) — normalise both to { text, sentBy } | null.
function parsePayload(p: unknown): { text?: string; sentBy?: string | null; message?: SentMessage | null; sentTo?: string; salesRepName?: string | null; coordinatorName?: string | null } | null {
  if (!p) return null
  if (typeof p === "string") {
    try { return JSON.parse(p) } catch { return null }
  }
  return p as { text?: string; sentBy?: string | null; message?: SentMessage | null; sentTo?: string; salesRepName?: string | null; coordinatorName?: string | null }
}

const cycleOrdinal = (n: number): string => {
  const v = n % 100
  if (v >= 11 && v <= 13) return `${n}th`
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`
}

export function mapDetail(d: ApiLeadDetail): LeadDetail {
  const ext = d.extension
  const id = String(ext.opportunity_doc_entry)
  const lastActivity =
    d.attempts[0]?.attempted_at || d.meetings[0]?.meeting_at || ext.updated_at
  const idleDays = Math.floor((Date.now() - new Date(lastActivity).getTime()) / 86_400_000)

  // Cancelled meetings (migration 060) are hidden everywhere in the cockpit — a
  // cancelled duplicate shouldn't drive the SLA panel, quotation linkage, or the list.
  const activeMeetings = d.meetings.filter((m) => !m.cancelled_at)

  // Find the latest physical meeting for quotation linkage
  const latestPhysicalMeeting = activeMeetings.find((m) => m.meeting_type === "physical")

  // Zoom meetings carry the persisted join/host link + passcode columns.
  // Include ALL zoom meetings (even ones without a generated link) so the rep
  // sees the booking and a clear "no link" note instead of an empty tab.
  const zoomMeetings: ZoomMeetingSummary[] = activeMeetings
    .filter((m) => m.meeting_type === "zoom")
    .map((m) => ({
      id: m.id,
      meetingAt: m.meeting_at,
      joinUrl: m.zoom_join_url,
      startUrl: m.zoom_start_url,
      passcode: m.zoom_passcode,
    }))

  // Full list (zoom + physical) for the cockpit "Scheduled meetings" card.
  const scheduledMeetings: ScheduledMeeting[] = activeMeetings.map((m) => ({
    id: m.id,
    type: m.meeting_type,
    meetingAt: m.meeting_at,
    location: m.location,
    assignedSalesperson: m.assigned_salesperson,
    scheduledBy: m.scheduled_by,
    createdAt: m.created_at,
    joinUrl: m.zoom_join_url,
    summaryUrl: m.meeting_summary_url,
  }))

  // Latest recovery WhatsApp send — surfaces a durable "recovery sent" marker.
  const latestRecovery = d.whatsapp
    .filter((w) => w.message_type === "recovery")
    .sort((a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime())[0]

  // Outbound thread for the Replies conversation. Manual replies carry their free text
  // in `payload` ({ text, sentBy }); template sends (recovery/drip/quotation) show their
  // template name instead so the rep still sees what the customer received.
  const whatsappOutbound: WhatsappOutbound[] = d.whatsapp.map((w) => {
    const p = parsePayload(w.payload)
    return {
      id: w.id,
      kind: w.message_type,
      text: p?.message?.body ?? (w.message_type === "manual" || w.message_type === "meeting" || w.message_type === "sales_nudge" ? (p?.text ?? null) : null),
      message: p?.message ?? null,
      templateName: w.template_name,
      sentBy: w.sent_by ?? p?.sentBy ?? null,
      sentAt: new Date(w.sent_at),
      deliveredAt: w.delivered_at ? new Date(w.delivered_at) : undefined,
      readAt: w.read_at ? new Date(w.read_at) : undefined,
      toSales: p?.sentTo === "sales",
      toCoordinator: p?.sentTo === "coordinator",
      sentToName: p?.salesRepName ?? null,
      coordinatorName: p?.coordinatorName ?? null,
    }
  })

  return {
    id,
    name: ext.customer_name || `Lead #${id}`,
    phone: ext.phone || "—",
    whatsappNumber: ext.phone2 || undefined,
    email: ext.email || undefined,
    city: ext.city || "—",
    state: ext.state ?? undefined,
    pincode: ext.pincode ?? undefined,
    address: ext.address ?? undefined,
    equipment: ext.equipment_interest ?? "—",
    products: [ext.product1_id, ext.product2_id].filter((p): p is string => !!p),
    category: ext.category ?? undefined,
    interestLevel: ext.interest_level ?? undefined,
    purchaseType: ext.purchase_type ?? undefined,
    source: ext.source || "—",
    stage: ext.stage,
    sapLive: d.sapLive ?? true,
    predictedClosingDate: ext.predicted_closing_date ?? undefined,
    predictedCloseSource: ext.predicted_close_source ?? undefined,
    dripCycles: ext.drip_cycles ?? 0,
    status: (
      ext.stage === "physical_meeting_scheduled" || ext.stage === "zoom_meeting_done"
        ? "meeting-scheduled"
        : ext.stage === "full_qualified" || ext.stage === "rapid_qualified"
          ? "qualified"
          : ext.dormant_since
            ? "dormant"
            : ext.stage === "new"
              ? "new"
              : "contacted"
    ) as LeadDetail["status"],
    createdAt: new Date(ext.created_at),
    lastActivityAt: new Date(lastActivity),
    idleDays,
    customerCardCode: ext.customer_card_code ?? undefined,
    customerName: ext.customer_name ?? undefined,
    rapidQualified: !!(ext.dentist_type && ext.practice_type),
    phoneVerified: !!ext.phone_verified,
    flagged: !!ext.flagged,
    salesAssignedCode: ext.sales_assigned_code ?? null,
    salesAssignedName: ext.sales_assigned_name ?? null,
    dentistType: ext.dentist_type ?? undefined,
    practiceType: ext.practice_type ?? undefined,
    timelineBucket: ext.timeline ?? undefined,
    budgetRange: ext.budget_range ?? undefined,
    firstCallRoute: ext.first_call_route,
    decisionMaker: ext.decision_maker ?? undefined,
    competitors: ext.competitor_evaluated ?? undefined,
    fundingMethod: ext.funding_method ?? undefined,
    inDrip: !!(d.drip && d.drip.status === "active"),
    dripTrack: d.drip?.track,
    dripMessageIndex: d.drip?.current_message_index,
    dripTotalMessages:
      d.drip?.track === "1_month" ? 9 : d.drip?.track === "3_month" ? 22 : d.drip?.track === "6_plus_month" ? 29 : d.drip?.track === "24_month" ? 16 : 13,
    dripNextMessageAt: d.drip?.next_message_at ? new Date(d.drip.next_message_at) : undefined,
    dripStartedAt: d.drip?.started_at ? new Date(d.drip.started_at) : undefined,
    dripProjection: d.drip?.projection ?? undefined,
    dripSends: d.dripSends
      ? d.dripSends.map((s) => ({ index: s.index, sentAt: new Date(s.sentAt), template: s.template }))
      : undefined,
    dripRounds: d.dripRounds
      ? d.dripRounds.map((r) => ({
          round: r.round,
          track: r.track,
          endIndex: r.endIndex,
          startedAt: r.startedAt ? new Date(r.startedAt) : null,
          endedAt: r.endedAt ? new Date(r.endedAt) : null,
          sends: r.sends.map((s) => ({ index: s.index, sentAt: new Date(s.sentAt), template: s.template })),
          calls: (r.calls ?? []).map((cc) => ({ index: cc.index, at: new Date(cc.at), done: cc.done })),
        }))
      : undefined,
    dripRoundStartedAt: d.dripRoundStartedAt ? new Date(d.dripRoundStartedAt) : undefined,
    dripCallDates: d.dripCallDates
      ? d.dripCallDates.map((cc) => ({ index: cc.index, at: new Date(cc.at), done: cc.done }))
      : undefined,
    dripRetracks: d.dripRetracks ?? [],
    dripTrackJoined: d.dripTrackJoined ?? null,
    crmLocked: !!ext.crm_locked,
    crmLockedReason: ext.crm_locked_reason ?? undefined,
    latestPhysicalMeetingId: latestPhysicalMeeting?.id,
    zoomMeetings,
    scheduledMeetings,
    recoveryWhatsappSentAt: latestRecovery ? new Date(latestRecovery.sent_at) : undefined,
    attempts: d.attempts.map((a) => ({
      id: String(a.id),
      attemptedAt: new Date(a.attempted_at),
      attemptNumber: a.attempt_number,
      outcome: a.outcome,
      notes: a.notes ?? undefined,
      attemptedBy: a.attempted_by,
      edited: !!a.edited_at,
      notInterestedReason: a.not_interested_reason ?? undefined,
      attemptType: a.attempt_type,
    })),
    pastAttempts: (d.pastAttempts ?? []).map((a) => ({
      id: String(a.id),
      attemptedAt: new Date(a.attempted_at),
      attemptNumber: a.attempt_number,
      outcome: a.outcome,
      notes: a.notes ?? undefined,
      attemptedBy: a.attempted_by,
      edited: !!a.edited_at,
      notInterestedReason: a.not_interested_reason ?? undefined,
      attemptType: a.attempt_type,
    })),
    // Phase 6 — lifecycle / routing fields
    archived: ext.stage === "archived" || !!ext.dormant_since,
    archiveReason: ext.archive_reason ?? undefined,
    whatsappOptedOut: !!ext.whatsapp_opted_out,
    callDnd: ext.call_dnd
      ? { at: ext.call_dnd_at ?? null, by: ext.call_dnd_by ?? null, note: ext.call_dnd_note ?? null }
      : null,
    requalifyPending: !!ext.requalify_pending,
    requalifyReason: ext.requalify_reason ?? undefined,
    requalifyAt: ext.requalify_at ?? undefined,
    wrongNumberAt: ext.wrong_number_at ?? undefined,
    callbackAt: ext.callback_at ?? undefined,
    callbackRetryCount: ext.callback_retry_count ?? 0,
    lastInboundAt: ext.last_inbound_at ?? undefined,
    inbound: (d.inbound ?? []).map((m) => ({
      id: m.id, intent: m.intent, body: m.body, receivedAt: new Date(m.received_at), fromSales: !!m.from_sales,
      mediaId: m.media_id ?? null, mediaMime: m.media_mime ?? null, msgType: m.msg_type ?? null,
    })),
    whatsappOutbound,
    firstContact: d.firstContact
      ? { touchIndex: d.firstContact.current_touch_index, callAttemptsUsed: d.firstContact.call_attempts_used, status: d.firstContact.status }
      : undefined,
  }
}

const mockLead: LeadDetail = {
  id: "L-2026-0142",
  name: "Dr. Suresh Verma",
  phone: "9876543210",
  whatsappNumber: "9123456780",   // Different WhatsApp number example
  email: "dr.suresh@example.com",
  city: "Mumbai",
  equipment: "X-Ray Imaging Unit",
  source: "IndiaMART",
  stage: "Qualification",
  status: "contacted",
  createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
  lastActivityAt: new Date(Date.now() - 16 * 24 * 60 * 60 * 1000),
  idleDays: 16,
  rapidQualified: true,
  phoneVerified: true,
  dentistType: "general_practitioner",
  practiceType: "solo_practice",
  timelineBucket: "1-3 months",
  budgetRange: "10-25L",
  firstCallRoute: "physical_meeting",
  decisionMaker: "Self",
  competitors: "Carestream, Vatech",
  fundingMethod: "loan",
  crmLocked: false,
  inDrip: false,
  zoomMeetings: [],
  scheduledMeetings: [],
  attempts: [
    {
      id: "a1",
      attemptedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      attemptNumber: 1,
      outcome: "engaged",
      notes: "Discussed equipment specs, wants demo",
      attemptedBy: "Pappu Yadav",
    },
    {
      id: "a2",
      attemptedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      attemptNumber: 2,
      outcome: "call_back_requested",
      notes: "Asked to call back next week",
      attemptedBy: "Pappu Yadav",
    },
  ],
}

interface LeadDetailViewProps {
  leadId?: string
  onBack: () => void
  // Deep-link action (e.g. "book-physical" / "book-zoom") that jumps to the Meetings tab
  // and auto-opens the matching modal — used by the new-lead "Book the meeting now" CTA.
  action?: string | null
}

export function LeadDetailView({ leadId, onBack, action }: LeadDetailViewProps) {
  const { data: detail, isLoading, error } = useLeadFullDetail(leadId)
  // Active tab is controlled so the header "Call" quick-action can switch the
  // user straight to the Calls tab (dial → log) instead of being a dead button.
  const [activeTab, setActiveTab] = useState("overview")
  // Deep-link: a `book-physical` / `book-zoom` action jumps to the Meetings tab and
  // auto-opens the matching modal (cleared once opened so it fires only once).
  const [autoOpenMeeting, setAutoOpenMeeting] = useState<"physical" | "zoom" | null>(null)
  useEffect(() => {
    if (action === "book-physical" || action === "book-zoom") {
      setActiveTab("meetings")
      setAutoOpenMeeting(action === "book-zoom" ? "zoom" : "physical")
    } else if (action === "replies") {
      setActiveTab("replies")
    }
  }, [action])
  // Map backend payload → rich UI shape. useMemo so child tabs see stable
  // identity and don't re-render when sibling state changes.
  const lead: LeadDetail | null = useMemo(
    () => (detail ? mapDetail(detail) : null),
    [detail],
  )

  // Recovery WhatsApp mutation lives at the top-level so the banner button
  // can fire it before any tab is mounted. id-scoped hooks need an id, so we
  // pass leadId (falls back to "" — banner only renders once lead is loaded).
  const { mutateAsync: sendRecovery } = useRecoveryWhatsapp(leadId ?? "")

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
      </div>
    )
  }

  if (error || !lead) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          {error instanceof ApiError && error.status === 404
            ? "Lead not found."
            : "Could not load this lead. Try again."}
          <div className="mt-3">
            <Button variant="outline" size="sm" onClick={onBack}>
              <ArrowLeft className="size-4" />
              Back
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  // Count failed call attempts (no_response only) — drives the recovery banner.
  const noResponseCount = lead.attempts.filter((a) => a.outcome === "no_response").length
  // Newest sales update that carries a "next follow-up" reminder (display-only).
  const nextFollowUp = detail?.sales_updates?.find((u) => u.follow_up_at) ?? null
  // P6.6 — only mount the Replies tab when the lead has inbound WhatsApp replies.
  const hasInbound = (lead.inbound?.length ?? 0) > 0
  const lastAttemptTime = lead.attempts.length > 0
    ? lead.attempts[lead.attempts.length - 1].attemptedAt
    : new Date()

  return (
    <div className="space-y-4">
      {/* Header */}
      <LeadDetailHeader
        lead={lead}
        onBack={onBack}
        onCall={() => setActiveTab("calls")}
        followUpAt={nextFollowUp?.follow_up_at ?? null}
        followUpNote={nextFollowUp?.follow_up_note ?? null}
      />

      {/* CRM Lock banner — SOP §4B: quote SLA breach locks all actions */}
      {lead.crmLocked && (
        <Alert className="border-destructive/50 bg-destructive/5">
          <Lock className="size-4 text-destructive" />
          <AlertTitle className="text-sm text-destructive font-semibold">CRM Actions Locked</AlertTitle>
          <AlertDescription className="text-xs text-destructive/80">
            {lead.crmLockedReason || "Quotation SLA breached — all CRM actions are disabled until the overdue quotation is submitted."}
          </AlertDescription>
        </Alert>
      )}

      {/* Idle warning — Gap #9 */}
      {lead.idleDays >= 14 && (
        <Alert className="border-warning/30 bg-warning/5">
          <AlertTriangle className="size-4 text-warning" />
          <AlertTitle className="text-sm">Idle lead — {lead.idleDays} days without activity</AlertTitle>
          <AlertDescription className="text-xs">
            This lead has had no recorded interaction for over 14 days. Consider logging a
            new call attempt or sending a WhatsApp follow-up.
          </AlertDescription>
        </Alert>
      )}

      {/* NoResponseRecoveryBanner — appears at attempt 4 per spec §8 Day 3 */}
      {noResponseCount >= 4 && (
        <NoResponseBanner
          leadName={lead.name}
          leadPhone={lead.phone}
          failedAttempts={noResponseCount}
          lastAttemptTime={lastAttemptTime}
          onSendWhatsApp={async () => {
            if (lead.whatsappOptedOut) { toast.error("Lead opted out of WhatsApp — cannot send"); return } // P6.11
            try {
              const res = await sendRecovery({
                phone: lead.phone,
                dentistName: lead.name,
                equipmentInterest: lead.equipment,
              })
              toast.success(
                res.dryRun
                  ? "Recovery WhatsApp queued (dry-run — see backend logs)"
                  : "Recovery WhatsApp sent — 60-day dormant clock started",
              )
            } catch (err) {
              toast.error(err instanceof ApiError ? err.message : "Failed to send recovery WhatsApp")
            }
          }}
          onDismiss={() => toast.info("Recovery banner dismissed")}
        />
      )}

      {/* Tabs — horizontally scrollable on mobile so all stay readable instead of
          wrapping to an uneven grid. Snap to grid on sm+. The "Replies" tab is always
          present (mandatory two-way WhatsApp thread); it badges the inbound count. */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="flex w-full overflow-x-auto sm:grid sm:grid-cols-7 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <TabsTrigger value="overview"      className="shrink-0 text-xs sm:text-sm">Overview</TabsTrigger>
          <TabsTrigger value="journey"       className="shrink-0 text-xs sm:text-sm">Journey</TabsTrigger>
          <TabsTrigger value="calls"         className="shrink-0 text-xs sm:text-sm">Call Log</TabsTrigger>
          <TabsTrigger value="drip"          className="shrink-0 text-xs sm:text-sm">Drip</TabsTrigger>
          <TabsTrigger value="meetings"      className="shrink-0 text-xs sm:text-sm">Meetings</TabsTrigger>
          <TabsTrigger value="quotes"        className="shrink-0 text-xs sm:text-sm">Quotes</TabsTrigger>
          <TabsTrigger value="replies" className="shrink-0 text-xs sm:text-sm gap-1">
            Replies
            {hasInbound && (
              <Badge variant="secondary" className="h-4 min-w-4 px-1 text-[9px]">{lead.inbound!.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <OverviewTab lead={lead} />
        </TabsContent>

        <TabsContent value="journey" className="mt-4">
          <LeadJourney detail={detail} />
        </TabsContent>

        <TabsContent value="calls" className="mt-4">
          <Tabs defaultValue="doctor">
            <TabsList className="grid w-full max-w-[240px] grid-cols-2">
              <TabsTrigger value="doctor" className="text-xs">Doctor</TabsTrigger>
              <TabsTrigger value="sales" className="text-xs">Sales</TabsTrigger>
            </TabsList>
            <TabsContent value="doctor" className="mt-3">
              <CallsTab lead={lead} onNavigate={setActiveTab} />
            </TabsContent>
            <TabsContent value="sales" className="mt-3">
              <SalesLogTab
                leadId={lead.id}
                updates={detail?.sales_updates ?? []}
              />
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="drip" className="mt-4">
          <DripTab lead={lead} />
        </TabsContent>

        <TabsContent value="meetings" className="mt-4">
          <MeetingsTab lead={lead} autoOpen={autoOpenMeeting} onAutoOpened={() => setAutoOpenMeeting(null)} />
        </TabsContent>

        <TabsContent value="quotes" className="mt-4">
          <QuotesTab lead={lead} />
        </TabsContent>

        <TabsContent value="replies" className="mt-4">
          <InboundRepliesTab lead={lead} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ─── Header ────────────────────────────────────────────────────────────
function LeadDetailHeader({
  lead,
  onBack,
  onCall,
  followUpAt,
  followUpNote,
}: {
  lead: LeadDetail
  onBack: () => void
  /** Called after the dialer opens so the parent can switch to the Calls tab. */
  onCall?: () => void
  /** Newest "next follow-up" reminder from the Sales tab (display-only). */
  followUpAt?: string | null
  followUpNote?: string | null
}) {
  const verifyPhone = useVerifyPhone(lead.id)
  const { mutate: flagLead } = useFlagLead()
  const { mutate: clearDnd, isPending: clearingDnd } = useClearDnd(lead.id)
  const [editOpen, setEditOpen] = useState(false)

  const hasPhone = lead.phone !== "—"
  const waNumber = (lead.whatsappNumber || (hasPhone ? lead.phone : "")).replace(/\D/g, "")

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Button variant="ghost" size="icon" onClick={onBack} className="shrink-0" aria-label="Back">
              <ArrowLeft className="size-4" />
            </Button>
            <div className="flex items-center justify-center size-12 rounded-full bg-primary/10 text-primary font-semibold text-base shrink-0">
              {lead.name.split(" ").slice(-2).map((n) => n[0]).join("")}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-base font-semibold text-foreground truncate">{lead.name}</h2>
                <Button
                  size="sm"
                  variant="ghost"
                  className={cn(
                    "h-7 w-7 p-0 shrink-0 transition-colors",
                    lead.flagged
                      ? "text-amber-500 hover:text-amber-600 hover:bg-amber-50"
                      : "text-muted-foreground/40 hover:text-amber-500 hover:bg-amber-50/50",
                  )}
                  title={lead.flagged ? "Remove flag" : "Flag as high-priority"}
                  onClick={() => flagLead({ id: lead.id, flagged: !lead.flagged })}
                >
                  <Flag className={cn("size-4", lead.flagged && "fill-amber-500")} />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mt-0.5">
                <span className="flex items-center gap-1">
                  <Phone className="size-3" />
                  {lead.phone}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="size-3" />
                  {lead.city}
                </span>
                <span className="flex items-center gap-1">
                  <Inbox className="size-3" />
                  {lead.equipment}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <Badge variant="outline" className="text-[10px]">{stageLabel(lead.stage, lead.dripTrack)}</Badge>
                {lead.sapLive === false && (
                  <Badge
                    variant="outline"
                    className="text-[10px] gap-1 border-amber-500/40 text-amber-700 bg-amber-500/10"
                    title="SAP is unreachable — stage and predicted close shown from the last-known cache."
                  >
                    <AlertTriangle className="size-3" />
                    SAP cached
                  </Badge>
                )}
                <Badge variant="outline" className="text-[10px] bg-primary/5">Source: {lead.source}</Badge>
                {followUpAt && (
                  <Badge
                    variant="outline"
                    className="text-[10px] gap-1 border-amber-500/40 text-amber-700 bg-amber-500/10"
                    title={followUpNote || undefined}
                  >
                    <CalendarClock className="size-3" />
                    Follow up: {new Date(followUpAt).toLocaleDateString(undefined, { day: "2-digit", month: "short" })}
                  </Badge>
                )}
                {lead.phoneVerified && (
                  <Badge className="text-[10px] gap-1 bg-success/10 text-success border-success/30">
                    <ShieldCheck className="size-3" />
                    Verified
                  </Badge>
                )}
                {lead.whatsappOptedOut && (
                  <Badge variant="outline" className="text-[10px] gap-1 border-destructive/40 text-destructive">
                    <XCircle className="size-3" />
                    WhatsApp opted out
                  </Badge>
                )}
                {lead.archived && (
                  <Badge variant="outline" className="text-[10px] gap-1 border-muted-foreground/40 text-muted-foreground">
                    Archived{lead.archiveReason ? ` — ${lead.archiveReason}` : ""}
                  </Badge>
                )}
              </div>
              <DndNotice dnd={lead.callDnd} className="mt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 shrink-0 border-red-300 px-2 text-[11px] text-red-700 hover:bg-red-100"
                  disabled={clearingDnd}
                  onClick={() => clearDnd()}
                >
                  Remove DND
                </Button>
              </DndNotice>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              className="gap-1.5 bg-success hover:bg-success/90 text-success-foreground"
              disabled={!hasPhone}
              onClick={() => {
                // Open the device dialer, then drop the user on the Calls tab so
                // they can log the outcome after the call (dial → log).
                window.location.href = `tel:${lead.phone.replace(/\D/g, "")}`
                onCall?.()
              }}
            >
              <Phone className="size-3.5" />
              Call
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={!waNumber || !!lead.whatsappOptedOut}
              onClick={() => {
                if (lead.whatsappOptedOut) { toast.error("Lead opted out of WhatsApp"); return }
                if (!waNumber) {
                  toast.error("No WhatsApp number on this lead")
                  return
                }
                window.open(`https://wa.me/${waNumber}`, "_blank", "noopener,noreferrer")
              }}
            >
              <MessageSquare className="size-3.5" />
              WhatsApp
            </Button>
            {!lead.phoneVerified && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 border-primary/40 text-primary hover:bg-primary/5"
                onClick={() => verifyPhone.mutate(undefined, {
                  onSuccess: () => toast.success("Phone verified"),
                  onError: () => toast.error("Verification failed"),
                })}
                disabled={verifyPhone.isPending}
              >
                <ShieldCheck className="size-3.5" />
                {verifyPhone.isPending ? "Verifying…" : "Verify Phone"}
              </Button>
            )}
            {/* Amendment 2 (Theme 1) — full-field edit, identical to the cockpit's Edit tab. */}
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setEditOpen(true)}>
              <Pencil className="size-3.5" />
              Edit
            </Button>
          </div>
        </div>
      </CardContent>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit lead</DialogTitle>
            <DialogDescription>Edit any field. Contact changes write through to SAP; a phone change resets verification.</DialogDescription>
          </DialogHeader>
          <EditLeadForm
            leadId={lead.id}
            initial={{
              name: lead.name,
              phone: lead.phone === "—" ? "" : lead.phone,
              whatsappNumber: lead.whatsappNumber ?? "",
              email: lead.email ?? "",
              city: lead.city === "—" ? "" : lead.city,
              state: lead.state ?? "",
              pincode: lead.pincode ?? "",
              address: lead.address ?? "",
              equipment: lead.equipment === "—" ? "" : lead.equipment,
              source: lead.source === "—" ? "" : lead.source,
              category: lead.category ?? "",
              interestLevel: lead.interestLevel ?? "",
              budgetRange: lead.budgetRange ?? "",
              purchaseType: lead.purchaseType ?? "",
            }}
            onSaved={() => setEditOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </Card>
  )
}

// ─── Overview Tab ──────────────────────────────────────────────────────
// Exported so the inline cockpit (LeadCockpitPanel) can show the SAME overview as
// the full lead-detail page. Its private deps (overviewCards/InfoRow/LeadActionsCard)
// live in this module, so the single export is drop-in.
export function OverviewTab({ lead }: { lead: LeadDetail }) {
  const { data: products } = useProducts()
  // Stored interest is the product id; resolve to the friendly name shown in the
  // intake dropdown (falls back to the raw id while products load / on a miss).
  const productName = (id: string) => products.find((p) => String(p.id) === String(id))?.pname ?? id
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">{overviewCards(lead, productName)}</div>
      <LeadActionsCard lead={lead} />
    </div>
  )
}

function overviewCards(lead: LeadDetail, productName: (id: string) => string) {
  const digits = (s?: string) => (s || "").replace(/\D/g, "")
  const phoneDigits = digits(lead.phone !== "—" ? lead.phone : "")
  const waSource = lead.whatsappNumber || (lead.phone !== "—" ? lead.phone : "")
  const waDigits = digits(waSource)
  const titleCase = (s?: string) => (s ? s.replace(/_/g, " ") : undefined)

  return (
    <>
      {/* Contact — phone/whatsapp/email are tappable so the rep can act in one tap */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Contact</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <InfoRow icon={User} label="Name" value={lead.name} />
          <InfoRow icon={Phone} label="Mobile" value={lead.phone}
            href={phoneDigits ? `tel:${phoneDigits}` : undefined} emptyText="No phone on file" />
          <InfoRow icon={MessageSquare} label="WhatsApp" value={waSource || undefined}
            href={waDigits ? `https://wa.me/${waDigits.length === 10 ? "91" + waDigits : waDigits}` : undefined} />
          <InfoRow icon={Mail} label="Email" value={lead.email}
            href={lead.email ? `mailto:${lead.email}` : undefined} />
        </CardContent>
      </Card>

      {/* Location */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Location</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <InfoRow icon={MapPinned} label="Address" value={lead.address} />
          <InfoRow icon={MapPin} label="City" value={lead.city} />
          <InfoRow icon={Building2} label="State" value={lead.state} />
          <InfoRow icon={MapPin} label="Pincode" value={lead.pincode} />
        </CardContent>
      </Card>

      {/* Interested In — what the lead is planning to buy (pushed to the SAP opportunity) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Interested In</CardTitle>
          <CardDescription className="text-xs">What this lead is planning to buy</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <InfoRow icon={Inbox} label="Equipment" value={lead.equipment} emptyText="Not specified yet" />
          <InfoRow icon={Target} label="Category" value={lead.category} />
          {lead.products && lead.products.length > 0 && (
            <div className="flex items-start gap-2.5">
              <Inbox className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
              <span className="text-xs text-muted-foreground w-24 shrink-0">Products</span>
              <div className="flex flex-wrap gap-1">
                {lead.products.map((p) => (
                  <Badge key={p} variant="secondary" className="text-[10px] font-normal">{productName(p)}</Badge>
                ))}
              </div>
            </div>
          )}
          <InfoRow icon={AlertTriangle} label="Interest" value={titleCase(lead.interestLevel)} />
          <InfoRow icon={Wallet} label="Budget" value={titleCase(lead.budgetRange)} />
          <InfoRow icon={Timer} label="Timeline" value={titleCase(lead.timelineBucket)} />
          <InfoRow icon={Banknote} label="Purchase" value={titleCase(lead.purchaseType)} />
          <InfoRow icon={User} label="Decision maker" value={titleCase(lead.decisionMaker)} />
          <InfoRow icon={ChevronRight} label="Source" value={lead.source} />
        </CardContent>
      </Card>

      {/* Status */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <InfoRow icon={ChevronRight} label="Stage" value={stageLabel(lead.stage, lead.dripTrack)} />
          {!!lead.dripCycles && (
            <InfoRow icon={Clock} label="Drip cycle" value={`${cycleOrdinal(lead.dripCycles + 1)} — requalified after a completed drip`} />
          )}
          {/* SAP-native predicted closing date (live-read; "cached" when SAP was unreachable). */}
          <InfoRow
            icon={CalendarClock}
            label="Predicted close"
            value={
              lead.predictedClosingDate
                ? `${new Date(lead.predictedClosingDate).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`
                  + (lead.predictedCloseSource === "drip_confirmed" ? " · Customer-confirmed"
                     : lead.predictedCloseSource === "manual" ? " · Manual"
                     : lead.predictedCloseSource === "auto_track" ? " · Auto from drip" : "")
                  + (lead.sapLive === false ? " · cached" : "")
                : undefined
            }
            emptyText="Not set"
          />
          <InfoRow icon={Calendar} label="Created" value={lead.createdAt.toLocaleDateString()} />
          <InfoRow icon={Clock} label="Last activity" value={`${lead.idleDays} days ago`} />
          {lead.firstCallRoute && (
            <InfoRow
              icon={ChevronRight}
              label="Next route"
              value={lead.firstCallRoute.replace("_", " ")}
            />
          )}
          {/* Amendment 2 (Theme 4): make the nurture drip visible in the Overview —
              including not-interested (timing/budget) leads parked in the 6-month funnel. */}
          {lead.inDrip && (
            <InfoRow
              icon={Timer}
              label="Nurture drip"
              value={
                lead.dripProjection
                  ? `Stage ${lead.dripProjection.stageIndex + 1}/${lead.dripProjection.totalStages} · projected close ${new Date(lead.dripProjection.projectedCompletionAt).toLocaleDateString()}`
                  : "Active"
              }
            />
          )}
        </CardContent>
      </Card>
    </>
  )
}

// ── Update timeline (stage urgency) + Hand-back to telecaller ──────────────
// Both are real backend endpoints (PUT /leads/:id/timeline, POST
// /leads/:id/hand-back) that previously had no UI. Hand-back is role-gated to
// sales/manager/admin via useRole().canHandBack, mirroring the backend.
function LeadActionsCard({ lead }: { lead: LeadDetail }) {
  const { canHandBack, isSalesperson } = useRole()
  const [stage, setStage] = useState(lead.timelineBucket ?? "")
  const [handBackOpen, setHandBackOpen] = useState(false)
  const [handBackReason, setHandBackReason] = useState("")

  const { mutateAsync: updateTimeline, isPending: updatingTimeline } = useUpdateTimeline(lead.id)
  const { mutateAsync: handBack, isPending: handingBack } = useHandBackLead(lead.id)

  // Sales may only escalate urgency (shorter timeline), never downgrade — same
  // rule the backend enforces. Disable the lower-urgency options for sales.
  const currentUrgency = TIMELINE_OPTIONS.find((o) => o.value === lead.timelineBucket)?.urgency ?? 0

  const handleUpdateTimeline = async () => {
    if (!stage) {
      toast.error("Select a timeline first")
      return
    }
    try {
      await updateTimeline({ stage })
      toast.success("Timeline updated")
    } catch (err) {
      toast.error(readApiError(err, "Failed to update the timeline"))
    }
  }

  const handleHandBack = async () => {
    if (!handBackReason.trim()) {
      toast.error("Enter a reason")
      return
    }
    try {
      await handBack({ reason: handBackReason })
      toast.success("Lead handed back to telecaller")
      setHandBackOpen(false)
      setHandBackReason("")
    } catch (err) {
      toast.error(readApiError(err, "Failed to hand the lead back"))
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Lead Actions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Update timeline / closing-date urgency */}
        <div className="space-y-1.5">
          <Label className="text-xs">Update timeline (closing-date urgency)</Label>
          <div className="flex items-center gap-2">
            <Select value={stage} onValueChange={setStage}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Select timeline" /></SelectTrigger>
              <SelectContent>
                {TIMELINE_OPTIONS.map((opt) => {
                  const blocked = isSalesperson && opt.urgency < currentUrgency
                  return (
                    <SelectItem key={opt.value} value={opt.value} disabled={blocked}>
                      {opt.label}{blocked ? " (cannot downgrade)" : ""}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              disabled={updatingTimeline || lead.crmLocked || !stage || stage === lead.timelineBucket}
              onClick={handleUpdateTimeline}
            >
              {updatingTimeline ? "Saving…" : "Update"}
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            {isSalesperson
              ? "Sales can only escalate timeline urgency (shorter)."
              : "Telecaller/manager can move timeline in any direction."}
          </p>
        </div>

        {/* Hand back to telecaller — role-gated (sales/manager/admin) */}
        {canHandBack && (
          <div className="pt-1 border-t">
            <Dialog open={handBackOpen} onOpenChange={setHandBackOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5 mt-3">
                  <ArrowLeft className="size-3.5" />
                  Hand back to telecaller
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Hand lead back to telecaller</DialogTitle>
                  <DialogDescription>
                    The lead moves to the Reactivation queue. Give a reason for the audit trail.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-2 py-2">
                  <Label className="text-xs">Reason</Label>
                  <Textarea
                    value={handBackReason}
                    onChange={(e) => setHandBackReason(e.target.value)}
                    placeholder="e.g. Customer postponed purchase by 6 months"
                    rows={3}
                  />
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setHandBackOpen(false)}>Cancel</Button>
                  <Button onClick={handleHandBack} disabled={handingBack}>
                    {handingBack ? "Handing back…" : "Confirm Hand-back"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function InfoRow({
  icon: Icon,
  label,
  value,
  href,
  emptyText = "Not captured",
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value?: string | null
  /** When set and value is present, renders the value as a link (tel:/mailto:/wa.me). */
  href?: string
  /** Muted placeholder shown when the value is missing. */
  emptyText?: string
}) {
  const isEmpty = !value || value === "—"
  const external = href?.startsWith("http")
  return (
    <div className="flex items-start gap-2.5 text-foreground">
      <Icon className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
      <span className="text-xs text-muted-foreground w-24 shrink-0 mt-0.5">{label}</span>
      {isEmpty ? (
        <span className="text-sm italic text-muted-foreground/60 min-w-0 break-words">{emptyText}</span>
      ) : href ? (
        <a
          href={href}
          className="text-sm font-medium text-primary hover:underline min-w-0 break-words"
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {value}
        </a>
      ) : (
        <span className="text-sm font-medium min-w-0 break-words">{value}</span>
      )}
    </div>
  )
}

// Outcome metadata. Lives at module scope so the History list (rendered from
// `lead.attempts`) can look up labels/icons by enum key without going through
// the form's state.
const OUTCOME_CONFIG: Record<CallOutcome, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  no_response:         { label: "No response",         color: "text-muted-foreground", icon: PhoneOff },
  wrong_number:        { label: "Wrong number",        color: "text-destructive",      icon: XCircle },
  not_interested:      { label: "Not interested",      color: "text-destructive",      icon: XCircle },
  call_back_requested: { label: "Call back requested", color: "text-warning",          icon: Clock },
  engaged:             { label: "Engaged",             color: "text-success",          icon: CheckCircle2 },
  replied:             { label: "Replied (WhatsApp)",  color: "text-success",          icon: MessageSquare },
  dnd:                 { label: "DND — do not call",   color: "text-destructive",      icon: PhoneOff },
}

const NI_REASON_LABEL: Record<string, string> = {
  genuine_no: "Genuine no",
  timing_budget: "Timing / budget",
  already_purchased: "Already purchased",
}
const ATTEMPT_TYPE_LABEL: Record<string, string> = {
  retry_call: "Retry call",
  whatsapp_recovery: "Recovery WhatsApp",
}

// What a logged outcome actually did, for the Call History detail. Engaged can't know
// ready_now from the stored row, so it gets an outcome-level summary; every other outcome
// resolves the precise flow (including the not-interested reason) from the registry.
function attemptEffect(a: CallAttempt): { summary: string; flow: OutcomeFlow | null; ctx: OutcomeContext; reasonLabel?: string } {
  const ctx: OutcomeContext = { readyNow: false, niReason: a.notInterestedReason, attemptNumber: a.attemptNumber }
  const flow = resolveFlow(a.outcome as CallOutcome, ctx)
  const summary = a.outcome === "engaged"
    ? "Customer reached — routed to a meeting or nurture."
    : flow?.whatThisDoes ?? ""
  return { summary, flow, ctx, reasonLabel: a.notInterestedReason ? NI_REASON_LABEL[a.notInterestedReason] : undefined }
}

// P6.7 — automated first-contact campaign progress (8 touches / 4 days · 4 calls).
function FirstContactStrip({ lead }: { lead: LeadDetail }) {
  const fc = lead.firstContact
  if (!fc || fc.status !== "active") return null
  const TOTAL = 8
  const CALL_LIMIT = 4
  return (
    <div className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium flex items-center gap-1.5">
          <PhoneCall className="size-3.5 text-primary" /> First Contact — automated
        </span>
        <Badge variant="outline" className="text-[10px]">{fc.callAttemptsUsed}/{CALL_LIMIT} calls</Badge>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, (fc.touchIndex / TOTAL) * 100)}%` }} />
      </div>
      <p className="text-[10px] text-muted-foreground">Touch {Math.min(fc.touchIndex, TOTAL)} of {TOTAL} · morning calls + evening messages · 4 days</p>
    </div>
  )
}

// P6.5 — wrong-number recovery within the 7-day window: correct the number and
// re-enter first contact (server re-seeds on the new number).
function WrongNumberRecoveryCard({ lead }: { lead: LeadDetail }) {
  const { mutateAsync: recover, isPending } = useRecoverNumber(lead.id)
  const [phone, setPhone] = useState("")
  const [wa, setWa] = useState("")
  const daysLeft = lead.wrongNumberAt
    ? Math.max(0, 7 - Math.floor((Date.now() - new Date(lead.wrongNumberAt).getTime()) / 86_400_000))
    : null
  const submit = async () => {
    if (phone.replace(/\D/g, "").length < 10) { toast.error("Enter a valid mobile number"); return }
    try {
      await recover({ phone, ...(wa ? { whatsappNumber: wa } : {}) })
      toast.success("Number recovered — added to Calls Due. Calling is unlocked; call the new number now.")
      setPhone(""); setWa("")
    } catch (err) { toast.error(err instanceof ApiError ? err.message : "Recovery failed") }
  }
  return (
    <Card className="border-warning/30">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2"><Phone className="size-4 text-warning" /> Recover number</CardTitle>
        <CardDescription className="text-xs">
          Wrong number logged. Add a corrected number to re-enter first contact
          {daysLeft !== null ? ` — ${daysLeft} day${daysLeft === 1 ? "" : "s"} left in the recovery window.` : "."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="space-y-1.5">
          <Label className="text-xs">New phone</Label>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">WhatsApp number (optional)</Label>
          <Input value={wa} onChange={(e) => setWa(e.target.value)} placeholder="If different from phone" />
        </div>
        <div className="flex justify-end">
          <Button size="sm" onClick={submit} disabled={isPending} className="gap-1.5">
            <Send className="size-3.5" /> Recover &amp; restart
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Call Log Tab — Gap #2 (Call Attempt Logger) + integrated Qualification ─
// Exported for the cockpit panel (Amendment 2 Theme 1).
export function CallsTab({
  lead,
  onNavigate,
}: {
  lead: LeadDetail
  /** Switch the parent's active tab (used by the route Next-Action CTA). */
  onNavigate?: (tab: string) => void
}) {
  const { mutateAsync: logAttempt } = useLogAttempt(lead.id)
  const { mutate: flagLead } = useFlagLead()
  const [editTarget, setEditTarget] = useState<CallAttempt | null>(null)

  // Smart Call Log — derive the disposition state from the chronological call
  // history. attemptNumber >= 1 excludes system rows (whatsapp_recovery carries
  // attemptNumber 0). The state machine decides which outcomes are selectable
  // next (and whether calling is locked after a wrong number).
  const callAttempts = [...lead.attempts]
    .filter((a) => a.attemptNumber >= 1)
    .sort((a, b) => a.attemptNumber - b.attemptNumber)
  const priorOutcomes = callAttempts.map((a) => a.outcome as CallOutcome)
  const callState = callLogState(priorOutcomes)
  const firstAttempt = callAttempts[0]

  // The lead's CURRENT predicted close (live-read from SAP, overlaid by the backend).
  // We pre-fill the new-attempt date field with it so the rep sees the previous value
  // as the default and adjusts from there, instead of starting blank. <input type=date>
  // wants 'YYYY-MM-DD'.
  const currentPredictedClose = lead.predictedClosingDate
    ? String(lead.predictedClosingDate).slice(0, 10)
    : ""
  // Auto-derived predicted close used to PRE-FILL the field, so the date is auto-selected
  // rather than hand-typed (the rep only overrides if the customer confirmed a different
  // date). Priority: the stored close (already track-derived once dripping) → the live drip
  // projection → a rough estimate from the qualified timeline bucket. The server re-derives
  // the precise value on log, so this is just a sensible, never-blank default.
  const dripProjClose = lead.dripProjection?.projectedCompletionAt
    ? String(lead.dripProjection.projectedCompletionAt).slice(0, 10)
    : ""
  const timelineEstimate = (() => {
    const m = lead.timelineBucket === "1_month" ? 1
      : lead.timelineBucket === "3_months" ? 3
      : lead.timelineBucket === "6_plus_months" ? 6 : 0
    if (!m) return ""
    const d = new Date(); d.setMonth(d.getMonth() + m)
    return d.toISOString().slice(0, 10)
  })()
  const autoPredictedClose = currentPredictedClose || dripProjClose || timelineEstimate

  const [histTab, setHistTab] = useState<"current" | "past">("current")
  const shownAttempts = histTab === "past" ? (lead.pastAttempts ?? []) : lead.attempts

  const { control, handleSubmit, reset, watch, formState } = useForm<CallAttemptValues>({
    resolver: zodResolver(callAttemptSchema),
    // Cast: "" doesn't satisfy the enum, but RHF needs concrete defaults to
    // register the Select. zod catches the empty value on submit.
    defaultValues: { ...callAttemptDefaults, outcome: "" as CallOutcome, predictedClosingDate: autoPredictedClose },
    mode: "onChange",
  })
  const { errors, isSubmitting } = formState
  const outcome = watch("outcome")

  // Phase 6 — conditional disposition inputs threaded into the attempt body so
  // the server-side dispatcher (routeOutcome) can route deterministically.
  const [readyNow, setReadyNow] = useState(false)                      // engaged → physical meeting vs nurture
  const [meetingType, setMeetingType] = useState<"physical" | "zoom">("physical") // which meeting the modal books
  const [nurtureQualifyOpen, setNurtureQualifyOpen] = useState(false)  // engaged + not-ready → qualification (Zoom/Drip route)
  const [niReason, setNiReason] = useState<NotInterestedReason | "">("") // not_interested 3-way
  const [boughtFromUs, setBoughtFromUs] = useState<boolean | null>(null)
  const [callbackAt, setCallbackAt] = useState("")                     // call_back_requested
  const [interestLevel, setInterestLevel] = useState(lead.interestLevel ?? "")
  const interestChanged = interestLevel !== "" && interestLevel !== (lead.interestLevel ?? "")

  // ── Outcome-driven layer ──────────────────────────────────────────────────
  // resolveFlow is the single source of truth used by BOTH the contextual preview
  // and the "Learn about this outcome" modal, so they can't drift from the behaviour.
  const attemptNumber = priorOutcomes.length + 1
  const flowCtx: OutcomeContext = { readyNow, niReason: niReason || undefined, attemptNumber }
  const flow = resolveFlow((outcome || "") as CallOutcome | "", flowCtx)
  // Both meeting types require full qualification (qualificationGate) before booking.
  const isFullyQualified = [
    lead.decisionMaker, lead.timelineBucket, lead.budgetRange,
    lead.competitors, lead.fundingMethod, lead.dentistType && lead.practiceType,
  ].every(Boolean)

  const [explainerOpen, setExplainerOpen] = useState(false)
  const [meetingOpen, setMeetingOpen] = useState(false)
  // Intelligent qualification gate — opened when a contact-made outcome (engaged)
  // is logged on an under-qualified lead. The log is blocked until it's filled.
  const [qualifyOpen, setQualifyOpen] = useState(false)
  const [engagedCallValues, setEngagedCallValues] = useState<EngagedCallValues>({ predictedClosingDate: "", notes: "" })
  const [lastResult, setLastResult] = useState<{
    flow: OutcomeFlow; projectionLabel?: string; triggerRecovery?: boolean; routedServerSide?: boolean
  } | null>(null)
  // Call-history "what happens" explainer (per historical attempt).
  const [historyDetail, setHistoryDetail] = useState<{ flow: OutcomeFlow; ctx: OutcomeContext } | null>(null)
  const [logSuccess, setLogSuccess] = useState<{ n: number; outcome: CallOutcome } | null>(null)
  useEffect(() => {
    if (!logSuccess) return
    const t = setTimeout(() => setLogSuccess(null), 5000)
    return () => clearTimeout(t)
  }, [logSuccess])

  const { mutateAsync: enterDrip } = useEnterDrip(lead.id)
  const { mutateAsync: sendRecovery, isPending: sendingRecovery } = useRecoveryWhatsapp(lead.id)

  const resetForm = () => {
    reset({ ...callAttemptDefaults, outcome: "" as CallOutcome, predictedClosingDate: autoPredictedClose })
    setReadyNow(false); setNiReason(""); setBoughtFromUs(null); setCallbackAt(""); setInterestLevel(lead.interestLevel ?? "")
  }

  // Provenance of the date the rep is submitting: 'manual' if they changed it from the
  // auto-derived pre-fill, else 'auto_track' (they confirmed the projection). The server
  // upgrades to 'drip_confirmed' when the customer had replied on WhatsApp.
  const closeSourceFor = (date: string): "manual" | "auto_track" =>
    (date || "") !== autoPredictedClose ? "manual" : "auto_track"

  const sendRecoveryWhatsApp = async () => {
    try {
      await sendRecovery({
        phone: lead.phone.replace(/\D/g, ""),
        dentistName: lead.name,
        equipmentInterest: lead.equipment,
      })
      toast.success("Recovery WhatsApp sent")
      setLastResult(null)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to send recovery WhatsApp")
    }
  }

  const onSubmit = async (values: CallAttemptValues) => {
    if (values.outcome === "not_interested" && !niReason) {
      toast.error("Pick a reason for ‘Not interested’")
      return
    }
    if (values.outcome === "not_interested" && niReason === "already_purchased" && boughtFromUs === null) {
      toast.error("Pick where they bought — from us or another brand")
      return
    }
    const submittedFlow = resolveFlow(values.outcome, { readyNow, niReason: niReason || undefined, attemptNumber })

    // A closing date that is past or more than a year away is usually a typo (wrong
    // year), so it is confirmed first. Checked for any date the telecaller typed, and
    // on an Engaged call also for an old date left as it was (it decides the track).
    if (values.predictedClosingDate && (values.outcome === "engaged" || closeSourceFor(values.predictedClosingDate) === "manual")) {
      const question = unusualDateQuestion(values.predictedClosingDate)
      if (question && !window.confirm(question)) return
    }

    // ENGAGED · "No — nurture": ALWAYS open the Qualification modal in nurture mode. It
    // captures/confirms qualification AND chooses the next route (Zoom or Drip) under
    // "Next Step Route" — which then opens the Zoom modal or enters the drip + logs the
    // call. (Handled by onNurtureRoute below.)
    if (values.outcome === "engaged" && !readyNow) {
      setEngagedCallValues({ predictedClosingDate: values.predictedClosingDate ?? "", notes: values.notes ?? "", predictedCloseSource: closeSourceFor(values.predictedClosingDate ?? "") })
      setNurtureQualifyOpen(true)
      return
    }

    // INTELLIGENT QUALIFICATION GATE — only for contact-made outcomes (engaged + Yes)
    // where the next step needs the data. The lead must be fully qualified before the
    // call can log: block and open the Qualification dialog. Unreachable outcomes
    // (no_response, wrong_number) never hit this — you can't qualify a no-answer.
    if (submittedFlow?.requiresQualification && !isFullyQualified) {
      toast.warning("Qualify this lead first — an ‘Engaged’ call can’t be logged until qualification is complete.")
      setQualifyOpen(true)
      return
    }

    // ENGAGED · "Yes — ready": physical-meeting details are MANDATORY before the call
    // logs. The modal books the physical meeting + named handover AND logs the engaged
    // attempt together.
    if (submittedFlow?.guidedAction === "open-meeting-modal") {
      setMeetingType("physical")
      setEngagedCallValues({ predictedClosingDate: values.predictedClosingDate ?? "", notes: values.notes ?? "", predictedCloseSource: closeSourceFor(values.predictedClosingDate ?? "") })
      setMeetingOpen(true)
      return
    }

    try {
      const body = {
        outcome: values.outcome,
        notes: values.notes,
        // Amendment 2 (Theme 4): only send a predicted close when one was entered —
        // not-interested outcomes may omit it (the server no longer forces a date there).
        // Tag its provenance so a manual override survives the drip's auto re-projection.
        ...(values.predictedClosingDate && values.outcome !== "dnd"
          ? { predicted_closing_date: values.predictedClosingDate, predicted_close_source: closeSourceFor(values.predictedClosingDate) }
          : {}),
        ...(values.outcome === "engaged" ? { ready_now: readyNow } : {}),
        ...(values.outcome === "not_interested" ? { not_interested_reason: niReason as NotInterestedReason } : {}),
        ...(values.outcome === "not_interested" && niReason === "already_purchased" && boughtFromUs !== null
          ? { bought_from_us: boughtFromUs }
          : {}),
        // datetime-local ("YYYY-MM-DDTHH:mm") → mysql datetime
        ...(values.outcome === "call_back_requested" && callbackAt
          ? { callback_at: callbackAt.replace("T", " ") + ":00" }
          : {}),
        ...(interestChanged ? { interest_level: interestLevel } : {}),
      }
      const res = await logAttempt(body)
      const routedServerSide = !!res.route
      toast.success(`Attempt #${res.attemptNumber} logged${res.route ? ` → ${res.route.replace(/_/g, " ")}` : ""}`)
      const movedMsg = retrackMessage(res.retrack)
      if (movedMsg) toast.info(movedMsg)
      setLogSuccess({ n: res.attemptNumber, outcome: values.outcome })
      if (res.predictedCloseSynced === false) {
        toast.warning("Predicted close saved, but the SAP push failed — it will need a re-sync.")
      }

      let projectionLabel: string | undefined
      // NURTURE: make the drip actually happen and capture the projected timeline. If
      // the server already entered it (routing on, route==='drip'), don't re-enter.
      if (submittedFlow?.guidedAction === "enter-drip" && res.route !== "drip") {
        if (!lead.timelineBucket) {
          toast.warning("Set a timeline in Qualification to enter the nurture drip.")
        } else {
          try {
            const drip = await enterDrip({ timelineBucket: lead.timelineBucket })
            if (drip?.projection) {
              const date = new Date(drip.projection.projectedCompletionAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
              projectionLabel = `Stage 1 of ${drip.projection.totalStages} · projected close ${date}`
            }
          } catch {
            toast.warning("Logged, but drip entry needs full qualification — retry from the Drip tab.")
          }
        }
      }

      if (submittedFlow) {
        setLastResult({ flow: submittedFlow, projectionLabel, triggerRecovery: !!res.triggerRecovery, routedServerSide })
      }
      resetForm()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to log attempt")
    }
  }

  // Engaged · "No — nurture": the qualification modal saved qualification and handed
  // back the chosen route. Zoom → open the Zoom modal (books Zoom + logs the engaged
  // call). Drip → log the engaged call, then enter the nurture drip on the chosen timeline.
  const onNurtureRoute = async (route: "online_meeting" | "drip_info", timeline: string) => {
    setNurtureQualifyOpen(false)
    if (route === "online_meeting") {
      setMeetingType("zoom")
      setMeetingOpen(true)
      return
    }
    try {
      const res = await logAttempt({
        outcome: "engaged",
        ready_now: false,
        ...(engagedCallValues.predictedClosingDate ? { predicted_closing_date: engagedCallValues.predictedClosingDate } : {}),
        ...(engagedCallValues.predictedCloseSource ? { predicted_close_source: engagedCallValues.predictedCloseSource } : {}),
        ...(interestChanged ? { interest_level: interestLevel } : {}),
        notes: engagedCallValues.notes,
      })
      toast.success(`Attempt #${res.attemptNumber} logged${res.route ? ` → ${res.route.replace(/_/g, " ")}` : ""}`)
      const movedMsg = retrackMessage(res.retrack)
      if (movedMsg) toast.info(movedMsg)
      setLogSuccess({ n: res.attemptNumber, outcome: "engaged" })
      let projectionLabel: string | undefined
      if (res.route !== "drip") {
        try {
          const drip = await enterDrip({ timelineBucket: timeline })
          if (drip?.projection) {
            const date = new Date(drip.projection.projectedCompletionAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
            projectionLabel = `Stage 1 of ${drip.projection.totalStages} · projected close ${date}`
          }
        } catch {
          toast.warning("Logged, but drip entry failed — retry from the Drip tab.")
        }
      }
      const flow = resolveFlow("engaged", { readyNow: false, attemptNumber })
      if (flow) setLastResult({ flow, projectionLabel, triggerRecovery: !!res.triggerRecovery, routedServerSide: !!res.route })
      resetForm()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to log attempt")
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Integrated qualification status + Update button + route CTA */}
      <QualificationStrip lead={lead} onNavigate={onNavigate} />

      {/* P6.7 — first-contact automation progress (when the campaign is active) */}
      <FirstContactStrip lead={lead} />

      {/* P6.5 — wrong-number recovery (shown when calling is locked by a wrong number) */}
      {callState.locked && <WrongNumberRecoveryCard lead={lead} />}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <PhoneCall className="size-4 text-primary" />
            Log Call Attempt
          </CardTitle>
          <CardDescription className="text-xs">
            Attempt #{lead.attempts.length + 1} for this lead
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Phone-verified prerequisite — POST /leads/:id/attempt is behind
              phoneVerifiedGate, so logging on an unverified lead 403s. Surface
              the requirement upfront instead of letting the submit fail. */}
          {!lead.phoneVerified && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-1.5">
              <XCircle className="size-3.5 text-destructive shrink-0" />
              <span className="text-[11px] text-destructive">
                Phone must be verified (header → Verify Phone) before logging a call attempt.
              </span>
            </div>
          )}
          {/* Smart Call Log lock — once "Wrong number" is logged the number is a
              dead contact; correcting Attempt #1 (below) or fixing the phone
              re-opens calling. */}
          {callState.locked && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">
              <Lock className="size-3.5 text-destructive shrink-0 mt-0.5" />
              <span className="text-[11px] text-destructive">{callState.lockReason}</span>
            </div>
          )}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
            <Controller
              control={control}
              name="outcome"
              render={({ field }) => (
                <div className="space-y-1.5">
                  <Label className="text-xs">Outcome</Label>
                  <Select value={field.value || ""} onValueChange={field.onChange} disabled={callState.locked}>
                    <SelectTrigger><SelectValue placeholder="Select outcome" /></SelectTrigger>
                    <SelectContent>
                      {/* Only outcomes that make sense given the call history —
                          e.g. "Wrong number" disappears once the lead's been reached. */}
                      {callState.allowed.map((key) => {
                        const cfg = OUTCOME_CONFIG[key]
                        return <SelectItem key={key} value={key}>{cfg.label}</SelectItem>
                      })}
                    </SelectContent>
                  </Select>
                  {errors.outcome && <p className="text-[11px] text-destructive">{errors.outcome.message}</p>}
                </div>
              )}
            />

            {/* Outcome-driven contextual preview — what this outcome will do, + a
                "Learn about this outcome" link to the full FE/BE flowchart. Reads the
                same registry the guided submit uses. */}
            {flow && (
              <div className="rounded-md border border-primary/20 bg-primary/5 p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground">{flow.title}</p>
                    <p className="text-[11px] text-muted-foreground">{flow.whatThisDoes}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="shrink-0 h-7 gap-1 text-[11px] text-primary"
                    onClick={() => setExplainerOpen(true)}
                  >
                    <BookOpen className="size-3.5" />
                    Learn about this outcome
                  </Button>
                </div>
                {flow.thresholds.length > 0 && (
                  <ul className="space-y-0.5">
                    {flow.thresholds.map((t, i) => (
                      <li key={i} className="flex gap-1.5 text-[10px] text-muted-foreground">
                        <span>•</span><span>{fillTokens(t, flowCtx)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* P6.1 — ENGAGED: ready for a PHYSICAL meeting now?
                  Yes → physical meeting + named handover (one step).
                  No  → opens the Qualification modal, where the rep chooses the nurture
                        route (Zoom consult or Drip) under "Next Step Route". */}
            {outcome === "engaged" && (
              <div className="space-y-1.5">
                <Label className="text-xs">Ready for a physical meeting now?</Label>
                <div className="grid grid-cols-2 gap-2">
                  {[{ v: true, l: "Yes — book physical meeting" }, { v: false, l: "No — nurture" }].map((o) => (
                    <button
                      key={String(o.v)}
                      type="button"
                      onClick={() => setReadyNow(o.v)}
                      className={cn(
                        "rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                        readyNow === o.v ? "border-primary bg-primary/10 text-primary" : "border-input hover:bg-muted",
                      )}
                    >
                      {o.l}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {readyNow
                    ? "Books the physical meeting and hands the lead to a named salesperson in the same step."
                    : "Opens qualification — pick a Zoom consult or the drip there."}
                </p>
              </div>
            )}

            {/* P6.2 — NOT INTERESTED: one-tap "Ask WHY" 3-way split */}
            {outcome === "not_interested" && (
              <div className="space-y-1.5">
                <Label className="text-xs">Why? <span className="text-destructive">*</span></Label>
                <div className="grid gap-2">
                  {NOT_INTERESTED_REASONS.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => { setNiReason(r.value); setBoughtFromUs(null) }}
                      className={cn(
                        "rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors",
                        niReason === r.value ? "border-primary bg-primary/10 text-primary" : "border-input hover:bg-muted",
                      )}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {outcome === "not_interested" && niReason === "already_purchased" && (
              <div className="space-y-1.5">
                <Label className="text-xs">Where did they buy? <span className="text-destructive">*</span></Label>
                <div className="grid gap-2">
                  {[
                    { value: true, label: "Bought from us" },
                    { value: false, label: "Bought from other" },
                  ].map((o) => (
                    <button
                      key={String(o.value)}
                      type="button"
                      onClick={() => setBoughtFromUs(o.value)}
                      className={cn(
                        "rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors",
                        boughtFromUs === o.value ? "border-primary bg-primary/10 text-primary" : "border-input hover:bg-muted",
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* P6.3 — CALL BACK: schedule + per-request retry count */}
            {outcome === "call_back_requested" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Callback time</Label>
                  {(lead.callbackRetryCount ?? 0) > 0 && (
                    <Badge variant="outline" className="text-[10px]">retry {lead.callbackRetryCount}/2</Badge>
                  )}
                </div>
                <Input type="datetime-local" value={callbackAt} onChange={(e) => setCallbackAt(e.target.value)} />
                <p className="text-[10px] text-muted-foreground">Leave blank to default to the next working evening slot.</p>
              </div>
            )}

            {/* Predicted closing date — Amendment 2 (Theme 4): required on every outcome
                EXCEPT "not interested". For not-interested it is hidden entirely on the
                genuine-no / already-purchased reasons, and OPTIONAL on timing/budget
                (the only path that may carry a non-forced date). Pushed to SAP on submit. */}
            {outcome !== "dnd" && (outcome !== "not_interested" || niReason === "timing_budget") && (
              <Controller
                control={control}
                name="predictedClosingDate"
                render={({ field }) => {
                  const optional = outcome === "not_interested" // timing/budget path
                  return (
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        Predicted closing date{" "}
                        {optional
                          ? <span className="text-muted-foreground">(optional)</span>
                          : <span className="text-destructive">*</span>}
                      </Label>
                      {/* Live SAP context — the lead's CURRENT predicted close, so the rep
                          knows what the field is pre-filled to and what it's changing from. */}
                      <div className="flex items-center gap-1.5 rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-[11px]">
                        <CalendarClock className="size-3 text-primary shrink-0" />
                        <span className="text-muted-foreground">Current (SAP):</span>
                        <span className="font-medium text-foreground">
                          {currentPredictedClose
                            ? new Date(currentPredictedClose).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
                            : "Not set"}
                        </span>
                        {currentPredictedClose && lead.sapLive === false && (
                          <span className="text-muted-foreground">· cached</span>
                        )}
                        {field.value && field.value !== currentPredictedClose && (
                          <span className="ml-auto text-primary">→ changing</span>
                        )}
                      </div>
                      <Input
                        type="date"
                        min={new Date().toISOString().slice(0, 10)}
                        value={field.value || ""}
                        onChange={field.onChange}
                        disabled={callState.locked}
                      />
                      <p className="text-[10px] text-muted-foreground">
                        {optional
                          ? "Optional for a timing/budget lead — if set, it syncs to SAP."
                          : "Auto-set from the drip/timeline — adjust only if the customer confirmed a different date. Synced to SAP."}
                      </p>
                      {errors.predictedClosingDate && (
                        <p className="text-[11px] text-destructive">{errors.predictedClosingDate.message}</p>
                      )}
                    </div>
                  )
                }}
              />
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Interest level <span className="text-muted-foreground">(optional)</span></Label>
                {interestChanged && <span className="text-[11px] text-primary">→ changing</span>}
              </div>
              <Select value={interestLevel} onValueChange={setInterestLevel}>
                <SelectTrigger><SelectValue placeholder="Set interest level" /></SelectTrigger>
                <SelectContent>
                  {INTEREST_LEVELS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">
                Pre-set to the saved level — change it if this call shifted how interested they are.
              </p>
            </div>

            <Controller
              control={control}
              name="notes"
              render={({ field }) => (
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {outcome === "dnd"
                      ? <>What did the doctor say? <span className="text-destructive">*</span></>
                      : "Notes (optional)"}
                  </Label>
                  <Textarea
                    {...field}
                    placeholder={outcome === "dnd"
                      ? "e.g. Doctor got angry, asked not to be called again"
                      : "Discussion notes, follow-up time, key points..."}
                    rows={3}
                  />
                  {errors.notes && <p className="text-[11px] text-destructive">{errors.notes.message}</p>}
                </div>
              )}
            />

            <button
              type="button"
              onClick={() => flagLead({ id: lead.id, flagged: !lead.flagged })}
              aria-pressed={!!lead.flagged}
              className={cn(
                "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition",
                lead.flagged ? "border-amber-500 bg-amber-500/10" : "border-border bg-card hover:bg-muted/40",
              )}
            >
              <span className="text-lg leading-none" aria-hidden>🚩</span>
              <span className="min-w-0">
                <span className={cn("block text-sm font-semibold", lead.flagged ? "text-amber-700" : "text-foreground")}>
                  {lead.flagged ? "Flagged as important" : "Mark as important"}
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {lead.flagged
                    ? "This lead is highlighted for the whole team — tap to remove the flag."
                    : "If this call could convert into a sale, flag it — the lead stays highlighted for the whole team."}
                </span>
              </span>
            </button>

            <div className="flex justify-end gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting || lead.crmLocked || !lead.phoneVerified || callState.locked}
                className="gap-1.5"
              >
                {lead.crmLocked || !lead.phoneVerified || callState.locked ? <Lock className="size-3.5" /> : <Send className="size-3.5" />}
                {lead.crmLocked ? "CRM Locked" : !lead.phoneVerified ? "Verify Phone First" : callState.locked ? "Calling Locked"
                  : flow?.guidedAction === "open-meeting-modal" ? "Schedule meeting & log"
                  : flow?.guidedAction === "enter-drip" ? "Enter nurture & log"
                  : "Log Attempt"}
              </Button>
            </div>
          </form>

          {logSuccess && (
            <div className="flex items-center gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-800 shadow-sm animate-in fade-in slide-in-from-bottom-2 dark:text-emerald-200">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <Check className="size-5" strokeWidth={3} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold leading-tight">Response recorded</p>
                <p className="text-xs opacity-90">Attempt #{logSuccess.n} logged · {OUTCOME_CONFIG[logSuccess.outcome]?.label ?? logSuccess.outcome}</p>
              </div>
              <button type="button" onClick={() => setLogSuccess(null)} className="shrink-0 rounded-md p-1 text-emerald-700/70 hover:text-emerald-800 dark:text-emerald-300/70">
                <XCircle className="size-4" />
              </button>
            </div>
          )}

          {/* Outcome-driven post-log result — shows what actually happened + next step. */}
          {lastResult && (
            <div className="rounded-md border bg-muted/30 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium">{lastResult.flow.title}</p>
                  <p className="text-[11px] text-muted-foreground">{lastResult.flow.whatThisDoes}</p>
                </div>
                <Button type="button" size="icon" variant="ghost" className="size-6 shrink-0" onClick={() => setLastResult(null)}>
                  <XCircle className="size-3.5" />
                </Button>
              </div>
              {lastResult.projectionLabel && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-foreground">
                  <Timer className="size-3.5 text-primary" />
                  <span>Entered nurture — {lastResult.projectionLabel}</span>
                  <Button type="button" size="sm" variant="link" className="h-auto p-0 text-[11px]" onClick={() => onNavigate?.("drip")}>View drip</Button>
                </div>
              )}
              {lastResult.triggerRecovery && (
                <Button type="button" size="sm" onClick={sendRecoveryWhatsApp} disabled={sendingRecovery} className="gap-1.5">
                  <MessageSquare className="size-3.5" />
                  {sendingRecovery ? "Sending…" : "Send recovery WhatsApp"}
                </Button>
              )}
              {!lastResult.routedServerSide && lastResult.flow.guidedAction === "none" && lastResult.flow.nodes.some((n) => n.gated === "ROUTE_OUTCOMES") && (
                <p className="text-[10px] text-muted-foreground">The downstream routing for this outcome activates at go-live.</p>
              )}
            </div>
          )}

          {/* Engaged → meeting: the atomic modal (books the chosen meeting + logs the call
              together). Physical for "ready", Zoom for the "nurture · Zoom" path. */}
          <MeetingChooserDialog
            open={meetingOpen}
            onOpenChange={setMeetingOpen}
            leadId={lead.id}
            address={lead.address}
            email={lead.email}
            isFullyQualified={isFullyQualified}
            callValues={engagedCallValues}
            meetingType={meetingType}
            onLogged={resetForm}
          />

          {/* Intelligent qualification gate — opened when an engaged call is logged on
              an under-qualified lead. Filling it lets the rep re-submit the log. */}
          <QualificationDialog open={qualifyOpen} onOpenChange={setQualifyOpen} lead={lead} />

          {/* Engaged · "No — nurture": qualify + choose the Zoom-vs-Drip route here, then
              act (open the Zoom modal or enter the drip + log the engaged call). */}
          <QualificationDialog
            open={nurtureQualifyOpen}
            onOpenChange={setNurtureQualifyOpen}
            lead={lead}
            engagedNurture={{ onRoute: onNurtureRoute }}
          />

          {/* "Learn about this outcome" — full FE/BE flowchart for the selected outcome. */}
          <OutcomeExplainerDialog
            open={explainerOpen}
            onOpenChange={setExplainerOpen}
            flow={flow}
            ctx={flowCtx}
          />

          {/* P6.4 — per-phase no-response guidance */}
          {(() => {
            const noResp = priorOutcomes.filter((o) => o === "no_response").length
            if (lead.attempts.length + 1 < 3 && noResp < 2) return null
            return (
              <Alert className="border-warning/30 bg-warning/5">
                <AlertTriangle className="size-4 text-warning" />
                <AlertDescription className="text-xs">
                  {noResp >= 3
                    ? "4th no-response exhausts first contact — the lead will be archived. Try an alternate slot or recovery WhatsApp."
                    : `Attempt #${lead.attempts.length + 1} (${noResp} no-response so far). Persist with spaced calls; the 4th unanswered call archives the lead.`}
                </AlertDescription>
              </Alert>
            )
          })()}
        </CardContent>
      </Card>

      {/* History */}
      <Card className="order-first">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <History className="size-4 text-muted-foreground" />
            Call History
            {(lead.pastAttempts?.length ?? 0) > 0 ? (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setHistTab("current")}
                  className={cn("rounded px-2 py-0.5 text-[10px] font-medium transition", histTab === "current" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}
                >
                  Current ({lead.attempts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistTab("past")}
                  className={cn("rounded px-2 py-0.5 text-[10px] font-medium transition", histTab === "past" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}
                >
                  Past ({lead.pastAttempts?.length ?? 0})
                </button>
              </div>
            ) : (
              <Badge variant="outline" className="ml-auto text-[10px]">
                {lead.attempts.length} attempts
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {lead.recoveryWhatsappSentAt && (
            <div className="mb-3 flex items-center gap-2 rounded-md border border-success/30 bg-success/5 px-3 py-1.5">
              <MessageSquare className="size-3.5 text-success shrink-0" />
              <span className="text-[11px] text-success">
                Recovery WhatsApp sent on {lead.recoveryWhatsappSentAt.toLocaleString()}
              </span>
            </div>
          )}
          {shownAttempts.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">{histTab === "past" ? "No past attempts" : "No attempts logged yet"}</p>
          ) : (
            <ol className="space-y-3">
              {shownAttempts.map((a) => {
                const cfg = OUTCOME_CONFIG[a.outcome as CallOutcome]
                const Icon = cfg.icon
                // Only the FIRST call attempt is correctable — a mis-logged
                // initial disposition. Later attempts stay read-only.
                const isFirstAttempt = firstAttempt && a.id === firstAttempt.id
                const canEdit = histTab === "current" && isFirstAttempt && !lead.crmLocked && lead.phoneVerified
                // Full call-log detail: what this outcome did + its reason + type.
                const effect = attemptEffect(a)
                const typeLabel = a.attemptType && a.attemptType !== "call" ? ATTEMPT_TYPE_LABEL[a.attemptType] : null
                return (
                  <li key={a.id} className="flex gap-3 text-sm">
                    <div className="flex flex-col items-center shrink-0">
                      <div className={cn("flex size-7 items-center justify-center rounded-full bg-muted", cfg.color)}>
                        <Icon className="size-3.5" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-medium">{a.attemptNumber > 0 ? `Attempt #${a.attemptNumber}` : "Activity"}</span>
                        <span className={cn("text-xs font-medium", cfg.color)}>· {cfg.label}</span>
                        {effect.reasonLabel && (
                          <Badge variant="outline" className="text-[9px] h-4 px-1 border-destructive/30 text-destructive">{effect.reasonLabel}</Badge>
                        )}
                        {typeLabel && (
                          <Badge variant="outline" className="text-[9px] h-4 px-1">{typeLabel}</Badge>
                        )}
                        {a.edited && (
                          <span className="text-[10px] text-muted-foreground/80 italic">· edited</span>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setEditTarget(a)}
                            className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition"
                          >
                            <Pencil className="size-3" />
                            Correct
                          </button>
                        )}
                      </div>
                      {/* Full timestamp + who logged it */}
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {a.attemptedAt.toLocaleString()} · by {a.attemptedBy}
                      </p>
                      {/* What this outcome did (with a Learn link to the full flow) */}
                      {effect.summary && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md bg-muted/40 px-2 py-1">
                          <span className="text-[11px] text-foreground">{effect.summary}</span>
                          {effect.flow && (
                            <button
                              type="button"
                              onClick={() => setHistoryDetail({ flow: effect.flow!, ctx: effect.ctx })}
                              className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
                            >
                              <BookOpen className="size-3" />
                              Learn
                            </button>
                          )}
                        </div>
                      )}
                      {/* Rep's notes for this call */}
                      {a.notes && (
                        <p className="text-xs text-muted-foreground mt-1">
                          <span className="font-medium text-foreground/70">Notes: </span>{a.notes}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      <ClosureCard
        opportunityDocEntry={Number(lead.id)}
        salesAssignedCode={lead.salesAssignedCode}
        salesAssignedName={lead.salesAssignedName}
      />

      {/* "What happens" explainer for a historical attempt (Call History → Learn). */}
      <OutcomeExplainerDialog
        open={!!historyDetail}
        onOpenChange={(o) => { if (!o) setHistoryDetail(null) }}
        flow={historyDetail?.flow ?? null}
        ctx={historyDetail?.ctx ?? { readyNow: false, attemptNumber: 1 }}
      />

      {/* Correct a mis-logged FIRST attempt (chain-validated). */}
      {editTarget && firstAttempt && (
        <EditFirstAttemptDialog
          leadId={lead.id}
          attempt={editTarget}
          laterOutcomes={priorOutcomes.slice(1)}
          onClose={() => setEditTarget(null)}
        />
      )}
    </div>
  )
}

// ─── Edit First Attempt — correct an initial mis-logged disposition ────────
// Only Attempt #1 is editable. The outcome choices are filtered to ones that
// keep the rest of the (immutable) chain legal, so a correction can never make
// the history self-contradictory. The backend re-checks the same rule.
function EditFirstAttemptDialog({
  leadId,
  attempt,
  laterOutcomes,
  onClose,
}: {
  leadId: string
  attempt: CallAttempt
  laterOutcomes: CallOutcome[]
  onClose: () => void
}) {
  const { mutateAsync: editAttempt, isPending } = useEditAttempt(leadId)
  const [outcome, setOutcome] = useState<CallOutcome>(attempt.outcome as CallOutcome)
  const [notes, setNotes] = useState(attempt.notes ?? "")

  // An outcome is selectable only if setting Attempt #1 to it doesn't contradict
  // any later attempt.
  const selectable = CALL_OUTCOMES.filter((o) => firstEditConflict(o, laterOutcomes) === null)

  const onSave = async () => {
    try {
      await editAttempt({ attemptId: attempt.id, outcome, notes: notes || undefined })
      toast.success("Attempt #1 corrected")
      onClose()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to correct the attempt")
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Correct Attempt #{attempt.attemptNumber}</DialogTitle>
          <DialogDescription className="text-xs">
            Only the first attempt can be corrected — fix a mis-logged outcome. Choices that would
            clash with later attempts are hidden.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label className="text-xs">Outcome</Label>
            <Select value={outcome} onValueChange={(v) => setOutcome(v as CallOutcome)}>
              <SelectTrigger><SelectValue placeholder="Select outcome" /></SelectTrigger>
              <SelectContent>
                {selectable.map((key) => (
                  <SelectItem key={key} value={key}>{OUTCOME_CONFIG[key].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Notes (optional)</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isPending}>Cancel</Button>
          <Button size="sm" onClick={onSave} disabled={isPending} className="gap-1.5">
            <Pencil className="size-3.5" />
            {isPending ? "Saving…" : "Save correction"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Qualification Strip — integrated into the Call Log tab ────────────────
// Compact, always-visible qualification status + an "Update Qualification"
// button (opens the same FullQualificationDialog the old tab used) + the
// route Next-Action CTA (Gap #10). Replaces the standalone Qualification tab.
function QualificationStrip({
  lead,
  onNavigate,
}: {
  lead: LeadDetail
  /** Switch the parent's active tab (used by the Next Action CTA). */
  onNavigate?: (tab: string) => void
}) {
  const [editOpen, setEditOpen] = useState(false)

  // Amendment 2 (Theme 3): ONE qualification bar — the union of every field, all
  // required. The old rapid/full two-meter split is gone; this is a single meter +
  // a single Qualified / Unqualified badge.
  const qualFields: { label: string; filled: boolean; hint?: string }[] = [
    { label: "Phone Verified", filled: lead.phoneVerified, hint: "Verify the lead's phone number before logging calls." },
    { label: "Decision Maker", filled: !!lead.decisionMaker, hint: "Who signs off on the purchase." },
    { label: "Dentist Type", filled: !!lead.dentistType, hint: "Type of dental practitioner." },
    { label: "Practice Type", filled: !!lead.practiceType, hint: "Solo / group / chain etc." },
    { label: "Timeline", filled: !!lead.timelineBucket, hint: "Purchase timeline (1 / 3 / 6+ months)." },
    { label: "Budget Range", filled: !!lead.budgetRange, hint: "Budget band for this lead." },
    { label: "Competitor", filled: !!lead.competitors, hint: "Competitor evaluated (or None)." },
    { label: "Funding Method", filled: !!lead.fundingMethod, hint: "Cash / loan / not sure." },
    { label: "Purchase Type", filled: !!lead.purchaseType, hint: "New setup / upgrade / replacement / expansion." },
    { label: "Route Decided", filled: !!lead.firstCallRoute && lead.firstCallRoute !== "pending", hint: "The next-step route chosen at qualification." },
  ]
  const completed = qualFields.filter((f) => f.filled).length
  const isQualified = completed === qualFields.length
  const progressPct = Math.round((completed / qualFields.length) * 100)
  const isRequalify = !!lead.requalifyPending

  return (
    <>
      <Card className="overflow-hidden">
        {/* Header — title, qualified/unqualified badge, Update button */}
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                <ShieldCheck className="size-4" />
              </div>
              <CardTitle className="text-sm">Qualification</CardTitle>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px]",
                  isQualified
                    ? "bg-success/10 text-success border-success/30"
                    : "bg-warning/10 text-warning border-warning/30",
                )}
              >
                {isQualified ? "Qualified" : "Unqualified"}
              </Badge>
              {isRequalify && (
                <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-700 border-amber-500/30">
                  Re-qualification pending
                </Badge>
              )}
            </div>
            <Button
              size="sm"
              variant={isQualified ? "outline" : "default"}
              className="gap-1.5"
              onClick={() => setEditOpen(true)}
            >
              <CheckCircle2 className="size-3.5" />
              {isRequalify ? "Re-Qualify" : "Update Qualification"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Phone-verified prerequisite — qualification can't complete without it */}
          {!lead.phoneVerified && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-1.5">
              <XCircle className="size-3.5 text-destructive shrink-0" />
              <span className="text-[11px] text-destructive">
                Phone must be verified (header → Verify Phone) before qualification can complete.
              </span>
            </div>
          )}

          {/* Single qualification meter */}
          <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium">Qualification</span>
              <span className="text-[11px] text-muted-foreground">
                {completed}/{qualFields.length} · {progressPct}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted-foreground/15">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  isQualified ? "bg-success" : "bg-primary",
                )}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Status pills — one per field, scannable at a glance */}
          <div className="flex flex-wrap gap-1.5">
            {qualFields.map((f) => (
              <span
                key={f.label}
                title={f.hint}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium",
                  f.filled
                    ? "border-success/30 bg-success/10 text-success"
                    : "border-muted-foreground/20 bg-muted/40 text-muted-foreground",
                )}
              >
                {f.filled ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
                {f.label}
              </span>
            ))}
          </div>

          <p className="text-[11px] text-muted-foreground">
            {isRequalify
              ? "Re-qualification clears the old answers — re-capture fresh. Projected close is set ≥ 6 months out."
              : "All qualification fields are required before scheduling a physical meeting."}
          </p>
        </CardContent>
      </Card>

      {/* Gap #10 — Route next action CTA (kept from the old Qualification tab) */}
      {lead.firstCallRoute && lead.firstCallRoute !== "pending" && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ChevronRight className="size-4" />
              </div>
              <div>
                <p className="text-sm font-medium">Next Action</p>
                <p className="text-xs text-muted-foreground">
                  {lead.firstCallRoute === "online_meeting" && "Schedule a Zoom meeting with the designer"}
                  {lead.firstCallRoute === "physical_meeting" && "Schedule a physical meeting (will hand off to sales)"}
                  {lead.firstCallRoute === "drip_info" && "Enter this lead into the nurture drip sequence"}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              className="gap-1.5"
              disabled={lead.crmLocked}
              onClick={() =>
                onNavigate?.(lead.firstCallRoute === "drip_info" ? "drip" : "meetings")
              }
            >
              {lead.crmLocked
                ? (<><Lock className="size-3.5" /> CRM Locked</>)
                : (<>
                    {lead.firstCallRoute === "online_meeting" && (<><Video className="size-3.5" /> Schedule Zoom</>)}
                    {lead.firstCallRoute === "physical_meeting" && (<><MapPinned className="size-3.5" /> Schedule Physical</>)}
                    {lead.firstCallRoute === "drip_info" && (<><Timer className="size-3.5" /> Enter Drip</>)}
                  </>)
              }
            </Button>
          </CardContent>
        </Card>
      )}

      <QualificationDialog open={editOpen} onOpenChange={setEditOpen} lead={lead} />
    </>
  )
}

// SOP §3: 3-tier timeline options. Urgency rank enforces the "salespeople cannot
// downgrade" rule on the frontend (backend enforces too). Used by the timeline editor.
const TIMELINE_OPTIONS = [
  { value: "1_month",       label: "1 Month",   urgency: 3 },
  { value: "3_months",      label: "3 Months",  urgency: 2 },
  { value: "6_plus_months", label: "6+ Months", urgency: 1 },
] as const

// Amendment 2 (Theme 3) — single qualification dialog. Wraps the ONE union
// qualification bar (RapidQualificationForm). On a re-qualification-pending lead it
// opens BLANK (re-qual clears the old answers); otherwise it pre-fills from the lead so
// the rep only fills the gaps. Backend floors a re-qual's predicted close at >= 6 months.
function QualificationDialog({
  open,
  onOpenChange,
  lead,
  engagedNurture,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  lead: LeadDetail
  /** Engaged · "No — nurture": restrict routes to Zoom + Drip and hand the choice back. */
  engagedNurture?: { onRoute: (route: "online_meeting" | "drip_info", timeline: string) => void }
}) {
  const isRequalify = !!lead.requalifyPending
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>{isRequalify ? "Re-Qualification" : "Qualification"}</DialogTitle>
          <DialogDescription>Single qualification bar — all fields required.</DialogDescription>
        </DialogHeader>
        <RapidQualificationForm
          leadId={lead.id}
          lead={{ name: lead.name, phone: lead.phone, equipment: lead.equipment }}
          requalify={isRequalify}
          engagedNurture={engagedNurture}
          defaults={{
            phoneVerified: lead.phoneVerified ? true : undefined,
            decisionMaker: lead.decisionMaker ?? "",
            dentistType: lead.dentistType ?? "",
            practiceType: lead.practiceType ?? "",
            timeline: lead.timelineBucket ?? "",
            budgetRange: lead.budgetRange ?? "",
            competitors: lead.competitors ?? "",
            fundingMethod: lead.fundingMethod ?? "",
            purchaseType: lead.purchaseType ?? "",
            route: lead.firstCallRoute && lead.firstCallRoute !== "pending" ? lead.firstCallRoute : "",
          }}
          onQualified={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

// ─── Inbound WhatsApp Replies Tab (P6.6) ───────────────────────────────
// Classifier intent → chip styling. Same four intents the backend classifier
// and the reclassify endpoint accept (stop|meeting|zoom|vague).
const INTENT_CONFIG: Record<
  InboundReply["intent"],
  { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }
> = {
  meeting: { label: "Meeting request",         icon: MapPinned,     cls: "border-success/30 bg-success/10 text-success" },
  zoom:    { label: "Changed details / Zoom",  icon: Video,         cls: "border-sky-500/30 bg-sky-500/10 text-sky-700" },
  vague:   { label: "Unclear",                 icon: MessageSquare, cls: "border-warning/30 bg-warning/10 text-warning" },
  stop:    { label: "Opt-out (STOP)",          icon: XCircle,       cls: "border-destructive/40 bg-destructive/10 text-destructive" },
}
const INBOUND_INTENTS = ["meeting", "zoom", "vague", "stop"] as const

const OUTBOUND_KIND_LABEL: Record<WhatsappOutbound["kind"], string> = {
  manual: "You",
  recovery: "Recovery template",
  drip: "Drip message",
  quotation: "Quotation",
  meeting: "Meeting confirmation",
  sales_nudge: "Sales reminder",
  marketing: "Offer campaign",
  dispatch: "Dispatch update",
  service: "Service update",
}

function inboundEmptyLabel(msgType?: string | null): string {
  if (msgType === "unsupported") return "(attachment couldn't be received — ask them to resend)"
  const mediaish = ["image", "video", "audio", "voice", "document", "sticker"]
  if (msgType && mediaish.includes(msgType)) return `(${msgType} — attachment unavailable)`
  return "(no text content)"
}

function WaMedia({ id, mime, msgType, caption }: { id: string; mime?: string | null; msgType?: string | null; caption?: string }) {
  const url = apiUrl(`/whatsapp/media/${id}`)
  const isImg = msgType === "image" || msgType === "sticker" || (!!mime && mime.startsWith("image/"))
  const isVid = msgType === "video" || (!!mime && mime.startsWith("video/"))
  const isAud = msgType === "audio" || msgType === "voice" || (!!mime && mime.startsWith("audio/"))
  return (
    <div className="space-y-1">
      {isImg ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt="attachment" className="block max-h-60 max-w-full rounded-lg" />
        </a>
      ) : isVid ? (
        <video src={url} controls className="max-h-64 max-w-full rounded-lg" />
      ) : isAud ? (
        <audio src={url} controls className="w-56" />
      ) : (
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
          <Paperclip className="size-3.5" /> Download {msgType || "file"}
        </a>
      )}
      {caption ? <p className="text-sm whitespace-pre-wrap break-words">{caption}</p> : null}
    </div>
  )
}

// Customer reply bubble (left): the message, its auto-classified intent chip, and a
// one-tap manual classifier override (P6.14) — correcting the intent re-routes the
// lead server-side (and STOP archives + opts out).
function InboundBubble({
  m, onReclassify, disabled,
}: { m: InboundReply; onReclassify: (id: number, intent: InboundReply["intent"]) => void; disabled: boolean }) {
  const cfg = INTENT_CONFIG[m.intent]
  const Icon = cfg.icon
  return (
    <div className="space-y-1">
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-muted px-3 py-2">
        {m.mediaId ? (
          <WaMedia id={m.mediaId} mime={m.mediaMime} msgType={m.msgType} caption={m.body} />
        ) : (
          <p className="text-sm whitespace-pre-wrap break-words">
            {m.body || <span className="italic text-muted-foreground">{inboundEmptyLabel(m.msgType)}</span>}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-1">
        <span className="text-[10px] text-muted-foreground">{m.receivedAt.toLocaleString()}</span>
        <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium", cfg.cls)}>
          <Icon className="size-3" />{cfg.label}
        </span>
        <Select value={m.intent} onValueChange={(v) => onReclassify(m.id, v as InboundReply["intent"])} disabled={disabled}>
          <SelectTrigger className="h-6 w-auto gap-1 px-2 text-[10px]" aria-label="Reclassify intent">
            <Pencil className="size-3" />
          </SelectTrigger>
          <SelectContent>
            {INBOUND_INTENTS.map((o) => (
              <SelectItem key={o} value={o} className="text-xs">{INTENT_CONFIG[o].label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

// Our outbound bubble (right): a manual free-text reply (filled) or a system template
// send the customer received (outlined). Footer shows sender, time + delivery receipt.
function OutboundBubble({ m }: { m: WhatsappOutbound }) {
  const isFreeText = m.kind === "manual" && !m.message
  const receipt = m.readAt ? "Read" : m.deliveredAt ? "Delivered" : "Sent"
  const ReceiptIcon = m.readAt || m.deliveredAt ? CheckCheck : Check
  const msg = m.message
  const hasDoc = !!(msg?.documentUrl || msg?.headerFormat === "DOCUMENT")
  return (
    <div className="flex flex-col items-end space-y-1">
      <div className={cn(
        "max-w-[85%] rounded-2xl rounded-tr-sm px-3 py-2",
        isFreeText ? "bg-primary text-primary-foreground" : "border bg-background",
      )}>
        {isFreeText ? (
          <p className="text-sm whitespace-pre-wrap break-words">
            {m.text || <span className="italic opacity-80">(no text)</span>}
          </p>
        ) : (
          <div className="space-y-1.5 text-xs">
            <p>
              <span className="font-medium">{OUTBOUND_KIND_LABEL[m.kind]}</span>
              {m.templateName && <span className="text-muted-foreground"> · {m.templateName}</span>}
            </p>
            {m.kind === "quotation" && (
              <span className={cn(
                "inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                m.toSales ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-600" : "border-success/30 bg-success/10 text-success",
              )}>
                → {m.toSales ? `Sales employee${m.sentToName ? `: ${m.sentToName}` : ""}` : "Customer"}
              </span>
            )}
            {hasDoc && (
              <a
                href={msg?.documentUrl || undefined}
                target="_blank"
                rel="noreferrer"
                className="flex max-w-full items-center gap-1.5 rounded-md border bg-muted/40 px-2 py-1 text-[11px] hover:bg-muted"
              >
                <FileText className="size-3.5 shrink-0" />
                <span className="truncate">{msg?.documentName || "Attachment.pdf"}</span>
              </a>
            )}
            {m.text && <p className="whitespace-pre-wrap break-words text-foreground/90">{m.text}</p>}
            {msg?.footer && <p className="text-[10px] text-muted-foreground">{msg.footer}</p>}
            {msg?.buttons && msg.buttons.length > 0 && (
              <div className="mt-1 flex flex-col gap-1 border-t pt-1.5">
                {msg.buttons.map((b, i) => (
                  <div
                    key={i}
                    title="Customer's WhatsApp button — preview only"
                    className="flex items-center justify-center gap-1 rounded-md border bg-muted/30 px-2 py-1 text-[11px] font-medium text-muted-foreground opacity-70"
                  >
                    {b.type === "URL" && <ExternalLink className="size-3" />}
                    {b.type === "PHONE_NUMBER" && <Phone className="size-3" />}
                    {b.text || b.url || b.phoneNumber || "Button"}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5 pr-1 text-[10px] text-muted-foreground">
        {m.sentBy && <span><span className="font-semibold" style={{ color: repColor(m.sentBy) }}>{m.sentBy}</span> ·</span>}
        <span>{m.sentAt.toLocaleString()}</span>
        <span className={cn("inline-flex items-center gap-0.5", m.readAt ? "text-sky-500" : "")}>
          <ReceiptIcon className="size-3" />{receipt}
        </span>
      </div>
    </div>
  )
}

// Two-way WhatsApp conversation: the full inbound + outbound thread as chat bubbles,
// with a composer to reply directly from the dashboard. Free text is only permitted
// inside Meta's 24h customer-care window (composer disabled + notice otherwise).
// Sales-rep thread bubble — our message out (right) and the rep's reply in (left).
function SalesBubble({ text, at, inbound, sentBy, toCoordinator, coordinatorName }: { text: string | null; at: Date; inbound?: boolean; sentBy?: string | null; toCoordinator?: boolean; coordinatorName?: string | null }) {
  const outLabel = toCoordinator
    ? `Reminder → coordinator${coordinatorName ? `: ${coordinatorName}` : ""}`
    : sentBy && sentBy !== "system" ? "You → sales rep" : "Reminder → sales rep"
  return (
    <div className={cn("flex", inbound ? "justify-start" : "justify-end")}>
      <div className={cn("max-w-[85%] rounded-lg px-3 py-2 text-xs", inbound ? "border bg-muted text-foreground" : "border border-indigo-500/20 bg-indigo-500/10 text-foreground")}>
        <div className="mb-0.5 text-[10px] font-medium text-muted-foreground">{inbound ? "Sales rep replied" : outLabel}</div>
        <div className="whitespace-pre-wrap break-words">{text || "—"}</div>
        <div className="mt-1 text-[10px] text-muted-foreground">{at.toLocaleString()}</div>
      </div>
    </div>
  )
}

// Exported so the calls-due/pipeline cockpit panel mounts the exact same Replies surface.
export function InboundRepliesTab({ lead }: { lead: LeadDetail }) {
  const { mutateAsync: reclassify, isPending: reclassifying } = useReclassifyInbound(lead.id)
  const { mutate: ackReplies } = useAckReplies(lead.id)
  const { mutateAsync: sendReply, isPending: sending } = useSendReply(lead.id)
  const { mutateAsync: sendSalesReply, isPending: sendingSales } = useSendSalesReply(lead.id)
  const [draft, setDraft] = useState("")
  const [salesDraft, setSalesDraft] = useState("")
  const qc = useQueryClient()

  const [tab, setTab] = useState<"doctor" | "sales">("doctor")

  const allInbound = lead.inbound ?? []
  const allOutbound = lead.whatsappOutbound ?? []
  // Split the doctor (customer) conversation from the sales-rep nudge thread so each gets its own tab.
  const inbound = allInbound.filter((m) => !m.fromSales)
  const outbound = allOutbound.filter((m) => m.kind !== "sales_nudge" && !m.toSales)
  const salesInbound = allInbound.filter((m) => m.fromSales)
  const salesOutbound = allOutbound.filter((m) => m.kind === "sales_nudge" || m.toSales)

  const buildThread = (
    ins: InboundReply[],
    outs: WhatsappOutbound[],
    p: string,
  ): Array<
    | { side: "in"; at: Date; key: string; reply: InboundReply }
    | { side: "out"; at: Date; key: string; msg: WhatsappOutbound }
  > =>
    [
      ...ins.map((m) => ({ side: "in" as const, at: m.receivedAt, key: `${p}in-${m.id}`, reply: m })),
      ...outs.map((m) => ({ side: "out" as const, at: m.sentAt, key: `${p}out-${m.id}`, msg: m })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime())

  const thread = buildThread(inbound, outbound, "")
  const salesThread = buildThread(salesInbound, salesOutbound, "s")

  const threadRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = threadRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [tab, thread.length, salesThread.length])

  // Awaiting = latest non-STOP inbound with no manual reply nor engaged call logged after it.
  const lastInbound = inbound.reduce<InboundReply | null>((acc, m) => (!acc || m.receivedAt > acc.receivedAt ? m : acc), null)
  const lastManualOut = outbound.reduce<Date | null>((acc, m) => (m.kind === "manual" && (!acc || m.sentAt > acc) ? m.sentAt : acc), null)
  const lastEngagedCall = lead.attempts.reduce<Date | null>(
    (acc, a) => (a.outcome === "engaged" && (a.attemptType === "call" || a.attemptType === "retry_call") && (!acc || a.attemptedAt > acc) ? a.attemptedAt : acc),
    null,
  )
  const respondedAt = [lastManualOut, lastEngagedCall].reduce<Date | null>((acc, d) => (d && (!acc || d > acc) ? d : acc), null)
  const awaiting = !!lastInbound && lastInbound.intent !== "stop" && (!respondedAt || lastInbound.receivedAt > respondedAt)

  // 24h customer-care window — Meta only allows free text within 24h of the last inbound.
  // Basis = the actual latest inbound in the thread (falls back to the denormalized
  // lead.lastInboundAt), so the gate is right even when that column is stale/null.
  const windowBasis = lastInbound?.receivedAt ?? (lead.lastInboundAt ? new Date(lead.lastInboundAt) : null)
  const windowOpen = windowBasis ? Date.now() - windowBasis.getTime() <= 24 * 3600_000 : false
  const optedOut = !!lead.whatsappOptedOut
  const noPhone = !lead.phone || lead.phone === "—"
  const canSend = windowOpen && !optedOut && !noPhone

  const lastSalesInbound = salesInbound.reduce<InboundReply | null>((acc, m) => (!acc || m.receivedAt > acc.receivedAt ? m : acc), null)
  const salesWindowOpen = lastSalesInbound ? Date.now() - lastSalesInbound.receivedAt.getTime() <= 24 * 3600_000 : false

  // Opening the thread = the rep has READ the replies (clears the unread badge). It does
  // NOT clear the awaiting-reply count — only sending a reply does (server-side).
  useEffect(() => {
    if (inbound.length) ackReplies()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id])

  const onReclassify = async (inboundId: number, intent: InboundReply["intent"]) => {
    try {
      const res = await reclassify({ inboundId, intent })
      if (res.unchanged) { toast.info("Already classified that way"); return }
      toast.success(intent === "stop" ? "Reclassified as opt-out — lead archived" : `Reclassified as ${INTENT_CONFIG[intent].label}`)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to reclassify")
    }
  }

  const onSend = async () => {
    const text = draft.trim()
    if (!text || !canSend) return
    try {
      const res = await sendReply({ text })
      setDraft("")
      toast.success(res.dryRun ? "Reply queued (dry-run — see backend logs)" : "Reply sent to customer")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to send the reply")
    }
  }

  const onSendSales = async () => {
    const text = salesDraft.trim()
    if (!text || !salesWindowOpen) return
    try {
      const res = await sendSalesReply({ text })
      setSalesDraft("")
      toast.success(res.dryRun ? "Message queued (dry-run — see backend logs)" : "Message sent to the sales rep")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to message the sales rep")
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <MessageSquare className="size-4 text-primary" /> WhatsApp Conversation
          {awaiting && (
            <Badge className="gap-1 bg-amber-500/15 text-amber-600 border-amber-500/30 text-[10px]">Needs reply</Badge>
          )}
          <Badge variant="outline" className="ml-auto text-[10px]">
            {thread.length} message{thread.length === 1 ? "" : "s"}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          The full WhatsApp thread with the customer. Reply directly below — and correct an
          auto-classified intent if the classifier got it wrong (it re-routes the lead).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-1.5 rounded-lg border bg-muted/30 p-1">
          <button
            type="button"
            onClick={() => setTab("doctor")}
            className={cn("flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors", tab === "doctor" ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground")}
          >
            Doctor{thread.length ? ` (${thread.length})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setTab("sales")}
            className={cn("flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors", tab === "sales" ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground")}
          >
            Sales employee{salesThread.length ? ` (${salesThread.length})` : ""}
          </button>
        </div>

        {tab === "sales" ? (
          salesThread.length === 0 ? (
            <div className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
              No sales-employee messages yet. Quotations you send to the sales rep appear here.
            </div>
          ) : (
            <div ref={threadRef} className="space-y-3 max-h-[52vh] overflow-y-auto overflow-x-hidden pr-1">
              {salesThread.map((item) =>
                item.side === "in" ? (
                  <SalesBubble key={item.key} text={item.reply.body} at={item.at} inbound />
                ) : item.msg.kind === "quotation" ? (
                  <OutboundBubble key={item.key} m={item.msg} />
                ) : (
                  <SalesBubble key={item.key} text={item.msg.text || item.msg.templateName} at={item.at} sentBy={item.msg.sentBy} toCoordinator={item.msg.toCoordinator} coordinatorName={item.msg.coordinatorName} />
                ),
              )}
            </div>
          )
        ) : thread.length === 0 ? (
          <div className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
            No WhatsApp messages yet. Sent templates and customer replies will appear here.
          </div>
        ) : (
          <div ref={threadRef} className="space-y-3 max-h-[52vh] overflow-y-auto overflow-x-hidden pr-1">
            {thread.map((item) =>
              item.side === "in" ? (
                <InboundBubble key={item.key} m={item.reply} onReclassify={onReclassify} disabled={reclassifying} />
              ) : (
                <OutboundBubble key={item.key} m={item.msg} />
              ),
            )}
          </div>
        )}

        {/* Composer — Doctor tab: free text to the customer */}
        {tab === "doctor" && (
        <div className="space-y-2 border-t pt-3">
          {optedOut ? (
            <p className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[11px] text-destructive">
              <XCircle className="size-3.5 shrink-0" /> Customer opted out of WhatsApp — replies are disabled.
            </p>
          ) : noPhone ? (
            <p className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-[11px] text-warning">
              <AlertTriangle className="size-3.5 shrink-0" /> No phone number on file — add one to message this customer.
            </p>
          ) : !windowOpen ? (
            <p className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-[11px] text-warning">
              <Clock className="size-3.5 shrink-0" />
              24h reply window closed{windowBasis ? ` (last reply ${windowBasis.toLocaleString()})` : ""} — the customer must message again before you can send free text.
            </p>
          ) : (
            <p className="flex items-center gap-2 text-[11px] text-success">
              <Clock className="size-3.5 shrink-0" /> Reply window open — free text allowed for 24h after the customer's last message.
            </p>
          )}
          <div className="flex items-end gap-2">
            <SendRecoveryButton
              leadId={lead.id}
              phone={!noPhone ? lead.phone : undefined}
              dentistName={lead.name}
              equipmentInterest={lead.equipment}
              iconOnly
              variant="outline"
              className="shrink-0"
              disabled={optedOut || noPhone}
              onSent={() => qc.invalidateQueries({ queryKey: leadKeys.fullDetail(String(lead.id)) })}
            />
            <SendCatalogueButton
              leadId={lead.id}
              phone={!noPhone ? lead.phone : undefined}
              iconOnly
              variant="outline"
              className="shrink-0"
              disabled={optedOut || noPhone}
              onSent={() => qc.invalidateQueries({ queryKey: leadKeys.fullDetail(String(lead.id)) })}
            />
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend() }
              }}
              placeholder={canSend ? "Type a reply…  (Enter to send, Shift+Enter for a new line)" : "Replies disabled"}
              disabled={!canSend || sending}
              rows={2}
              className="min-h-[44px] resize-none text-sm"
            />
            <Button
              type="button"
              size="icon"
              onClick={onSend}
              disabled={!canSend || sending || !draft.trim()}
              aria-label="Send reply"
            >
              <Send className="size-4" />
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            The “tried to call” and catalogue buttons send approved templates — they work even when the 24h reply window is closed.
          </p>
        </div>
        )}

        {/* Composer — Sales-employee tab: free text to the assigned sales rep */}
        {tab === "sales" && (
        <div className="space-y-2 border-t pt-3">
          {!salesWindowOpen ? (
            <p className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-[11px] text-warning">
              <Clock className="size-3.5 shrink-0" />
              {lastSalesInbound
                ? `24h reply window closed (last reply ${lastSalesInbound.receivedAt.toLocaleString()}) — the sales rep must message you again before you can send free text.`
                : "The sales rep hasn't replied yet — free text opens for 24h once they message you back on a reminder."}
            </p>
          ) : (
            <p className="flex items-center gap-2 text-[11px] text-success">
              <Clock className="size-3.5 shrink-0" /> Reply window open — free text allowed for 24h after the rep's last message.
            </p>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              value={salesDraft}
              onChange={(e) => setSalesDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSendSales() }
              }}
              placeholder={salesWindowOpen ? "Message the sales rep…  (Enter to send, Shift+Enter for a new line)" : "Replies disabled"}
              disabled={!salesWindowOpen || sendingSales}
              rows={2}
              className="min-h-[44px] resize-none text-sm"
            />
            <Button
              type="button"
              size="icon"
              onClick={onSendSales}
              disabled={!salesWindowOpen || sendingSales || !salesDraft.trim()}
              aria-label="Message sales rep"
            >
              <Send className="size-4" />
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Goes to the rep assigned to this lead on WhatsApp — recorded here in the Sales-employee thread.
          </p>
        </div>
        )}
      </CardContent>
    </Card>
  )
}

// Issue 4 — the full end-to-end nurture sequence per track (day offset + channel +
// label), mirroring the backend DRIP_CONTENT/TRACK_CADENCE plan. Rendered as a
// timeline so the rep can see every stage (sent / next / upcoming), not just the
// next message.
const DRIP_SEQUENCE: Record<string, { day: number; channel: "call" | "whatsapp"; label: string }[]> = {
  "1_month": [
    { day: 0, channel: "call", label: "Anchor call — warm re-open" },
    { day: 1, channel: "whatsapp", label: "Recap + brochure" },
    { day: 2, channel: "call", label: "Nudge call — handle the captured objection" },
    { day: 3, channel: "whatsapp", label: "Social proof — nearby clinic runs Chesa" },
    { day: 6, channel: "call", label: "Decision call — offer a meeting" },
    { day: 9, channel: "whatsapp", label: "Offer — EMI / financing + demo slot" },
    { day: 12, channel: "call", label: "Last-value call — final objections" },
    { day: 15, channel: "whatsapp", label: "Soft close — demo slot held this week" },
    { day: 17, channel: "whatsapp", label: "Break-up — pausing your enquiry" },
  ],
  "3_month": [
    { day: 0, channel: "call", label: "Anchor call — confirm 3-month timeline" },
    { day: 5, channel: "whatsapp", label: "Catalogue — models & specifications" },
    { day: 10, channel: "whatsapp", label: "Education — ROI / value" },
    { day: 15, channel: "whatsapp", label: "Education — clinic story" },
    { day: 20, channel: "whatsapp", label: "Education — comparison guide" },
    { day: 25, channel: "call", label: "Check-in call — timeline / budget" },
    { day: 30, channel: "whatsapp", label: "Decision help — compare vs other options" },
    { day: 35, channel: "whatsapp", label: "Demo — see it in action" },
    { day: 40, channel: "whatsapp", label: "Build value — feature spotlight" },
    { day: 45, channel: "whatsapp", label: "Offer — EMI / financing" },
    { day: 50, channel: "call", label: "Mid-cycle call — objections / Zoom walkthrough" },
    { day: 55, channel: "whatsapp", label: "Invite — live demo / walkthrough" },
    { day: 60, channel: "whatsapp", label: "Soft close — next-step reminder" },
    { day: 61, channel: "call", label: "Closing · Visit-booking call — lock a visit" },
    { day: 62, channel: "whatsapp", label: "Closing · value recap" },
    { day: 63, channel: "call", label: "Closing · Objection-handling call" },
    { day: 64, channel: "whatsapp", label: "Closing · case-study proof" },
    { day: 67, channel: "call", label: "Closing · Decision call — offer a meeting" },
    { day: 70, channel: "whatsapp", label: "Closing · offer — seasonal / financing" },
    { day: 73, channel: "call", label: "Closing · Final-offer call — present the offer" },
    { day: 76, channel: "whatsapp", label: "Closing · soft close — demo / quote this week" },
    { day: 78, channel: "whatsapp", label: "Break-up — pausing your enquiry" },
  ],
  "6_plus_month": [
    { day: 0, channel: "whatsapp", label: "Re-open — low pressure, no rush" },
    { day: 14, channel: "whatsapp", label: "Educate — what lasts (service, upkeep)" },
    { day: 28, channel: "whatsapp", label: "Planning tip — no ask" },
    { day: 42, channel: "call", label: "Check-in call — still ~6 months out?" },
    { day: 56, channel: "whatsapp", label: "Update — new models in the range" },
    { day: 70, channel: "whatsapp", label: "Invite — demo / walkthrough (early)" },
    { day: 84, channel: "whatsapp", label: "Gentle reminder — here when planning starts" },
    { day: 90, channel: "call", label: "3-month pace · check-in call — timeline firming up?" },
    { day: 95, channel: "whatsapp", label: "3-month pace · catalogue — models & specs" },
    { day: 100, channel: "whatsapp", label: "3-month pace · ROI / value" },
    { day: 105, channel: "whatsapp", label: "3-month pace · clinic story" },
    { day: 110, channel: "whatsapp", label: "3-month pace · comparison guide" },
    { day: 115, channel: "call", label: "3-month pace · check-in call — budget / approvals" },
    { day: 120, channel: "whatsapp", label: "3-month pace · compare vs other options" },
    { day: 125, channel: "whatsapp", label: "3-month pace · demo invite" },
    { day: 130, channel: "whatsapp", label: "3-month pace · feature spotlight" },
    { day: 135, channel: "whatsapp", label: "3-month pace · EMI / financing" },
    { day: 140, channel: "call", label: "3-month pace · mid-cycle call — objections / Zoom" },
    { day: 145, channel: "whatsapp", label: "3-month pace · event invite" },
    { day: 150, channel: "whatsapp", label: "3-month pace · next-step reminder" },
    { day: 151, channel: "call", label: "Closing · Visit-booking call — lock a visit" },
    { day: 152, channel: "whatsapp", label: "Closing · value recap" },
    { day: 153, channel: "call", label: "Closing · Objection-handling call" },
    { day: 154, channel: "whatsapp", label: "Closing · case-study proof" },
    { day: 157, channel: "call", label: "Closing · Decision call — offer a meeting" },
    { day: 160, channel: "whatsapp", label: "Closing · offer — today's value" },
    { day: 163, channel: "call", label: "Closing · Final-offer call — present the offer" },
    { day: 166, channel: "whatsapp", label: "Closing · financing — when the timing's right" },
    { day: 168, channel: "whatsapp", label: "Break-up — pausing your enquiry" },
  ],
}

const SPRINT_START: Record<string, number> = {
  "3_month": 13,
  "6_plus_month": 20,
}

const RAMP_START: Record<string, number> = {
  "6_plus_month": 7,
}

// ─── Drip Tab — Gap #6: DripStateBadge + Gap #7: Manual Exit ───────────
const shortDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : ""
const shortDateTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""

/**
 * Drip track history: every track the lead has been on in order, what went out on each
 * (with dates), each switch (when, from → to, why, closing date, where it continued), and
 * for the current track what goes next. Shown only once the lead has switched track.
 */
function DripTrackHistory({ lead }: { lead: LeadDetail }) {
  const switches = lead.dripRetracks ?? []
  if (!switches.length || !lead.dripTrack) return null
  const seqLabel = (track: string, i: number) => DRIP_SEQUENCE[track]?.[i]?.label ?? `Message #${i + 1}`
  const seqLen = (track: string) => DRIP_SEQUENCE[track]?.length ?? 0
  const nextIdx = lead.dripMessageIndex ?? 0
  const upcoming = (DRIP_SEQUENCE[lead.dripTrack] ?? []).slice(nextIdx, nextIdx + 4)

  return (
    <div className="rounded-md border border-violet-500/30 bg-violet-500/5 p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-violet-800">
        <History className="size-3.5" />Track history — {switches.length} switch{switches.length === 1 ? "" : "es"} by closing date
      </p>
      <ol className="relative space-y-2 border-l-2 border-violet-500/30 pl-4">
        {switches.map((r, k) => {
          const prev = r.previous
          const items = prev
            ? [
                ...prev.sends.map((x) => ({ index: x.index, at: x.sentAt, call: false })),
                ...prev.calls.map((x) => ({ index: x.index, at: x.at, call: true })),
              ].sort((a, b) => a.index - b.index)
            : []
          return (
            <Fragment key={k}>
              {/* the old track stretch */}
              <li className="relative">
                <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-muted-foreground/50" />
                <p className="text-xs font-medium">
                  {dripTrackName(r.fromTrack)} track
                  <span className="font-normal text-muted-foreground">
                    {prev?.startedAt ? ` · ${shortDate(prev.startedAt)} → ${shortDate(r.at)}` : ` · until ${shortDate(r.at)}`}
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {r.fromIndex != null && r.fromIndex > 0
                    ? `Reached #${r.fromIndex} of ${seqLen(r.fromTrack)}`
                    : "Moved before any message went out"}
                  {prev ? ` · ${prev.sends.length} WhatsApp sent${prev.calls.length ? `, ${prev.calls.length} call${prev.calls.length === 1 ? "" : "s"}` : ""}` : ""}
                </p>
                {items.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[11px] text-violet-700">What went out on this track</summary>
                    <ul className="mt-1 space-y-0.5">
                      {items.map((x) => (
                        <li key={`${x.call ? "c" : "w"}${x.index}`} className="flex items-center gap-1.5 text-[11px]">
                          <CheckCircle2 className="size-3 text-success shrink-0" />
                          {x.call ? <Phone className="size-3 text-muted-foreground shrink-0" /> : <MessageSquare className="size-3 text-muted-foreground shrink-0" />}
                          <span className="font-mono text-[10px] text-muted-foreground">#{x.index + 1}</span>
                          <span className="truncate">{seqLabel(r.fromTrack, x.index)}</span>
                          <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{shortDate(x.at)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
              {/* the switch itself */}
              <li className="relative">
                <span className="absolute -left-[22px] top-0.5 flex size-3 items-center justify-center rounded-full bg-violet-600" />
                <p className="text-xs font-semibold text-violet-800">
                  {shortDateTime(r.at)} · Moved {dripTrackName(r.fromTrack)} → {dripTrackName(r.toTrack)}
                  <span className="font-normal"> ({retrackReason(r.trigger)})</span>
                </p>
                <p className="text-[11px] text-violet-800/80">
                  {r.predictedDate ? `Closing date ${shortDate(String(r.predictedDate).slice(0, 10))}` : "Closing date"}
                  {r.daysLeft != null ? ` · ${r.daysLeft} days left` : ""}
                  {r.toIndex != null ? ` · continued at #${r.toIndex + 1} ${seqLabel(r.toTrack, r.toIndex)}` : ""}
                  {r.changedBy && r.changedBy !== "system" ? ` · by ${r.changedBy}` : ""}
                </p>
              </li>
            </Fragment>
          )
        })}
        {/* now */}
        <li className="relative">
          <span className="absolute -left-[22px] top-0.5 size-3 rounded-full bg-amber-500 ring-2 ring-amber-500/30" />
          <p className="text-xs font-semibold">
            {dripTrackName(lead.dripTrack)} track · now
            <span className="font-normal text-muted-foreground">
              {" "}· at #{Math.min(nextIdx + 1, seqLen(lead.dripTrack))} of {seqLen(lead.dripTrack)}
            </span>
          </p>
          {upcoming.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {upcoming.map((t, j) => (
                <li key={j} className={cn("flex items-center gap-1.5 text-[11px]", j > 0 && "opacity-60")}>
                  {j === 0 ? <Clock className="size-3 text-primary shrink-0" /> : t.channel === "call" ? <Phone className="size-3 text-muted-foreground shrink-0" /> : <MessageSquare className="size-3 text-muted-foreground shrink-0" />}
                  <span className="font-mono text-[10px] text-muted-foreground">#{nextIdx + j + 1}</span>
                  <span className="truncate">{t.label}</span>
                  {j === 0 && lead.dripNextMessageAt && (
                    <span className="ml-auto shrink-0 text-[10px] font-medium text-primary">next · {shortDateTime(lead.dripNextMessageAt)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </li>
      </ol>
    </div>
  )
}

export function DripTab({ lead }: { lead: LeadDetail }) {
  const [exitOpen, setExitOpen] = useState(false)
  const [exitReason, setExitReason] = useState("")
  // Which drip round the sequence shows; null = the current/live round (default).
  const [activeRound, setActiveRound] = useState<number | null>(null)
  // Reset the round selection back to "current" whenever the open lead changes.
  useEffect(() => { setActiveRound(null) }, [lead.id])
  const { mutateAsync: exitDrip, isPending: exiting } = useExitDrip(lead.id)

  const handleExit = async () => {
    if (!exitReason) {
      toast.error("Please select a reason")
      return
    }
    try {
      await exitDrip({ reason: exitReason })
      toast.success("Lead exited from drip")
      setExitOpen(false)
      setExitReason("")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to exit drip")
    }
  }

  // P6.13 — one-tap "responded during the track" fast path (flowchart: a reply
  // during a drip track exits the drip → re-qualify). Shortcut for the common
  // case, vs. the full Manual-Exit reason picker.
  const handleResponded = async () => {
    try {
      await exitDrip({ reason: "replied" })
      toast.success("Exited drip — re-qualify this lead from the Call Log tab")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to exit drip")
    }
  }

  if (!lead.inDrip) {
    return (
      <Card>
        <CardContent className="text-center py-12 space-y-3">
          <Timer className="size-10 text-muted-foreground/40 mx-auto" />
          <div>
            <p className="text-sm font-medium">Not in a drip sequence</p>
            <p className="text-xs text-muted-foreground mt-1">
              Enter this lead into a drip track from the Call Log tab or Rapid Qualification flow.
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const trackLabels: Record<string, string> = {
    "1_month": "1-Month Track",
    "3_month": "3-Month Track",
    "6_plus_month": "6+ Month Track",
    "24_month": "24-Month Nurture",
  }

  // Stage number is 1-based (the touch the lead is CURRENTLY on), matching the projection
  // line, the Overview row and the lead-card chip. `dripMessageIndex` is the backend's
  // 0-based pointer to the next touch, so the human stage is index + 1.
  const total = lead.dripTotalMessages ?? 0
  const stageNum = total
    ? Math.min((lead.dripMessageIndex ?? 0) + 1, total)
    : (lead.dripMessageIndex ?? 0) + 1
  const progress = total ? Math.round((stageNum / total) * 100) : 0

  // Real send history per touch index (from whatsapp_messages via the backend). This replaces
  // the old nominal back-projection so the dates here MATCH the Journey tab. A touch with no
  // record was a call stage (no message) or was skipped when the drip accelerated to the
  // closing sprint. `hasSendData` is false on an older backend — we then omit per-touch dates
  // rather than inventing them.
  const hasSendData = Array.isArray(lead.dripSends)
  const sentByIndex = new Map<number, { sentAt: Date; template: string }>()
  for (const s of lead.dripSends ?? []) {
    if (!sentByIndex.has(s.index)) sentByIndex.set(s.index, { sentAt: s.sentAt, template: s.template })
  }
  const sentCount = sentByIndex.size

  // ── Per-round view (re-qualified "second round"+ leads). Past completed rounds come from the
  // backend; the current/live round is appended last and selected by default. `activeRound`
  // (the hook above) picks which round's sequence the card renders.
  const pastRounds = lead.dripRounds ?? []
  const currentRoundNo = pastRounds.length + 1
  // Clamp so a selection left over from another lead can never point past this lead's rounds.
  const active = Math.min(Math.max(activeRound ?? currentRoundNo, 1), currentRoundNo)
  const isCurrentRound = active === currentRoundNo
  const pastRound = isCurrentRound ? null : pastRounds[active - 1]
  const viewTrack = (isCurrentRound ? lead.dripTrack : pastRound?.track) as string | undefined
  const viewIndex = isCurrentRound ? (lead.dripMessageIndex ?? 0) : (pastRound?.endIndex ?? 0)
  const viewHasSendData = isCurrentRound ? hasSendData : true
  const viewSentByIndex = new Map<number, { sentAt: Date; template: string }>()
  for (const s of isCurrentRound ? (lead.dripSends ?? []) : (pastRound?.sends ?? [])) {
    if (!viewSentByIndex.has(s.index)) viewSentByIndex.set(s.index, { sentAt: s.sentAt, template: s.template })
  }
  // "Day 0" anchor date — the lead's engaged / drip-entry date for this round. The anchor call
  // is skipped for engaged leads (the qualification call stood in for it), so index 0 has no
  // send of its own; show the engaged date there instead of leaving it blank.
  const roundStartDate = (isCurrentRound ? (lead.dripRoundStartedAt ?? lead.dripStartedAt) : pastRound?.startedAt) ?? null
  // Real dates for CALL touches (check-in / closing calls), which aren't in whatsapp_messages.
  const callDateByIndex = new Map<number, Date>()
  for (const cc of isCurrentRound ? (lead.dripCallDates ?? []) : (pastRound?.calls ?? [])) {
    if (!callDateByIndex.has(cc.index)) callDateByIndex.set(cc.index, cc.at)
  }
  // The lead joined its current track part-way through, by a date switch: earlier messages
  // of this track were never meant for it (they are not "skipped").
  const joined = isCurrentRound ? (lead.dripTrackJoined ?? null) : null
  const joinIndex = joined?.startIndex ?? null

  return (
    <div className="space-y-4">
      {/* P6.13 — responded-during-track one-tap CTA */}
      <Card className="border-success/30 bg-success/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-full bg-success/10 text-success">
              <MessageSquare className="size-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Customer responded during this track?</p>
              <p className="text-xs text-muted-foreground">
                Exit the drip and re-qualify with a fresh capture.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            className="gap-1.5 bg-success hover:bg-success/90 text-success-foreground"
            disabled={exiting || lead.crmLocked}
            onClick={handleResponded}
          >
            <CheckCircle2 className="size-3.5" />
            {exiting ? "Exiting…" : "Mark replied → re-qualify"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Timer className="size-4 text-amber-500" />
              {trackLabels[viewTrack ?? ""] ?? viewTrack}
            </CardTitle>
            <div className="flex items-center gap-1.5 flex-wrap">
              {isCurrentRound && RAMP_START[lead.dripTrack!] != null
                && (lead.dripMessageIndex ?? 0) >= RAMP_START[lead.dripTrack!]
                && (SPRINT_START[lead.dripTrack!] == null || (lead.dripMessageIndex ?? 0) < SPRINT_START[lead.dripTrack!]) && (
                <Badge className="gap-1 bg-blue-500/15 text-blue-700 border-blue-500/40 text-[10px] font-bold">
                  <Zap className="size-3" />
                  3-month pace · closing in
                </Badge>
              )}
              {isCurrentRound && SPRINT_START[lead.dripTrack!] != null && (lead.dripMessageIndex ?? 0) >= SPRINT_START[lead.dripTrack!] && (
                <Badge className="gap-1 bg-amber-500/15 text-amber-700 border-amber-500/40 text-[10px] font-bold">
                  <Zap className="size-3" />
                  Final-month sprint · 1-month pace
                </Badge>
              )}
              {joined && (
                <Badge className="bg-violet-500/10 text-violet-700 border-violet-500/30 text-[10px]">
                  Moved from {dripTrackName(joined.fromTrack)} · {shortDate(joined.at)}
                </Badge>
              )}
              {isCurrentRound ? (
                <Badge className="bg-amber-500/10 text-amber-700 border-amber-500/30 text-[10px]">
                  Active
                </Badge>
              ) : (
                <Badge className="bg-muted text-muted-foreground border-border text-[10px]">
                  Completed{pastRound?.endedAt ? ` · ${pastRound.endedAt.toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Per-round tabs — only shown once the lead has at least one completed earlier round. */}
          {pastRounds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b pb-2.5">
              {pastRounds.map((r) => (
                <button
                  key={r.round}
                  type="button"
                  onClick={() => setActiveRound(r.round)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active === r.round ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  Round {r.round} · {(trackLabels[r.track] ?? r.track).replace(" Track", "")}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setActiveRound(currentRoundNo)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  isCurrentRound ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                Round {currentRoundNo} · {(trackLabels[lead.dripTrack!] ?? lead.dripTrack ?? "").replace(" Track", "")} · now
              </button>
            </div>
          )}

          {isCurrentRound ? (
            <>
              <div>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">Stage {stageNum} of {total}</span>
                  <span className="text-xs text-muted-foreground">{progress}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
                {hasSendData && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {sentCount} WhatsApp message{sentCount === 1 ? "" : "s"} actually sent so far — the rest of the {total} stages are calls or were skipped as the drip accelerated.
                  </p>
                )}
                {SPRINT_START[lead.dripTrack!] != null && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Up to {total} touches — fewer if the buy date is near. The drip accelerates toward the expected buy date and can skip ahead to the closing sprint.
                  </p>
                )}
              </div>
              {lead.dripNextMessageAt && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock className="size-3.5" />
                  Next message: {lead.dripNextMessageAt.toLocaleString()}
                </div>
              )}

              {/* Issue 4 — predicted closure, recomputed at every stage. */}
              {lead.dripProjection && (
                <div className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 space-y-0.5">
                  {(() => {
                    const fmt = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
                    const dripEnd = fmt(lead.dripProjection.projectedCompletionAt)
                    const stage = `Currently at stage ${lead.dripProjection.stageIndex + 1} of ${lead.dripProjection.totalStages} — ${lead.dripProjection.stageLabel}.`
                    // A date from a conversation with the doctor drives the track; show it as
                    // the closing date, and the track's own end as when the messages finish.
                    const doctorDate = lead.predictedClosingDate
                      && (lead.predictedCloseSource === "manual" || lead.predictedCloseSource === "drip_confirmed")
                    return doctorDate ? (
                      <>
                        <div className="flex items-center gap-2 text-sm font-medium text-primary">
                          <Calendar className="size-4" />
                          Closing date (from the doctor): {fmt(lead.predictedClosingDate as string)}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {stage} Drip messages finish around {dripEnd}. The track follows the closing date.
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 text-sm font-medium text-primary">
                          <Calendar className="size-4" />
                          Projected closing date: {dripEnd}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {stage} The predicted date updates as each stage sends.
                        </p>
                      </>
                    )
                  })()}
                </div>
              )}

              <DripTrackHistory lead={lead} />
            </>
          ) : (
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {trackLabels[pastRound!.track] ?? pastRound!.track} · completed{pastRound?.endedAt ? ` on ${pastRound.endedAt.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}` : ""}.{" "}
              {pastRound?.sends.length
                ? `${pastRound.sends.length} WhatsApp message${pastRound.sends.length === 1 ? "" : "s"} logged this round.`
                : "Per-message dates weren't recorded for this round (it re-ran the same track)."}
            </div>
          )}

          {/* The entire nurture sequence end-to-end for the selected round. */}
          {viewTrack && DRIP_SEQUENCE[viewTrack] && (
            <div>
              <p className="text-xs font-semibold mb-1 flex items-center gap-1.5">
                <Timer className="size-3.5 text-muted-foreground" />Full nurture sequence
              </p>
              {viewHasSendData ? (
                <p className="mb-2 text-[11px] text-muted-foreground">
                  Dates are the actual send dates (they match the Journey tab). No date = a call stage (no message) or a touch skipped as the drip accelerated.
                </p>
              ) : SPRINT_START[viewTrack] != null && (
                <p className="mb-2 text-[11px] text-muted-foreground">
                  Day numbers are nominal — real send dates accelerate toward the expected buy date.
                </p>
              )}
              <ol className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {DRIP_SEQUENCE[viewTrack].map((t, i) => {
                  const idx = viewIndex
                  const sent = viewSentByIndex.get(i)
                  const isCurrentTouch = isCurrentRound && i === idx
                  const callAt = t.channel === "call" ? (callDateByIndex.get(i) ?? null) : null
                  const beforeJoin = joinIndex != null && i < joinIndex
                  const anchorAt = i === 0 && !beforeJoin ? roundStartDate : null
                  const hasRealDate = !!sent || !!callAt || !!anchorAt
                  let state: "done" | "passed" | "current" | "skipped" | "upcoming"
                  if (beforeJoin && !sent) {
                    state = "skipped"
                  } else if (viewHasSendData) {
                    if (sent) state = "done"
                    else if (isCurrentTouch) state = "current"
                    // Behind the pointer: a real date = it happened (passed); no date in the CURRENT
                    // round = it was jumped by acceleration (skipped). A completed PAST round's touch
                    // stays "passed" — it ran; its per-touch date may just be unrecorded.
                    else if (i < idx) state = isCurrentRound ? (hasRealDate ? "passed" : "skipped") : "passed"
                    else state = "upcoming"
                  } else {
                    state = i < idx ? "done" : isCurrentTouch ? "current" : "upcoming"
                  }
                  const ChannelIcon = t.channel === "call" ? Phone : MessageSquare
                  const shownDate = sent?.sentAt ?? callAt ?? (isCurrentTouch ? (lead.dripNextMessageAt ?? null) : null) ?? anchorAt
                  const sprintStart = SPRINT_START[viewTrack]
                  const inSprint = sprintStart != null && i >= sprintStart
                  const sprintCount = sprintStart != null ? DRIP_SEQUENCE[viewTrack].length - sprintStart : 0
                  const rampStart = RAMP_START[viewTrack]
                  const inRamp = rampStart != null && i >= rampStart && (sprintStart == null || i < sprintStart)
                  const rampCount = rampStart != null ? (sprintStart ?? DRIP_SEQUENCE[viewTrack].length) - rampStart : 0
                  return (
                    <Fragment key={i}>
                      {joined && joinIndex === i && (
                        <li className="mt-2 rounded-md border-2 border-violet-500/50 bg-violet-500/10 px-2 py-1.5">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-violet-700">
                            <History className="size-3.5" />
                            Joined this track here · {shortDateTime(joined.at)}
                          </p>
                          <p className="text-[10px] font-semibold text-violet-700/90">
                            Moved from the {dripTrackName(joined.fromTrack)} track ({retrackReason(joined.trigger)}). Messages above this line were not sent on this track.
                          </p>
                        </li>
                      )}
                      {rampStart != null && i === rampStart && (
                        <li className="mt-2 rounded-md border-2 border-blue-500/50 bg-blue-500/10 px-2 py-1.5">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-blue-700">
                            <Zap className="size-3.5 text-blue-600" />
                            Enters 3-month pace — {rampCount} accelerated touches
                          </p>
                          <p className="text-[10px] font-semibold text-blue-700/90">
                            Within ~3 months of the buy date the track matches the 3-Month drip — {rampCount} touches at a ~5-day cadence, then the final-month sprint.
                          </p>
                        </li>
                      )}
                      {sprintStart != null && i === sprintStart && (
                        <li className="mt-2 rounded-md border-2 border-amber-500/60 bg-amber-500/10 px-2 py-1.5">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-700">
                            <Zap className="size-3.5 text-amber-600" />
                            Final-month sprint — {sprintCount} accelerated touches
                          </p>
                          <p className="text-[10px] font-semibold text-amber-700/90">
                            As the buy date nears (last ~month) the track switches to the 1-Month cadence — {sprintCount} touches over ~17 days.
                          </p>
                        </li>
                      )}
                      <li
                        className={cn(
                          "flex items-center gap-2 rounded px-2 py-1 text-xs",
                          state === "current" && "bg-primary/10 ring-1 ring-primary/30",
                          state === "upcoming" && "opacity-60",
                          state === "skipped" && "opacity-50",
                          inRamp && "border-l-2 border-blue-500/60 bg-blue-500/5 pl-1.5",
                          inSprint && "border-l-2 border-amber-500/70 bg-amber-500/5 pl-1.5",
                        )}
                      >
                        {state === "done" ? (
                          <CheckCircle2 className="size-3.5 text-success shrink-0" />
                        ) : state === "passed" ? (
                          <CheckCircle2 className="size-3.5 text-muted-foreground/50 shrink-0" />
                        ) : state === "current" ? (
                          <Clock className="size-3.5 text-primary shrink-0" />
                        ) : state === "skipped" ? (
                          <ChannelIcon className="size-3.5 text-muted-foreground/40 shrink-0" />
                        ) : (
                          <ChannelIcon className="size-3.5 text-muted-foreground shrink-0" />
                        )}
                        <span className="font-mono text-[10px] text-muted-foreground w-16 shrink-0 leading-tight">
                          Day {t.day}
                          {shownDate ? (
                            <span className="block text-[9px] text-muted-foreground/70">
                              {shownDate.toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                            </span>
                          ) : beforeJoin ? (
                            <span className="block text-[9px] text-violet-600/70">before switch</span>
                          ) : i < idx ? (
                            <span className="block text-[9px] text-amber-600/70">{isCurrentRound ? "skipped" : "—"}</span>
                          ) : null}
                        </span>
                        <ChannelIcon className="size-3 text-muted-foreground shrink-0" />
                        <span className={cn("truncate", state === "current" && "font-medium text-foreground", inRamp && "font-semibold text-blue-800", inSprint && "font-bold text-amber-800")}>{t.label}</span>
                        {inRamp && state !== "current" && <Badge className="ml-auto text-[9px] bg-blue-500/15 text-blue-700 border-blue-500/40 shrink-0">3-month pace</Badge>}
                        {inSprint && state !== "current" && <Badge className="ml-auto text-[9px] bg-amber-500/15 text-amber-700 border-amber-500/40 shrink-0">1-month pace</Badge>}
                        {state === "current" && <Badge className="ml-auto text-[9px] bg-primary/15 text-primary border-primary/30 shrink-0">Next</Badge>}
                      </li>
                    </Fragment>
                  )
                })}
              </ol>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Dialog open={exitOpen} onOpenChange={setExitOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5">
                  <XCircle className="size-3.5" />
                  Manual Exit
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Exit lead from drip</DialogTitle>
                  <DialogDescription>
                    Select a reason. The lead will be removed from the sequence and a record kept for audit.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-2">
                  <Label className="text-xs">Reason</Label>
                  <Select value={exitReason} onValueChange={setExitReason}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select reason" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="replied">Replied — re-enter qualification</SelectItem>
                      <SelectItem value="meeting_booked">Meeting booked via CTA</SelectItem>
                      <SelectItem value="opted_out">Opted out</SelectItem>
                      <SelectItem value="purchased_elsewhere">Purchased elsewhere</SelectItem>
                      <SelectItem value="wrong_lead">Wrong lead / spam</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setExitOpen(false)}>Cancel</Button>
                  <Button onClick={handleExit} disabled={exiting}>
                    {exiting ? "Exiting…" : "Confirm Exit"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Meetings Tab — Gap #4 Zoom Form + Gap #5 Physical Meeting + Handoff ──
export function MeetingsTab({ lead, autoOpen, onAutoOpened }: {
  lead: LeadDetail
  /** Deep-link: auto-open one of the meeting modals on mount. */
  autoOpen?: "physical" | "zoom" | null
  onAutoOpened?: () => void
}) {
  return (
    <div className="space-y-4">
      <ScheduledMeetingsCard lead={lead} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ZoomMeetingCard lead={lead} autoOpen={autoOpen === "zoom"} onAutoOpened={onAutoOpened} />
        <PhysicalMeetingCard lead={lead} autoOpen={autoOpen === "physical"} onAutoOpened={onAutoOpened} />
      </div>
    </div>
  )
}

// ── Scheduled meetings list (cockpit Meetings tab) ─────────────────────
// Shows every active (non-cancelled) meeting already booked for the lead — both
// Zoom and Physical — so reps SEE what exists and reschedule/cancel it instead of
// re-booking a duplicate. Reschedule reuses the same useRescheduleMeeting flow the
// Meetings-Due worklist uses; Cancel soft-cancels the row (migration 060).
function ScheduledMeetingsCard({ lead }: { lead: LeadDetail }) {
  const meetings = [...lead.scheduledMeetings].sort(
    (a, b) => new Date(a.meetingAt).getTime() - new Date(b.meetingAt).getTime(),
  )
  if (meetings.length === 0) return null
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <CalendarClock className="size-4 text-primary" />
          Scheduled meetings ({meetings.length})
        </CardTitle>
        <CardDescription className="text-xs">
          Every meeting already booked for this lead. Check here before scheduling a new one —
          reschedule or cancel instead of creating a duplicate.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {meetings.map((m) => (
          <ScheduledMeetingRow key={m.id} meeting={m} locked={lead.crmLocked} />
        ))}
      </CardContent>
    </Card>
  )
}

function ScheduledMeetingRow({ meeting, locked }: { meeting: ScheduledMeeting; locked?: boolean }) {
  const { mutateAsync: reschedule, isPending: rescheduling } = useRescheduleMeeting(meeting.id)
  const { mutateAsync: cancel, isPending: cancelling } = useCancelMeeting(meeting.id)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)

  // <input type="datetime-local"> wants 'YYYY-MM-DDTHH:mm' in LOCAL time — same
  // format the booking form sends, so the backend's time handling stays identical.
  const toLocalInput = (d: string) => {
    const dt = new Date(d)
    if (Number.isNaN(dt.getTime())) return ""
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`
  }
  const [when, setWhen] = useState(() => toLocalInput(meeting.meetingAt))

  const isZoom = meeting.type === "zoom"
  const meetingAt = new Date(meeting.meetingAt)
  const isPast = meetingAt.getTime() < Date.now()
  const fmtWhen = meetingAt.toLocaleString("en-IN", {
    weekday: "short", day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  })
  const fmtBooked = new Date(meeting.createdAt).toLocaleDateString("en-IN", {
    day: "2-digit", month: "short",
  })

  const onReschedule = async () => {
    if (!when) { toast.error("Pick a new date & time"); return }
    try {
      await reschedule({ meeting_at: when })
      setRescheduleOpen(false)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to reschedule")
    }
  }
  const onCancel = async () => {
    try {
      await cancel()
      setConfirmCancel(false)
    } catch {
      // useCancelMeeting surfaces the server error via toast
    }
  }

  return (
    <div className="rounded-md border bg-muted/30 p-3 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge
              variant="outline"
              className={cn("text-[10px] gap-1", isZoom ? "text-violet-700 border-violet-500/40" : "text-blue-700 border-blue-500/40")}
            >
              {isZoom ? <Video className="size-3" /> : <MapPinned className="size-3" />}
              {isZoom ? "Zoom" : "Physical"}
            </Badge>
            <span className="text-xs font-medium">{fmtWhen}</span>
            {isPast && (
              meeting.summaryUrl
                ? <Badge className="text-[10px] bg-success/10 text-success border-success/30">Done</Badge>
                : <Badge variant="outline" className="text-[10px] text-destructive border-destructive/40">Passed · no summary</Badge>
            )}
          </div>
          {meeting.location && (
            <p className="text-[11px] text-muted-foreground truncate">
              <MapPin className="inline size-3 mr-1 -mt-0.5" />{meeting.location}
            </p>
          )}
          <p className="text-[10px] text-muted-foreground">
            {meeting.assignedSalesperson ? `With ${meeting.assignedSalesperson} · ` : ""}
            Booked{meeting.scheduledBy ? ` by ${meeting.scheduledBy}` : ""} on {fmtBooked}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-[11px]"
            disabled={locked}
            onClick={() => { setRescheduleOpen((o) => !o); setConfirmCancel(false) }}
          >
            <CalendarClock className="size-3" />Reschedule
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 text-[11px] text-destructive hover:text-destructive"
            disabled={cancelling}
            onClick={() => { setConfirmCancel((o) => !o); setRescheduleOpen(false) }}
          >
            <XCircle className="size-3" />Cancel
          </Button>
        </div>
      </div>

      {rescheduleOpen && (
        <div className="rounded-md border bg-card p-2 space-y-2">
          <Label className="text-xs">New date &amp; time</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              className="h-8 w-auto text-xs"
            />
            <Button size="sm" className="h-8 gap-1.5" onClick={onReschedule} disabled={rescheduling}>
              {rescheduling ? "Saving…" : "Save & re-notify"}
            </Button>
            <Button size="sm" variant="ghost" className="h-8" onClick={() => setRescheduleOpen(false)}>Close</Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            {isZoom
              ? "The same Zoom join link is kept — the invite is re-sent (email + WhatsApp) with the new time."
              : "The customer and the assigned sales employee are re-notified with the new time."}
          </p>
        </div>
      )}

      {confirmCancel && (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-2 space-y-2">
          <p className="text-[11px] text-foreground">
            Cancel this meeting? It's removed from the meetings worklist (the customer isn't notified).
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="destructive"
              className="h-7 gap-1 text-[11px]"
              onClick={onCancel}
              disabled={cancelling}
            >
              <XCircle className="size-3" />{cancelling ? "Cancelling…" : "Yes, cancel meeting"}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => setConfirmCancel(false)}>
              Keep it
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Quotes Tab (Phase 4 + 5 + 6) ────────────────────────────────────
export function QuotesTab({ lead }: { lead: LeadDetail }) {
  return (
    <div className="space-y-4">
      <HandToSalesCard lead={lead} />
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <FileText className="size-4" />
              Quotation
            </CardTitle>
            <QuotationAshvaBuilder
              leadId={lead.id}
              customerName={lead.customerName || lead.name}
              customerContact={
                lead.phone !== "—" ? lead.phone : (lead.email ?? undefined)
              }
              customerAddress={
                [lead.address, lead.city, lead.state, lead.pincode]
                  .filter(Boolean)
                  .join(", ") || undefined
              }
            />
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Build an Ashva quotation — pick a package or add products, then download the
            PDF / Excel or send it on WhatsApp.
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <FileText className="size-4" />
              Catalogue / Brochure
            </CardTitle>
            <SendCatalogueButton
              leadId={lead.id}
              phone={lead.phone !== "—" ? lead.phone : undefined}
            />
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Send the approved Ashva product catalogue to the doctor on WhatsApp — works at
            any stage, and you can preview the PDF before sending.
          </p>
        </CardContent>
      </Card>
      <FollowUpListCard opportunityDocEntry={Number(lead.id)} />
      <ClosureCard
        opportunityDocEntry={Number(lead.id)}
        salesAssignedCode={lead.salesAssignedCode}
        salesAssignedName={lead.salesAssignedName}
      />
    </div>
  )
}

// ── Hand a qualified lead to a named salesperson ───────────────────────
// Telecaller / manager / admin only. The backend gates on phone-verified +
// full qualification, so the action may 422 if the lead isn't fully qualified —
// the mutation surfaces that message via toast.
function HandToSalesCard({ lead }: { lead: LeadDetail }) {
  const { isTelecaller, isManagerOrAbove } = useRole()
  const canHandover = isTelecaller || isManagerOrAbove
  const handed = lead.stage === "sales_handover"
  const closed = lead.stage === "closed_won" || lead.stage === "closed_lost"
  const [target, setTarget] = useState("")

  const { data: salesUsers = [], isLoading } = useSalesUsers(canHandover && !handed && !closed, lead.id)
  const { mutateAsync, isPending } = useHandover(lead.id)

  // Salespeople and post-handover/closed leads don't see this card.
  if (!canHandover || closed) return null

  if (handed) {
    return (
      <Card className="border-emerald-500/20 bg-emerald-500/5">
        <CardContent className="flex items-center gap-3 py-4">
          <div className="flex size-9 items-center justify-center rounded-full bg-emerald-500/15">
            <CheckCircle2 className="size-5 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">Handed over to sales</p>
            <p className="text-xs text-muted-foreground">
              The salesperson now owns this lead for quotation &amp; closure.
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const submit = async () => {
    if (!target) {
      toast.error("Pick a salesperson to hand this lead to")
      return
    }
    try {
      const res = await mutateAsync({ salesUsername: target })
      toast.success(
        res.sapSynced
          ? "Lead handed over to sales"
          : "Handed over — SAP assignment will retry",
      )
      setTarget("")
    } catch {
      // useHandover already toasts the server message (e.g. "not fully qualified")
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Briefcase className="size-4 text-primary" />Hand to Sales
        </CardTitle>
        <CardDescription>
          Route this qualified lead to a salesperson. Requires phone verified + full qualification.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger className="h-9 flex-1" disabled={isLoading}>
              <SelectValue placeholder={isLoading ? "Loading salespeople…" : "Select a salesperson"} />
            </SelectTrigger>
            <SelectContent>
              <SalesUserOptions salesUsers={salesUsers} loading={isLoading} />
            </SelectContent>
          </Select>
          <Button onClick={submit} disabled={isPending || !target} className="gap-1.5">
            <ArrowRightLeft className="size-4" />
            {isPending ? "Handing over…" : "Hand Over"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Gap #4: Zoom Meeting Form ──────────────────────────────────────────
// `open` is UI state (dialog open/closed), not form state — kept as useState.
// Everything that is form state goes through useForm + zod.
type ZoomResult = {
  zoomCreated: boolean
  zoomJoinUrl: string | null
  zoomStartUrl: string | null
  zoomPasscode: string | null
}

function ZoomMeetingCard({ lead, autoOpen, onAutoOpened }: { lead: LeadDetail; autoOpen?: boolean; onAutoOpened?: () => void }) {
  const [open, setOpen] = useState(false)
  // Deep-link auto-open (from the new-lead "Book the Zoom consult" CTA); fires once.
  useEffect(() => {
    if (autoOpen) { setOpen(true); onAutoOpened?.() }
  }, [autoOpen])
  // Hold the join link/passcode returned by the schedule mutation so the rep
  // can copy/send it after the dialog closes (the dialog only collects input).
  const [zoomResult, setZoomResult] = useState<ZoomResult | null>(null)
  const { mutateAsync: saveZoom } = useZoomMeeting(lead.id)
  const { isTelecaller } = useRole()

  const { control, handleSubmit, reset, watch, formState } = useForm<ZoomMeetingValues>({
    resolver: zodResolver(zoomMeetingSchema),
    // Prefill the customer email from the lead — the schema REQUIRES a valid email for the
    // Zoom invite, so without this the form silently fails to submit (no field to show it on).
    defaultValues: { ...zoomMeetingDefaults, customerEmail: lead.email ?? "" },
    mode: "onChange",
  })
  const { errors, isSubmitting } = formState
  const designFeeStatus = watch("designFeeStatus")

  const onSubmit = async (values: ZoomMeetingValues) => {
    try {
      const res = await saveZoom(values)
      setOpen(false)
      reset(zoomMeetingDefaults)
      if (res.zoomCreated) {
        setZoomResult(res)
        toast.success("Zoom meeting created — join link ready below")
      } else {
        setZoomResult(null)
        toast.success("Zoom meeting logged (no Zoom link generated — Zoom not configured)")
      }
    } catch (err) {
      toast.error(readApiError(err, "Failed to save Zoom meeting"))
    }
  }

  // Persisted zoom rows from the lead detail — so the link survives reloads /
  // closing the dialog (the just-scheduled link is shown via zoomResult above).
  const persistedZoomMeetings = lead.zoomMeetings

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Video className="size-4 text-violet-500" />
          Zoom Meeting (with designer)
        </CardTitle>
        <CardDescription className="text-xs">
          Online layout review + design fee discussion.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="w-full gap-1.5" disabled={lead.crmLocked}>
              {lead.crmLocked ? <Lock className="size-3.5" /> : <Video className="size-3.5" />}
              {lead.crmLocked ? "CRM Locked" : "Schedule Zoom Meeting"}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Schedule Zoom Meeting</DialogTitle>
              <DialogDescription>
                Capture meeting details and design fee outcome with the designer.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="space-y-3 py-2">
                <Controller
                  control={control}
                  name="meetingAt"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Meeting date &amp; time</Label>
                      <Input type="datetime-local" {...field} />
                      {errors.meetingAt && <p className="text-[11px] text-destructive">{errors.meetingAt.message}</p>}
                    </div>
                  )}
                />

                <Controller
                  control={control}
                  name="customerEmail"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Customer email (for the Zoom invite)</Label>
                      <Input type="email" {...field} placeholder="doctor@clinic.com" />
                      {errors.customerEmail && <p className="text-[11px] text-destructive">{errors.customerEmail.message}</p>}
                    </div>
                  )}
                />

                <Controller
                  control={control}
                  name="durationMinutes"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Meeting length</Label>
                      <Select
                        value={field.value ? String(field.value) : ""}
                        onValueChange={(v) => field.onChange(Number(v))}
                      >
                        <SelectTrigger><SelectValue placeholder="Select duration" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="30">30 minutes</SelectItem>
                          <SelectItem value="40">40 minutes</SelectItem>
                          <SelectItem value="60">60 minutes</SelectItem>
                        </SelectContent>
                      </Select>
                      {errors.durationMinutes && <p className="text-[11px] text-destructive">{errors.durationMinutes.message}</p>}
                    </div>
                  )}
                />

                <Controller
                  control={control}
                  name="layoutShared"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Layout shared with designer?</Label>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="yes">Yes — clinic floor plan shared</SelectItem>
                          <SelectItem value="no">No — to share later</SelectItem>
                        </SelectContent>
                      </Select>
                      {errors.layoutShared && <p className="text-[11px] text-destructive">{errors.layoutShared.message}</p>}
                    </div>
                  )}
                />

                <Controller
                  control={control}
                  name="designFeeStatus"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Design fee outcome</Label>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="discussed">Discussed — pending decision</SelectItem>
                          <SelectItem value="paid">Paid</SelectItem>
                          <SelectItem value="declined" disabled={!isTelecaller}>
                            Declined{!isTelecaller ? " (telecaller only)" : ""}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {errors.designFeeStatus && <p className="text-[11px] text-destructive">{errors.designFeeStatus.message}</p>}
                      {designFeeStatus === "declined" && !isTelecaller && (
                        <p className="text-[11px] text-destructive">Only telecallers can move declined leads to the timeline funnel</p>
                      )}
                    </div>
                  )}
                />

                {designFeeStatus === "paid" && (
                  <Controller
                    control={control}
                    name="paymentProof"
                    render={({ field: { onChange, value } }) => (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Payment proof</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={(e) => onChange(e.target.files?.[0] ?? null)}
                            className="text-xs"
                          />
                          {value && (
                            <Badge variant="outline" className="text-[10px] shrink-0">
                              <Upload className="size-3 mr-1" />
                              {value.name}
                            </Badge>
                          )}
                        </div>
                        {errors.paymentProof && <p className="text-[11px] text-destructive">{errors.paymentProof.message}</p>}
                      </div>
                    )}
                  />
                )}

                <Controller
                  control={control}
                  name="notes"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Notes (optional)</Label>
                      <Textarea
                        {...field}
                        placeholder="Designer remarks, customer concerns, next steps..."
                        rows={2}
                      />
                    </div>
                  )}
                />

                <Controller
                  control={control}
                  name="extraEmails"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Additional email recipients (optional)</Label>
                      <Input
                        {...field}
                        placeholder="e.g. manager@clinic.com, partner@clinic.com"
                      />
                      <p className="text-[10px] text-muted-foreground">
                        Comma-separated. Customer &amp; telecaller are included automatically.
                      </p>
                    </div>
                  )}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isSubmitting}>Save Meeting</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Just-scheduled join link/passcode — kept visible after the dialog
            closes so the rep can copy it to send to the customer. */}
        {zoomResult?.zoomCreated && (
          <div className="mt-3">
            <ZoomLinkPanel
              title="Zoom meeting created"
              joinUrl={zoomResult.zoomJoinUrl}
              startUrl={zoomResult.zoomStartUrl}
              passcode={zoomResult.zoomPasscode}
            />
          </div>
        )}

        {/* Persisted zoom meetings — durable list so the link survives reloads. */}
        {persistedZoomMeetings.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Scheduled Zoom meetings</p>
            {persistedZoomMeetings.map((m) => (
              <div key={m.id} className="space-y-2">
                <ZoomLinkPanel
                  title={new Date(m.meetingAt).toLocaleString()}
                  joinUrl={m.joinUrl}
                  startUrl={m.startUrl}
                  passcode={m.passcode}
                />
                <ZoomManagePanel meetingId={m.id} meetingAt={m.meetingAt} locked={lead.crmLocked} />
                <ZoomOutcomePanel meetingId={m.id} locked={lead.crmLocked} />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// Amendment 2 (Theme 8) — edit the Zoom call-log outcome post-meeting + send the
// ₹5,000 designer-fee payment link. The link goes through the pluggable payment SEAM
// (no real provider wired yet — the button records a placeholder and tells the rep
// provider integration isn't enabled). Editing the outcome does NOT re-fire the stage
// transition or meeting notifications (it's a pure edit of the call-log row).
function ZoomOutcomePanel({ meetingId, locked }: { meetingId: number; locked?: boolean }) {
  const [notes, setNotes] = useState("")
  const [linkResult, setLinkResult] = useState<{ url: string; whatsappOk: boolean } | null>(null)
  const { mutateAsync: saveOutcome, isPending: saving } = useUpdateZoomOutcome(meetingId)
  const { mutateAsync: sendLink, isPending: sending } = useSendDesignerFeeLink(meetingId)

  const onSaveOutcome = async () => {
    try {
      await saveOutcome({ outcome_notes: notes })
      toast.success("Zoom outcome saved")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save outcome")
    }
  }

  const onSendLink = async () => {
    try {
      const res = await sendLink()
      if (!res.enabled) {
        toast.info(`Payment provider not enabled yet — recorded a ₹${res.amount} placeholder (ref ${res.ref}).`)
        return
      }
      const waOk = !!res.whatsapp?.ok
      if (res.url) setLinkResult({ url: res.url, whatsappOk: waOk })
      toast.success(waOk
        ? `Design-fee link (₹${res.amount}) sent on WhatsApp`
        : `Design-fee link (₹${res.amount}) created — copy it below to send manually`)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to send design-fee link")
    }
  }

  return (
    <div className="rounded-md border bg-muted/30 p-3 space-y-2">
      <p className="text-[11px] font-medium text-muted-foreground">Post-meeting outcome &amp; design fee</p>
      <Textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Outcome of the Zoom (e.g. layout shared, fee discussed)…"
        className="text-xs min-h-[60px]"
        disabled={locked}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={onSaveOutcome} disabled={saving || locked} className="gap-1.5">
          {saving ? "Saving…" : "Save outcome"}
        </Button>
        <Button size="sm" onClick={onSendLink} disabled={sending || locked} className="gap-1.5">
          <IndianRupee className="size-3.5" />
          {sending ? "Sending…" : "Send ₹5,000 design-fee link"}
        </Button>
      </div>
      {linkResult && (
        <div className="rounded-md border bg-card p-2 space-y-1">
          <p className={cn("text-[10px] font-medium", linkResult.whatsappOk ? "text-success" : "text-warning")}>
            {linkResult.whatsappOk ? "✓ Sent on WhatsApp" : "⚠ Not sent on WhatsApp — copy & send it manually"}
          </p>
          <div className="flex items-center gap-1.5">
            <a href={linkResult.url} target="_blank" rel="noreferrer" className="truncate text-[11px] text-primary underline">
              {linkResult.url}
            </a>
            <Button
              type="button" size="sm" variant="ghost" className="h-6 px-2 shrink-0 text-[10px]"
              onClick={() => { navigator.clipboard?.writeText(linkResult.url); toast.success("Link copied") }}
            >
              Copy
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

// Copyable Zoom join/host link + passcode panel. Renders nothing actionable if
// no joinUrl is present (e.g. Zoom not configured at schedule time).
function ZoomLinkPanel({
  title,
  joinUrl,
  startUrl,
  passcode,
}: {
  title: string
  joinUrl: string | null
  startUrl: string | null
  passcode: string | null
}) {
  const copy = (label: string, value: string | null) => {
    if (!value) return
    navigator.clipboard
      ?.writeText(value)
      .then(() => toast.success(`${label} copied`))
      .catch(() => toast.error(`Could not copy ${label.toLowerCase()}`))
  }

  return (
    <div className="rounded-md border bg-violet-500/5 border-violet-500/30 p-3 space-y-2 text-sm">
      <div className="flex items-center gap-2 text-xs font-medium text-violet-700">
        <Video className="size-3.5" />
        {title}
      </div>
      {joinUrl ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Input readOnly value={joinUrl} className="text-xs h-8" />
            <Button size="sm" variant="outline" className="shrink-0 h-8" onClick={() => copy("Join link", joinUrl)}>
              Copy
            </Button>
          </div>
          {passcode && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Passcode:</span>
              <code className="rounded bg-muted px-1.5 py-0.5 text-[11px]">{passcode}</code>
              <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => copy("Passcode", passcode)}>
                Copy
              </Button>
            </div>
          )}
          {startUrl && (
            <div className="flex items-center gap-2">
              <Input readOnly value={startUrl} className="text-xs h-8" />
              <Button size="sm" variant="ghost" className="shrink-0 h-8 text-[11px]" onClick={() => copy("Host link", startUrl)}>
                Copy
              </Button>
            </div>
          )}
          {startUrl && (
            <p className="text-[10px] text-destructive/80">
              Host start link — do not share with the customer.
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No Zoom join link was generated for this meeting.</p>
      )}
    </div>
  )
}

// Resend the invite (email + WhatsApp) or reschedule an existing Zoom meeting. Rescheduling
// keeps the SAME join link and re-sends the invite with the new time.
function ZoomManagePanel({
  meetingId,
  meetingAt,
  locked,
}: {
  meetingId: number
  meetingAt: string
  locked?: boolean
}) {
  const { mutateAsync: resend, isPending: resending } = useResendMeeting(meetingId)
  const { mutateAsync: reschedule, isPending: rescheduling } = useRescheduleMeeting(meetingId)
  const [open, setOpen] = useState(false)

  // <input type="datetime-local"> wants 'YYYY-MM-DDTHH:mm' in LOCAL time.
  const toLocalInput = (d: string) => {
    const dt = new Date(d)
    if (Number.isNaN(dt.getTime())) return ""
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`
  }
  const [when, setWhen] = useState(() => toLocalInput(meetingAt))

  const onResend = async () => {
    try {
      await resend()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to resend the invite")
    }
  }
  const onReschedule = async () => {
    if (!when) {
      toast.error("Pick a new date & time")
      return
    }
    try {
      // Send the raw datetime-local string ("YYYY-MM-DDTHH:mm") — same format the booking
      // form uses, so the backend's Zoom + DB time handling stays identical (no TZ shift).
      await reschedule({ meeting_at: when })
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to reschedule")
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={onResend} disabled={resending || locked}>
          <Send className="size-3.5" /> {resending ? "Resending…" : "Resend email + WhatsApp"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 gap-1.5"
          onClick={() => setOpen((o) => !o)}
          disabled={locked}
        >
          <CalendarClock className="size-3.5" /> Reschedule
        </Button>
      </div>
      {open && (
        <div className="rounded-md border bg-muted/30 p-3 space-y-2">
          <Label className="text-xs">New date &amp; time</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              className="h-8 w-auto text-xs"
            />
            <Button size="sm" className="h-8 gap-1.5" onClick={onReschedule} disabled={rescheduling}>
              {rescheduling ? "Saving…" : "Save & re-send"}
            </Button>
            <Button size="sm" variant="ghost" className="h-8" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            The same Zoom join link is kept — the invite is re-sent (email + WhatsApp) with the new time.
          </p>
        </div>
      )}
    </div>
  )
}

// ── Gap #5: Schedule Physical Meeting + Handoff Confirmation ───────────
// `scheduleOpen`/`handoffOpen` are dialog UI state. `assignedSalesperson` is
// post-submit result state. None of those are form state — only meetingAt and
// location go through RHF. The salesperson is chosen server-side (round-robin)
// and read back from the response, so there is no client-side roster.

function PhysicalMeetingCard({ lead, autoOpen, onAutoOpened }: { lead: LeadDetail; autoOpen?: boolean; onAutoOpened?: () => void }) {
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [handoffOpen, setHandoffOpen] = useState(false)
  const [assignedSalesperson, setAssignedSalesperson] = useState<string | null>(null)
  // Deep-link auto-open (from the new-lead "Book the meeting now" CTA); fires once.
  useEffect(() => {
    if (autoOpen) { setScheduleOpen(true); onAutoOpened?.() }
  }, [autoOpen])

  const { control, handleSubmit, reset, getValues, formState } = useForm<PhysicalMeetingValues>({
    resolver: zodResolver(physicalMeetingSchema),
    // Amendment 2 — prefill the address from the lead so the rep reconfirms (edits if needed).
    defaultValues: { ...physicalMeetingDefaults, address: lead.address ?? "" },
    mode: "onChange",
  })
  const { errors, isSubmitting } = formState

  // Full-qual gate (per §8 Day 5 — qualificationGate middleware)
  const fullQualFields = [lead.decisionMaker, lead.timelineBucket, lead.budgetRange, lead.competitors, lead.fundingMethod, lead.dentistType && lead.practiceType]
  const isFullyQualified = fullQualFields.every((v) => !!v)

  const { mutateAsync: schedulePhysical } = usePhysicalMeeting(lead.id)
  // The rep names the sales employee on this same screen (Amendment 2 Theme 7).
  const { data: salesUsers = [], isLoading: salesLoading } = useSalesUsers(scheduleOpen, lead.id)

  const onSubmit = async (values: PhysicalMeetingValues) => {
    try {
      const res = await schedulePhysical(values)
      // Booking fires the automatic handover to the NAMED sales employee.
      setAssignedSalesperson(res.assignedSalesperson)
      if (res.sapSynced === false) toast.warning("Booked, but the SAP ownership assignment failed — it will need a re-sync.")
      setScheduleOpen(false)
      setHandoffOpen(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        toast.error(err.message || "Full qualification incomplete — finish it first")
      } else {
        toast.error(err instanceof ApiError ? err.message : "Failed to schedule physical meeting")
      }
    }
  }

  // Read meetingAt/location for the handoff confirmation card after submit.
  // getValues() reads the latest submitted values without forcing a watch.
  const submittedMeetingAt = getValues("meetingAt")
  const submittedLocation = getValues("location")

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <MapPinned className="size-4 text-blue-500" />
          Physical Meeting (handoff)
        </CardTitle>
        <CardDescription className="text-xs">
          Scheduling a physical meeting hands the lead off to a salesperson.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {!isFullyQualified && (
          <Alert className="border-warning/30 bg-warning/5">
            <AlertTriangle className="size-4 text-warning" />
            <AlertDescription className="text-xs">
              Full Qualification (6 fields) must be complete before scheduling. Use “Update Qualification” on the Call Log tab.
            </AlertDescription>
          </Alert>
        )}
        <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
          <DialogTrigger asChild>
            <Button
              size="sm"
              className="w-full gap-1.5"
              variant="outline"
              disabled={!isFullyQualified || lead.crmLocked}
            >
              {lead.crmLocked ? <Lock className="size-3.5" /> : <MapPinned className="size-3.5" />}
              {lead.crmLocked ? "CRM Locked" : "Schedule Physical Meeting"}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule Physical Meeting</DialogTitle>
              <DialogDescription>
                Submitting this transfers lead ownership to the assigned salesperson.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="space-y-3 py-2">
                <Controller
                  control={control}
                  name="meetingAt"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Date &amp; time</Label>
                      <Input type="datetime-local" {...field} />
                      {errors.meetingAt && <p className="text-[11px] text-destructive">{errors.meetingAt.message}</p>}
                    </div>
                  )}
                />
                <Controller
                  control={control}
                  name="location"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Location</Label>
                      <Input {...field} placeholder="Clinic address or city" />
                      {errors.location && <p className="text-[11px] text-destructive">{errors.location.message}</p>}
                    </div>
                  )}
                />
                {/* Amendment 2 (Theme 7) — name the sales employee on this screen. */}
                <Controller
                  control={control}
                  name="salesUsername"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Assign sales employee</Label>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger className="h-9" disabled={salesLoading}>
                          <SelectValue placeholder={salesLoading ? "Loading…" : "Select a salesperson"} />
                        </SelectTrigger>
                        <SelectContent>
                          <SalesUserOptions salesUsers={salesUsers} loading={salesLoading} />
                        </SelectContent>
                      </Select>
                      {errors.salesUsername && <p className="text-[11px] text-destructive">{errors.salesUsername.message}</p>}
                    </div>
                  )}
                />
                {/* Amendment 2 (Theme 7) — reconfirm the address (prefilled, editable). */}
                <Controller
                  control={control}
                  name="address"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Reconfirm address</Label>
                      <Input {...field} placeholder="Lead's confirmed address" />
                      <p className="text-[10px] text-muted-foreground">Confirm or correct — written back to the lead &amp; SAP.</p>
                      {errors.address && <p className="text-[11px] text-destructive">{errors.address.message}</p>}
                    </div>
                  )}
                />
                <Controller
                  control={control}
                  name="extraEmails"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Additional email recipients (optional)</Label>
                      <Input
                        {...field}
                        placeholder="e.g. manager@clinic.com, partner@clinic.com"
                      />
                      <p className="text-[10px] text-muted-foreground">
                        Comma-separated. Customer &amp; telecaller are included automatically.
                      </p>
                    </div>
                  )}
                />
                <Alert className="bg-primary/5 border-primary/30">
                  <AlertTriangle className="size-4 text-primary" />
                  <AlertDescription className="text-xs">
                    Confirming fires <code className="text-[10px]">lead.handoff_to_sales</code> and
                    assigns this lead to the named sales employee in SAP.
                  </AlertDescription>
                </Alert>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setScheduleOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isSubmitting}>Confirm &amp; Hand Off</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Handoff confirmation modal */}
        <Dialog open={handoffOpen} onOpenChange={setHandoffOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-success" />
                Handoff Confirmed
              </DialogTitle>
              <DialogDescription>
                Lead transferred to sales. They'll take it from the physical meeting onward.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2 text-sm">
              <div className="rounded-md border bg-card p-3 space-y-1.5">
                <div className="flex justify-between"><span className="text-muted-foreground">Lead</span><span className="font-medium">{lead.name}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Meeting at</span><span className="font-medium">{submittedMeetingAt ? new Date(submittedMeetingAt).toLocaleString() : "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Location</span><span className="font-medium truncate ml-2">{submittedLocation}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Assigned to</span><Badge className="text-[10px]">{assignedSalesperson}</Badge></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Stage</span><Badge variant="outline" className="text-[10px]">Physical Meeting Scheduled</Badge></div>
              </div>
              <p className="text-xs text-muted-foreground">
                Event <code className="text-[10px]">lead.handoff_to_sales</code> dispatched. The salesperson has been notified.
              </p>
            </div>
            <DialogFooter>
              <Button onClick={() => { setHandoffOpen(false); reset(physicalMeetingDefaults) }}>Got it</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Post-meeting workflow: summary upload (6h SLA), SLA countdowns, and
            decision-timeline confirmation — only once a physical meeting exists. */}
        {lead.latestPhysicalMeetingId != null && (
          <MeetingSlaPanel meetingId={lead.latestPhysicalMeetingId} />
        )}
      </CardContent>
    </Card>
  )
}

// ── Phase 3 SLA: summary upload + countdowns + confirm decision timeline ──
function MeetingSlaPanel({ meetingId }: { meetingId: number }) {
  const { data: sla, isLoading } = useMeetingSlaStatus(meetingId)
  const { mutateAsync: uploadSummary, isPending: uploading } = useUploadMeetingSummary(meetingId)
  const { mutateAsync: confirmTimeline, isPending: confirming } = useConfirmDecisionTimeline(meetingId)
  const [summaryFile, setSummaryFile] = useState<File | null>(null)

  const handleUpload = async () => {
    if (!summaryFile) {
      toast.error("Choose a summary file first")
      return
    }
    try {
      const res = await uploadSummary(summaryFile)
      toast.success(
        res.withinSla
          ? `Summary uploaded within SLA (${res.hoursElapsed}h elapsed)`
          : `Summary uploaded — SLA breached (${res.hoursElapsed}h elapsed)`,
      )
      setSummaryFile(null)
    } catch (err) {
      toast.error(readApiError(err, "Failed to upload meeting summary"))
    }
  }

  const handleConfirmTimeline = async () => {
    try {
      await confirmTimeline()
      toast.success("Decision timeline confirmed")
    } catch (err) {
      toast.error(readApiError(err, "Failed to confirm decision timeline"))
    }
  }

  const fmtRemaining = (ms: number) => {
    if (ms <= 0) return "overdue"
    const h = Math.floor(ms / 3_600_000)
    const m = Math.floor((ms % 3_600_000) / 60_000)
    return h > 0 ? `${h}h ${m}m left` : `${m}m left`
  }

  return (
    <div className="rounded-md border bg-card p-3 space-y-3">
      <div className="flex items-center gap-2 text-xs font-medium">
        <Timer className="size-3.5 text-blue-500" />
        Post-Meeting SLA
      </div>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">Loading SLA status…</p>
      ) : !sla ? (
        <p className="text-xs text-muted-foreground">SLA status unavailable.</p>
      ) : (
        <div className="space-y-2 text-xs">
          {/* Summary 6h SLA */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Summary (6h)</span>
            {sla.summary.uploaded ? (
              <Badge className="text-[10px] bg-success/10 text-success border-success/30">Uploaded</Badge>
            ) : sla.summary.breached ? (
              <Badge variant="outline" className="text-[10px] text-destructive border-destructive/40">Breached</Badge>
            ) : (
              <span className="text-muted-foreground">{fmtRemaining(sla.summary.remainingMs)}</span>
            )}
          </div>

          {/* Quote 12h SLA */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Quotation (12h)</span>
            {sla.quotation.created ? (
              <Badge className="text-[10px] bg-success/10 text-success border-success/30">Created</Badge>
            ) : sla.quotation.breached ? (
              <Badge variant="outline" className="text-[10px] text-destructive border-destructive/40">Breached</Badge>
            ) : (
              <span className="text-muted-foreground">{fmtRemaining(sla.quotation.remainingMs)}</span>
            )}
          </div>

          {/* Decision timeline */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Decision timeline</span>
            {sla.decisionTimelineConfirmed ? (
              <Badge className="text-[10px] bg-success/10 text-success border-success/30">Confirmed</Badge>
            ) : (
              <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" disabled={confirming} onClick={handleConfirmTimeline}>
                <CheckCircle2 className="size-3" />
                {confirming ? "Confirming…" : "Confirm"}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Summary upload — shown until a summary exists */}
      {!sla?.summary.uploaded && (
        <div className="space-y-1.5 pt-1 border-t">
          <Label className="text-xs">Upload meeting summary</Label>
          <div className="flex items-center gap-2">
            <Input
              type="file"
              accept="image/*,application/pdf,.doc,.docx"
              onChange={(e) => setSummaryFile(e.target.files?.[0] ?? null)}
              className="text-xs"
            />
            <Button size="sm" className="shrink-0 gap-1.5" disabled={uploading || !summaryFile} onClick={handleUpload}>
              <Upload className="size-3.5" />
              {uploading ? "Uploading…" : "Upload"}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
