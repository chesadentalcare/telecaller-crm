"use client"

// DND (Do Not Disturb) — the doctor asked not to be called. This is a WARNING only:
// the lead keeps coming in Calls Due as usual. The telecaller decides whether to call,
// or logs "DND" in the call log without calling (a valid response).

import { Ban } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { LeadDnd } from "@/lib/types/lead"

const fmt = (at: string | null) =>
  at ? new Date(at).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""

const who = (dnd: LeadDnd) => [dnd.by && `by ${dnd.by}`, fmt(dnd.at)].filter(Boolean).join(" · ")

/** Bold red "DND" chip — shown next to the lead name wherever the lead appears. */
export function DndBadge({ dnd, className }: { dnd?: LeadDnd | null; className?: string }) {
  if (!dnd) return null
  return (
    <Badge
      className={cn("gap-1 bg-red-600 text-white border-red-700 text-[10px] font-extrabold tracking-wide hover:bg-red-600", className)}
      title={[dnd.note, who(dnd)].filter(Boolean).join(" — ") || "Doctor asked not to be called"}
    >
      <Ban className="size-3" />DND
    </Badge>
  )
}

/** One-line red notice with the reason — for call cards and the lead page. */
export function DndNotice({ dnd, className, children }: { dnd?: LeadDnd | null; className?: string; children?: React.ReactNode }) {
  if (!dnd) return null
  return (
    <div className={cn("flex flex-wrap items-start gap-1.5 rounded-md border border-red-300 bg-red-50 px-2 py-1 text-[11px] text-red-700", className)}>
      <Ban className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="font-extrabold">DND — doctor asked not to be called.</span>{" "}
        {dnd.note && <span className="font-semibold">“{dnd.note}”</span>}
        {who(dnd) && <span className="text-red-600/80"> ({who(dnd)})</span>}
        <span className="block text-red-600/80">Call only if needed — or log “DND” in the call log without calling.</span>
      </span>
      {children}
    </div>
  )
}
