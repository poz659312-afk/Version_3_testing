"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { usePathname } from "next/navigation"
import { AlertTriangle, Bell, CheckCircle2, Info, Megaphone, X, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useNotifications } from "@/hooks/use-notifications"
import type { Notification } from "@/lib/types"

const WATERMARK_KEY = "chameleon-notification-popup-watermark"
const DISMISSED_KEY = "chameleon-notification-popup-dismissed"

function renderMessageWithLinks(text: string | null) {
  if (!text) return "No description provided."
  const urlRegex = /(https?:\/\/[^\s]+)/g
  return text.split(urlRegex).map((part, index) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={index}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-amber-300 underline decoration-amber-300/40 underline-offset-4 hover:text-amber-200"
      >
        {part}
      </a>
    ) : (
      part
    )
  )
}

function typeIcon(notification: Notification) {
  switch (notification.type?.toLowerCase()) {
    case "success":
      return <CheckCircle2 className="h-7 w-7 text-emerald-400" />
    case "warning":
      return <AlertTriangle className="h-7 w-7 text-amber-400" />
    case "error":
    case "failure":
      return <XCircle className="h-7 w-7 text-rose-400" />
    case "info":
      return <Info className="h-7 w-7 text-sky-400" />
    default:
      return notification.provider === "Announcement"
        ? <Megaphone className="h-7 w-7 text-amber-400" />
        : <Bell className="h-7 w-7 text-amber-400" />
  }
}

export function NotificationPopup() {
  const { notifications, markAsRead } = useNotifications()
  const pathname = usePathname()
  const [watermark, setWatermark] = useState<number | null>(null)
  const [dismissedIds, setDismissedIds] = useState<Set<number>>(new Set())
  const [closingId, setClosingId] = useState<number | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  // First run on this device: remember the newest existing notification so a
  // backlog of old unread items does not turn into a popup queue. Announcements
  // are exempt because they are explicitly sent to be seen.
  useEffect(() => {
    try {
      const storedWatermark = window.localStorage.getItem(WATERMARK_KEY)
      const storedDismissed = window.localStorage.getItem(DISMISSED_KEY)
      if (storedDismissed) setDismissedIds(new Set(JSON.parse(storedDismissed)))
      if (storedWatermark !== null) {
        setWatermark(Number(storedWatermark) || 0)
      } else if (notifications.length > 0) {
        const newest = Math.max(...notifications.map((notification) => notification.id))
        window.localStorage.setItem(WATERMARK_KEY, String(newest))
        setWatermark(newest)
      } else {
        window.localStorage.setItem(WATERMARK_KEY, "0")
        setWatermark(0)
      }
    } catch {
      setWatermark(0)
    }
    // Intentionally run once on mount; notifications are read for initialization.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const queue = useMemo(() => {
    if (watermark === null) return []
    return notifications
      .filter((notification) =>
        notification.seen !== "true" &&
        !dismissedIds.has(notification.id) &&
        (notification.provider === "Announcement" || notification.id > watermark)
      )
      .sort((a, b) => a.id - b.id)
  }, [notifications, watermark, dismissedIds])

  const current = queue[0]
  const suppressed = pathname?.startsWith("/auth") || pathname?.startsWith("/ide")

  const closeCurrent = useCallback(async () => {
    if (!current || closingId === current.id) return
    setClosingId(current.id)
    try {
      await markAsRead(current.id)
    } finally {
      // Even if the network update fails, do not trap the user in a popup loop.
      // The notification remains in the bell/history until it is marked seen.
      setDismissedIds((previous) => {
        const next = new Set(previous)
        next.add(current.id)
        try {
          window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next].slice(-200)))
        } catch {}
        return next
      })
      setClosingId(null)
    }
  }, [current, closingId, markAsRead])

  useEffect(() => {
    if (!current || suppressed) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    closeButtonRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") void closeCurrent()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [current, suppressed, closeCurrent])

  if (!current || suppressed || typeof document === "undefined") return null

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close notification"
        className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-md animate-notif-backdrop-enter"
        onClick={() => void closeCurrent()}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-popup-title"
        aria-describedby="notification-popup-message"
        className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-amber-400/30 bg-zinc-950/95 text-zinc-50 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)] animate-notif-modal-enter"
      >
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-amber-400/20 blur-[80px]" />
        <div className="relative p-7">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/10">
              {typeIcon(current)}
            </div>
            <div className="flex items-center gap-2">
              {queue.length > 1 && (
                <Badge variant="outline" className="border-amber-400/30 bg-amber-400/10 text-amber-200">
                  1 of {queue.length}
                </Badge>
              )}
              <Button
                ref={closeButtonRef}
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void closeCurrent()}
                disabled={closingId === current.id}
                aria-label="Close notification"
                className="rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.25em] text-amber-300">
            {current.provider || "Chameleon"}
          </p>
          <h2 id="notification-popup-title" className="text-2xl font-bold leading-tight">
            {current.title || "New notification"}
          </h2>
          <div
            id="notification-popup-message"
            className="mt-4 max-h-[45vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-7 text-zinc-300"
          >
            {renderMessageWithLinks(current.message_content)}
          </div>

          <Button
            type="button"
            onClick={() => void closeCurrent()}
            disabled={closingId === current.id}
            className="mt-7 w-full rounded-2xl bg-amber-400 py-6 font-bold text-black shadow-lg shadow-amber-400/20 hover:bg-amber-300"
          >
            {closingId === current.id ? "Closing…" : queue.length > 1 ? "Got it — next" : "Got it"}
          </Button>
        </div>
      </section>
    </div>,
    document.body
  )
}
