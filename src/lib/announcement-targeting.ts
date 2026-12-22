import { ALLOWED_SPECIALIZATIONS } from './validation'

export const ANNOUNCEMENT_TYPES = ['info', 'success', 'warning', 'error'] as const
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number]
export type AnnouncementAudience = 'all' | 'students' | 'admins' | 'super_admins'

export interface AnnouncementTarget {
  mode: 'all' | 'user' | 'segment'
  userAuthId?: string
  /** 1-4 for levels, 0 for graduated / no current level. */
  levels?: number[]
  specializations?: string[]
  audience?: AnnouncementAudience
}

export interface AnnouncementInput {
  title: string
  message: string
  type: AnnouncementType
  link?: string
  target: AnnouncementTarget
  clientRequestId: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function validateAnnouncementInput(input: AnnouncementInput): AnnouncementInput {
  const title = input.title?.trim()
  const message = input.message?.trim()
  if (!title || title.length < 3 || title.length > 120) throw new Error('Title must be between 3 and 120 characters.')
  if (!message || message.length > 2000) throw new Error('Message must be between 1 and 2000 characters.')
  if (!ANNOUNCEMENT_TYPES.includes(input.type)) throw new Error('Invalid announcement type.')
  if (!input.clientRequestId || input.clientRequestId.length > 100) throw new Error('Invalid request id.')

  let link = input.link?.trim() || undefined
  if (link) {
    let url: URL
    try { url = new URL(link) } catch { throw new Error('Link must be a valid https URL.') }
    if (url.protocol !== 'https:') throw new Error('Link must be a valid https URL.')
    link = url.toString()
  }

  const target = input.target
  if (!target || !['all', 'user', 'segment'].includes(target.mode)) throw new Error('Invalid announcement target.')

  if (target.mode === 'user') {
    if (!target.userAuthId || !UUID_RE.test(target.userAuthId)) throw new Error('Select a valid user.')
    return { title, message, type: input.type, link, clientRequestId: input.clientRequestId, target: { mode: 'user', userAuthId: target.userAuthId } }
  }

  if (target.mode === 'all') {
    return { title, message, type: input.type, link, clientRequestId: input.clientRequestId, target: { mode: 'all' } }
  }

  const levels = [...new Set(target.levels || [])]
  if (levels.some((level) => !Number.isInteger(level) || level < 0 || level > 4)) throw new Error('Invalid level selection.')

  const specializations = [...new Set(target.specializations || [])]
  if (specializations.some((spec) => !(ALLOWED_SPECIALIZATIONS as readonly string[]).includes(spec))) {
    throw new Error('Invalid department selection.')
  }

  const audience = target.audience || 'all'
  if (!['all', 'students', 'admins', 'super_admins'].includes(audience)) throw new Error('Invalid audience selection.')
  if (levels.length === 0 && specializations.length === 0 && audience === 'all') {
    throw new Error('Choose at least one level, department, or audience filter — or use All users.')
  }

  return {
    title,
    message,
    type: input.type,
    link,
    clientRequestId: input.clientRequestId,
    target: { mode: 'segment', levels, specializations, audience },
  }
}

export function describeAnnouncementTarget(target: AnnouncementTarget): string {
  if (target.mode === 'all') return 'All users'
  if (target.mode === 'user') return 'One selected user'
  const parts: string[] = []
  if (target.levels?.length) {
    parts.push(target.levels.map((level) => (level === 0 ? 'Graduated' : `Level ${level}`)).join(', '))
  }
  if (target.specializations?.length) parts.push(target.specializations.join(', '))
  if (target.audience && target.audience !== 'all') {
    parts.push(target.audience === 'super_admins' ? 'Super admins' : target.audience === 'admins' ? 'Admins' : 'Students')
  }
  return parts.join(' · ') || 'Selected segment'
}
