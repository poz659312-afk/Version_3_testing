'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { getServerStudentSession } from '@/lib/auth-server'
import { checkRateLimit, RateLimitTier } from '@/lib/rate-limit'
import {
  AnnouncementInput,
  AnnouncementTarget,
  describeAnnouncementTarget,
  validateAnnouncementInput,
} from '@/lib/announcement-targeting'

const MAX_RECIPIENTS = 10_000
const PAGE_SIZE = 1_000
const INSERT_CHUNK = 500

// Best-effort idempotency for double-clicks/retries within one server instance.
const recentSends = new Map<string, { count: number; at: number }>()

async function checkSuperAdmin() {
  const session = await getServerStudentSession()
  if (!session || !session.is_super_admin || session.is_banned) {
    throw new Error('Unauthorized. Super Admin access required.')
  }
  return session
}

// Minimal structural type for the Supabase query builder chains used below.
interface QueryBuilder {
  eq: (column: string, value: unknown) => QueryBuilder
  in: (column: string, values: unknown[]) => QueryBuilder
  is: (column: string, value: null) => QueryBuilder
  or: (filters: string) => QueryBuilder
  then: PromiseLike<{ data: Recipient[] | null; error: { message: string } | null }>['then']
}

interface Recipient {
  auth_id: string
  username: string | null
  current_level: number | null
  specialization: string | null
}

function applyAudience(query: QueryBuilder, audience: AnnouncementTarget['audience']) {
  if (audience === 'admins') return query.or('is_admin.eq.true,is_super_admin.eq.true')
  if (audience === 'super_admins') return query.eq('is_super_admin', true)
  if (audience === 'students') return query.or('is_admin.eq.false,is_admin.is.null').or('is_super_admin.eq.false,is_super_admin.is.null')
  return query
}

