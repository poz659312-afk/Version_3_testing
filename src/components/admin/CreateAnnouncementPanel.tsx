"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Loader2, Megaphone, Search, Send, Users } from "lucide-react"
import { toast } from "sonner"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  createAnnouncement,
  previewAnnouncementRecipients,
  searchAnnouncementUsers,
} from "@/app/admin/announcement-actions"
import {
  ANNOUNCEMENT_TYPES,
  AnnouncementAudience,
  AnnouncementTarget,
  AnnouncementType,
  describeAnnouncementTarget,
} from "@/lib/announcement-targeting"
import { ALLOWED_SPECIALIZATIONS } from "@/lib/validation"

type Mode = AnnouncementTarget["mode"]

interface UserOption {
  auth_id: string
  username: string | null
  email: string | null
  current_level: number | null
  specialization: string | null
}

interface Preview {
  count: number
  description: string
  sample: { username: string; current_level: number | null; specialization: string | null }[]
}

const LEVEL_OPTIONS = [
  { value: 1, label: "Level 1" },
  { value: 2, label: "Level 2" },
  { value: 3, label: "Level 3" },
  { value: 4, label: "Level 4" },
  { value: 0, label: "Graduated" },
]

export default function CreateAnnouncementPanel() {
  const [mode, setMode] = useState<Mode>("all")
  const [title, setTitle] = useState("")
  const [message, setMessage] = useState("")
  const [type, setType] = useState<AnnouncementType>("info")
  const [link, setLink] = useState("")
  const [levels, setLevels] = useState<number[]>([])
  const [specializations, setSpecializations] = useState<string[]>([])
  const [audience, setAudience] = useState<AnnouncementAudience>("all")
  const [userSearch, setUserSearch] = useState("")
  const [userOptions, setUserOptions] = useState<UserOption[]>([])
  const [selectedUser, setSelectedUser] = useState<UserOption | null>(null)
  const [searching, setSearching] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const requestIdRef = useRef<string>("")

  const target = useMemo<AnnouncementTarget>(() => {
    if (mode === "all") return { mode: "all" }
    if (mode === "user") return { mode: "user", userAuthId: selectedUser?.auth_id }
    return { mode: "segment", levels, specializations, audience }
  }, [mode, selectedUser, levels, specializations, audience])

  const targetReady = mode !== "user" || Boolean(selectedUser)
  const contentReady = title.trim().length >= 3 && message.trim().length > 0

  const refreshPreview = useCallback(async () => {
    if (!targetReady) {
      setPreview(null)
      setPreviewError(null)
      return
    }
    setPreviewing(true)
    try {
      const result = await previewAnnouncementRecipients(target)
      if (result.error) {
        setPreview(null)
        setPreviewError(result.error)
        return
      }
      setPreview(result)
      setPreviewError(null)
    } catch (error) {
      setPreview(null)
      setPreviewError(error instanceof Error ? error.message : "Could not preview recipients.")
    } finally {
      setPreviewing(false)
    }
  }, [target, targetReady])

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshPreview(), 450)
    return () => window.clearTimeout(timer)
  }, [refreshPreview])

  useEffect(() => {
    if (mode !== "user" || userSearch.trim().length < 2) {
      setUserOptions([])
      return
    }
    const timer = window.setTimeout(async () => {
      setSearching(true)
      try {
        const result = await searchAnnouncementUsers(userSearch)
        setUserOptions(result.users)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "User search failed.")
      } finally {
        setSearching(false)
      }
    }, 350)
    return () => window.clearTimeout(timer)
  }, [mode, userSearch])

  const toggleValue = <T,>(values: T[], value: T, setter: (next: T[]) => void) => {
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value])
  }

  const openConfirmation = () => {
    if (!contentReady) {
      toast.error("Add a title (at least 3 characters) and a message first.")
      return
    }
    if (!targetReady || !preview || preview.count === 0) {
      toast.error(previewError || "Choose a target with at least one recipient first.")
      return
    }
    requestIdRef.current = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
    setConfirmOpen(true)
  }

  const send = async () => {
    if (sending) return
    setSending(true)
    try {
      const result = await createAnnouncement({
        title,
        message,
        type,
        link: link.trim() || undefined,
        target,
        clientRequestId: requestIdRef.current,
      })
      if (!result.success) {
        toast.error(result.error || "Failed to send announcement.")
        return
      }
      toast.success(
        result.duplicate
          ? "This announcement was already sent."
          : `Announcement sent to ${(result.recipientCount ?? 0).toLocaleString()} user${result.recipientCount === 1 ? "" : "s"}.`
      )
      setConfirmOpen(false)
      setTitle("")
      setMessage("")
      setLink("")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send announcement.")
    } finally {
      setSending(false)
    }
  }

  return (
    <Card className="overflow-hidden border-amber-400/20 bg-card shadow-md">
      <CardHeader className="border-b border-amber-400/10 bg-gradient-to-r from-amber-400/10 via-transparent to-transparent">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/30 bg-black text-amber-400">
            <Megaphone className="h-5 w-5" />
          </div>
          <div>
            <CardTitle>Create announcement</CardTitle>
            <CardDescription>
              Send a normal Chameleon notification that also appears as a popup. Banned users are excluded.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-7 p-6">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Announcement target">
          {([
            ["all", "All users"],
            ["user", "Specific user"],
            ["segment", "Level / department"],
          ] as [Mode, string][]).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant={mode === value ? "default" : "outline"}
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={mode === value ? "bg-amber-400 font-bold text-black hover:bg-amber-300" : ""}
            >
              {label}
            </Button>
          ))}
        </div>

        {mode === "user" && (
          <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-4">
            <Label htmlFor="announcement-user-search">Search by username or email</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="announcement-user-search"
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Start typing a username or email…"
                className="pl-10"
              />
              {searching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin" />}
            </div>
            {selectedUser && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge className="bg-amber-400 text-black hover:bg-amber-400">Selected</Badge>
                <span className="font-semibold">{selectedUser.username || "Unnamed user"}</span>
                <span className="text-muted-foreground">{selectedUser.email}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedUser(null)}>Clear</Button>
              </div>
            )}
            {userOptions.length > 0 && (
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {userOptions.map((user) => (
                  <button
                    key={user.auth_id}
                    type="button"
                    onClick={() => setSelectedUser(user)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{user.username || "Unnamed user"}</span>
                      <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {user.current_level ? `Level ${user.current_level}` : "Graduated"} · {user.specialization || "No department"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === "segment" && (
          <div className="grid gap-6 rounded-2xl border border-border bg-muted/20 p-4 lg:grid-cols-3">
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">Levels</legend>
              {LEVEL_OPTIONS.map((option) => (
                <label key={option.value} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={levels.includes(option.value)}
                    onCheckedChange={() => toggleValue(levels, option.value, setLevels)}
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">Departments</legend>
              {ALLOWED_SPECIALIZATIONS.map((specialization) => (
                <label key={specialization} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={specializations.includes(specialization)}
                    onCheckedChange={() => toggleValue(specializations, specialization, setSpecializations)}
                  />
                  {specialization}
                </label>
              ))}
            </fieldset>
            <div className="space-y-3">
              <Label htmlFor="announcement-audience">Account type</Label>
              <Select value={audience} onValueChange={(value) => setAudience(value as AnnouncementAudience)}>
                <SelectTrigger id="announcement-audience"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Everyone matching filters</SelectItem>
                  <SelectItem value="students">Students only</SelectItem>
                  <SelectItem value="admins">Admins</SelectItem>
                  <SelectItem value="super_admins">Super admins</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs leading-5 text-muted-foreground">
                Filters combine with AND across groups and OR inside each group. Example: Level 4 + Data Science means only Level 4 Data Science users.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[1fr_220px]">
          <div className="space-y-2">
            <Label htmlFor="announcement-title">Title</Label>
            <Input
              dir="auto"
              className="text-start [unicode-bidi:plaintext]"
              id="announcement-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="e.g. Final exam schedule updated"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="announcement-type">Type</Label>
            <Select value={type} onValueChange={(value) => setType(value as AnnouncementType)}>
              <SelectTrigger id="announcement-type"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ANNOUNCEMENT_TYPES.map((value) => (
                  <SelectItem key={value} value={value} className="capitalize">{value}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="announcement-message">Message</Label>
            <span className="text-xs text-muted-foreground">{message.length}/2000</span>
          </div>
          <Textarea
            dir="auto"
            className="text-start [unicode-bidi:plaintext]"
            id="announcement-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={2000}
            rows={6}
            placeholder="Write the announcement users will see in the popup and notification list…"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="announcement-link">Optional https link</Label>
          <Input
            dir="ltr"
            className="text-left"
            id="announcement-link"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="https://…"
            inputMode="url"
          />
        </div>

        <div className="flex flex-col gap-4 rounded-2xl border border-amber-400/20 bg-black/[0.03] p-4 dark:bg-amber-400/[0.04] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-sm">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div>
              {previewing ? (
                <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Counting recipients…</span>
              ) : preview ? (
                <>
                  <p className="font-semibold">
                    {preview.count.toLocaleString()} recipient{preview.count === 1 ? "" : "s"} · {preview.description}
                  </p>
                  {preview.sample.length > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Includes {preview.sample.map((user) => user.username).join(", ")}{preview.count > preview.sample.length ? "…" : ""}
                    </p>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">{previewError || describeAnnouncementTarget(target)}</span>
              )}
            </div>
          </div>
          <Button
            type="button"
            onClick={openConfirmation}
            disabled={sending || previewing || !contentReady || !preview || preview.count === 0}
            className="shrink-0 bg-amber-400 font-bold text-black hover:bg-amber-300"
          >
            <Send className="mr-2 h-4 w-4" /> Review & send
          </Button>
        </div>
      </CardContent>

      <Dialog open={confirmOpen} onOpenChange={(open) => !sending && setConfirmOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send this announcement?</DialogTitle>
            <DialogDescription>
              It will create {preview?.count.toLocaleString()} normal notification{preview?.count === 1 ? "" : "s"} for {preview?.description}. Users will see it as a popup and in their notification list.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl border border-amber-400/20 bg-muted/30 p-4">
            <p dir="auto" className="font-bold text-start [unicode-bidi:plaintext]">{title}</p>
            <p dir="auto" className="mt-2 whitespace-pre-wrap text-start text-sm leading-6 text-muted-foreground [unicode-bidi:plaintext]">{message}</p>
            {link.trim() && <p className="mt-2 break-all text-sm text-amber-600 dark:text-amber-300">{link.trim()}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)} disabled={sending}>Cancel</Button>
            <Button type="button" onClick={() => void send()} disabled={sending} className="bg-amber-400 font-bold text-black hover:bg-amber-300">
              {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              {sending ? "Sending…" : "Send announcement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