async function fetchRecipients(target: AnnouncementTarget): Promise<Recipient[]> {
  const supabase = createAdminClient()
  const byId = new Map<string, Recipient>()

  const collect = async (build: (query: QueryBuilder) => QueryBuilder) => {
    for (let from = 0; ; from += PAGE_SIZE) {
      let query = supabase
        .from('chameleons')
        .select('auth_id, username, current_level, specialization')
        .or('is_banned.eq.false,is_banned.is.null')
        .order('auth_id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1)
      query = build(query)
      const { data, error } = await query
      if (error) throw new Error(`Failed to resolve recipients: ${error.message}`)
      for (const row of data || []) {
        if (row.auth_id) byId.set(row.auth_id, row)
      }
      if (!data || data.length < PAGE_SIZE) break
      if (byId.size > MAX_RECIPIENTS) break
    }
  }

  if (target.mode === 'user') {
    await collect((query) => query.eq('auth_id', target.userAuthId))
  } else if (target.mode === 'all') {
    await collect((query) => query)
  } else {
    const levels = target.levels || []
    const numericLevels = levels.filter((level) => level > 0)
    const includeGraduated = levels.includes(0)

    const segmentFilters = (query: QueryBuilder) => {
      let next = query
      if (target.specializations?.length) next = next.in('specialization', target.specializations)
      return applyAudience(next, target.audience)
    }

    if (numericLevels.length > 0) {
      await collect((query) => segmentFilters(query).in('current_level', numericLevels))
    }
    if (includeGraduated) {
      await collect((query) => segmentFilters(query).is('current_level', null))
    }
    if (numericLevels.length === 0 && !includeGraduated) {
      await collect((query) => segmentFilters(query))
    }
  }

  if (byId.size > MAX_RECIPIENTS) {
    throw new Error(`This announcement would reach more than ${MAX_RECIPIENTS.toLocaleString()} users. Narrow the target and try again.`)
  }
  return [...byId.values()]
}

export async function searchAnnouncementUsers(search: string) {
  const admin = await checkSuperAdmin()
  const limit = checkRateLimit(`announcement-search:${admin.auth_id}`, RateLimitTier.READ)
  if (!limit.success) throw new Error('Too many searches. Please wait a moment.')

  const term = (search || '').replace(/[%_,()]/g, ' ').trim().slice(0, 80)
  if (term.length < 2) return { users: [] }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('chameleons')
    .select('auth_id, username, email, current_level, specialization')
    .or('is_banned.eq.false,is_banned.is.null')
    .or(`username.ilike.%${term}%,email.ilike.%${term}%`)
    .order('username', { ascending: true })
    .limit(10)

  if (error) throw new Error(`Failed to search users: ${error.message}`)
  return { users: data || [] }
}

export async function previewAnnouncementRecipients(target: AnnouncementTarget) {
  const admin = await checkSuperAdmin()
  const limit = checkRateLimit(`announcement-preview:${admin.auth_id}`, RateLimitTier.READ)
  if (!limit.success) throw new Error('Too many previews. Please wait a moment.')

  // Reuse the same validation as sending (with harmless placeholder content).
  // Return validation failures as a value, not a throw: a thrown server-action
  // error is logged as a runtime error and its message is redacted in
  // production, so the panel could only show a generic failure.
  let validated: AnnouncementInput
  try {
    validated = validateAnnouncementInput({
      title: 'Preview announcement',
      message: 'Preview',
      type: 'info',
      clientRequestId: 'preview',
      target,
    })
  } catch (error) {
    return {
      count: 0,
      description: '',
      sample: [],
      error: error instanceof Error ? error.message : 'Invalid announcement target.',
    }
  }
  const recipients = await fetchRecipients(validated.target)
  return {
    count: recipients.length,
    description: describeAnnouncementTarget(validated.target),
    sample: recipients.slice(0, 5).map((recipient) => ({
      username: recipient.username || 'Unnamed user',
      current_level: recipient.current_level,
      specialization: recipient.specialization,
    })),
    error: null,
  }
}

export async function createAnnouncement(rawInput: AnnouncementInput) {
  const admin = await checkSuperAdmin()
  let input: AnnouncementInput
  try {
    input = validateAnnouncementInput(rawInput)
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Invalid announcement.',
    }
  }

  const dedupeKey = `${admin.auth_id}:${input.clientRequestId}`
  const previous = recentSends.get(dedupeKey)
  if (previous && Date.now() - previous.at < 10 * 60 * 1000) {
    return { success: true, recipientCount: previous.count, duplicate: true }
  }

  const limit = checkRateLimit(`announcement-send:${admin.auth_id}`, RateLimitTier.SENSITIVE)
  if (!limit.success) {
    return { success: false, error: 'Too many announcements sent in a short time. Please wait before sending another.' }
  }

  const recipients = await fetchRecipients(input.target)
  if (recipients.length === 0) {
    return { success: false, error: 'No users match this target, so nothing was sent.' }
  }

  const message = input.link ? `${input.message}\n\n${input.link}` : input.message
  const rows = recipients.map((recipient) => ({
    auth_id: recipient.auth_id,
    title: input.title,
    message_content: message,
    type: input.type,
    provider: 'Announcement',
    seen: 'false',
  }))

  const supabase = createAdminClient()
  for (let index = 0; index < rows.length; index += INSERT_CHUNK) {
    const { error } = await supabase.from('Notifications').insert(rows.slice(index, index + INSERT_CHUNK))
    if (error) {
      console.error('Failed to insert announcement notifications:', error)
      return {
        success: false,
        error: index === 0
          ? 'Failed to send the announcement. Nothing was delivered.'
          : `Sending stopped after ${index} notifications. Please check before retrying to avoid duplicates.`,
      }
    }
  }

  recentSends.set(dedupeKey, { count: recipients.length, at: Date.now() })

  // Best-effort audit trail in the existing admin audit log.
  try {
    await supabase.from('admin_audit_logs').insert({
      admin_auth_id: admin.auth_id,
      admin_email: admin.email || 'unknown',
      admin_username: admin.username || 'unknown',
      action: 'create_announcement',
      target_auth_id: input.target.mode === 'user' ? input.target.userAuthId : null,
      target_email: null,
      target_username: null,
      details: {
        title: input.title,
        type: input.type,
        target: input.target,
        targetDescription: describeAnnouncementTarget(input.target),
        recipientCount: recipients.length,
      },
    })
  } catch (error) {
    console.error('Failed to write announcement audit log:', error)
  }

  return { success: true, recipientCount: recipients.length, duplicate: false }
}
