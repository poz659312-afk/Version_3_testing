import 'server-only'

import { getServerStudentSession } from '@/lib/auth-server'
import { createAdminClient } from '@/lib/supabase/admin'
import { SHARED_QUIZ_CLUSTERS } from '@/lib/quiz-mapping'
import {
  choosePersona,
  percentileAmongActive,
  prettifySlug,
  rankAmong,
  RECAP_END_UTC,
  RECAP_START_UTC,
  summarizeActivity,
  summarizeQuizAttempts,
  type RecapData,
  type RecapQuizAttempt,
} from '@/lib/recap-2026'

// Supabase rows are validated by the selected columns below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>

const PAGE_SIZE = 1000
const OWN_ROW_LIMIT = 20000
const GLOBAL_ROW_LIMIT = 60000

async function safe<T>(label: string, partialSources: string[], task: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await task()
  } catch (error) {
    console.error(`[recap-2026] ${label} unavailable`, error)
    partialSources.push(label)
    return fallback
  }
}

async function fetchAll(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  queryFactory: () => any,
  limit = OWN_ROW_LIMIT,
): Promise<Row[]> {
  const rows: Row[] = []
  for (let from = 0; from < limit; from += PAGE_SIZE) {
    const to = Math.min(from + PAGE_SIZE - 1, limit - 1)
    const { data, error } = await queryFactory().range(from, to)
    if (error) throw error
    const page = Array.isArray(data) ? data : []
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  return rows
}

async function countRows(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  queryFactory: () => any,
): Promise<number> {
  const { count, error } = await queryFactory()
  if (error) throw error
  return count || 0
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function in2026(query: any, column: string) {
  return query.gte(column, RECAP_START_UTC).lt(column, RECAP_END_UTC)
}

function countBy(rows: Row[], key: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const value = row[key]
    if (!value) continue
    counts.set(String(value), (counts.get(String(value)) || 0) + 1)
  }
  return counts
}

const languageByExtension: Record<string, string> = {
  py: 'Python', js: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript',
  java: 'Java', cpp: 'C++', cc: 'C++', c: 'C', r: 'R', ipynb: 'Jupyter Notebook',
  html: 'HTML', css: 'CSS', json: 'JSON', md: 'Markdown', sql: 'SQL',
}

export async function getRecap2026(): Promise<RecapData | null> {
  const session = await getServerStudentSession()
  if (!session) return null

  const supabase = createAdminClient()
  const partialSources: string[] = []
  const authId = session.auth_id

  const [
    quizAttempts,
    quizCatalog,
    memberships,
    createdSpaces,
    messages,
    reactionsGivenRows,
    challengesStartedRows,
    ownDailyProgress,
    resourcesRows,
    pollsRows,
    pollVotesRows,
    notificationsCount,
    ideFiles,
    contributorRows,
    reportsRows,
    globalQuizRows,
    globalMessageRows,
    allStudents,
    studentsJoined,
    spacesCreatedTotal,
    summariesPublishedTotal,
    globalQuizAttemptsTotal,
    globalMessagesTotal,
  ] = await Promise.all([
    safe('quiz attempts', partialSources, () => fetchAll(() => in2026(
      supabase.from('quiz_data')
        .select('quiz_id, score, total_questions, solved_at')
        .eq('auth_id', authId)
        .order('solved_at', { ascending: true }),
      'solved_at',
    )), [] as Row[]),
    safe('quiz catalog', partialSources, () => fetchAll(() =>
      supabase.from('quiz_department').select('code, subject_id'), GLOBAL_ROW_LIMIT), [] as Row[]),
    safe('study space memberships', partialSources, () => fetchAll(() =>
      supabase.from('study_room_members')
        .select('room_id, role, status, joined_at')
        .eq('user_id', authId)
        .order('joined_at', { ascending: true })), [] as Row[]),
    safe('created study spaces', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_rooms').select('id, created_at').eq('created_by', authId), 'created_at',
    )), [] as Row[]),
    safe('community messages', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_room_messages')
        .select('id, room_id, is_question, created_at')
        .eq('user_id', authId)
        .order('created_at', { ascending: true }),
      'created_at',
    )), [] as Row[]),
    safe('reactions given', partialSources, () => fetchAll(() =>
      supabase.from('study_room_message_reactions').select('message_id').eq('user_id', authId)), [] as Row[]),
    safe('challenges started', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_room_challenges').select('id, status, created_at').eq('started_by', authId),
      'created_at',
    )), [] as Row[]),
    safe('daily challenges', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_room_challenge_progress')
        .select('challenge_id, is_completed, completed_at')
        .eq('user_id', authId)
        .eq('is_completed', true),
      'completed_at',
    )), [] as Row[]),
    safe('shared resources', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_room_resources').select('id, created_at').eq('added_by', authId), 'created_at',
    )), [] as Row[]),
    safe('polls created', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_room_polls').select('id, created_at').eq('created_by', authId), 'created_at',
    )), [] as Row[]),
    safe('poll votes', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_room_poll_votes').select('poll_id, created_at').eq('user_id', authId), 'created_at',
    )), [] as Row[]),
    safe('notifications', partialSources, () => countRows(() => in2026(
      supabase.from('Notifications').select('id', { count: 'exact', head: true }).eq('auth_id', authId),
      'created_at',
    )), 0),
    safe('IDE files', partialSources, () => fetchAll(() => in2026(
      supabase.from('ide_files')
        .select('name, content, share_enabled, created_at, updated_at')
        .eq('owner_id', authId)
        .order('updated_at', { ascending: true }),
      'updated_at',
    ), 2000), [] as Row[]),
    safe('contributor profile', partialSources, () => fetchAll(() =>
      supabase.from('contributors').select('id').eq('admin_id', authId), 10), [] as Row[]),
    safe('reports', partialSources, () => fetchAll(() => in2026(
      supabase.from('reports').select('id, status, created_at, resolved_at').eq('user_id', authId),
      'created_at',
    )), [] as Row[]),
    safe('global quiz activity', partialSources, () => fetchAll(() => in2026(
      supabase.from('quiz_data').select('auth_id, total_questions').order('solved_at', { ascending: true }),
      'solved_at',
    ), GLOBAL_ROW_LIMIT), [] as Row[]),
    safe('global community activity', partialSources, () => fetchAll(() => in2026(
      supabase.from('study_room_messages').select('user_id').order('created_at', { ascending: true }),
      'created_at',
    ), GLOBAL_ROW_LIMIT), [] as Row[]),
    safe('student totals', partialSources, () => fetchAll(() =>
      supabase.from('chameleons').select('auth_id, specialization, current_level'), GLOBAL_ROW_LIMIT), [] as Row[]),
    safe('students joined', partialSources, () => countRows(() => in2026(
      supabase.from('chameleons').select('auth_id', { count: 'exact', head: true }), 'created_at',
    )), 0),
    safe('global study spaces', partialSources, () => countRows(() => in2026(
      supabase.from('study_rooms').select('id', { count: 'exact', head: true }), 'created_at',
    )), 0),
    safe('global summaries', partialSources, () => countRows(() => in2026(
      supabase.from('summaries').select('id', { count: 'exact', head: true }).eq('status', 'published'),
      'created_at',
    )), 0),
    safe('global quiz total', partialSources, () => countRows(() => in2026(
      supabase.from('quiz_data').select('auth_id', { count: 'exact', head: true }), 'solved_at',
    )), 0),
    safe('global message total', partialSources, () => countRows(() => in2026(
      supabase.from('study_room_messages').select('id', { count: 'exact', head: true }), 'created_at',
    )), 0),
  ])

  if (quizAttempts.length >= OWN_ROW_LIMIT) partialSources.push('quiz attempts (capped)')
  if (messages.length >= OWN_ROW_LIMIT) partialSources.push('community messages (capped)')
  if (ideFiles.length >= 2000) partialSources.push('IDE files (capped)')
  if (globalQuizRows.length >= GLOBAL_ROW_LIMIT) partialSources.push('global quiz activity (capped)')
  if (globalMessageRows.length >= GLOBAL_ROW_LIMIT) partialSources.push('global community activity (capped)')
  if (allStudents.length >= GLOBAL_ROW_LIMIT) partialSources.push('student totals (capped)')

  const approvedMemberships = memberships.filter((row) => !row.status || row.status === 'approved')
  const joinedIn2026 = approvedMemberships.filter((row) => {
    const time = new Date(row.joined_at).getTime()
    return time >= new Date(RECAP_START_UTC).getTime() && time < new Date(RECAP_END_UTC).getTime()
  })
  const roomIds = [...new Set(approvedMemberships.map((row) => row.room_id).filter(Boolean))]

  const [fellowMembers, reactionsReceived, reactionsGiven2026, summaries] = await Promise.all([
    safe('fellow students', partialSources, async () => {
      if (!roomIds.length) return [] as Row[]
      const rows: Row[] = []
      for (let index = 0; index < roomIds.length; index += 100) {
        rows.push(...await fetchAll(() =>
          supabase.from('study_room_members')
            .select('user_id')
            .in('room_id', roomIds.slice(index, index + 100))
            .eq('status', 'approved'), GLOBAL_ROW_LIMIT))
      }
      return rows
    }, [] as Row[]),
    safe('reactions received', partialSources, async () => {
      const messageIds = messages.map((row) => row.id).filter(Boolean)
      if (!messageIds.length) return 0
      let total = 0
      for (let index = 0; index < messageIds.length; index += 100) {
        total += await countRows(() =>
          supabase.from('study_room_message_reactions')
            .select('message_id', { count: 'exact', head: true })
            .in('message_id', messageIds.slice(index, index + 100)))
      }
      return total
    }, 0),
    safe('reactions given in 2026', partialSources, async () => {
      const reactedMessageIds = [...new Set(reactionsGivenRows.map((row) => row.message_id).filter(Boolean))]
      if (!reactedMessageIds.length) return 0
      const reactedMessages: Row[] = []
      for (let index = 0; index < reactedMessageIds.length; index += 100) {
        reactedMessages.push(...await fetchAll(() => in2026(
          supabase.from('study_room_messages')
            .select('id')
            .in('id', reactedMessageIds.slice(index, index + 100)),
          'created_at',
        )))
      }
      const inYear = new Set(reactedMessages.map((row) => row.id))
      return reactionsGivenRows.filter((row) => inYear.has(row.message_id)).length
    }, 0),
    safe('published summaries', partialSources, async () => {
      const contributorId = contributorRows[0]?.id
      if (!contributorId) return [] as Row[]
      return fetchAll(() => in2026(
        supabase.from('summaries')
          .select('id, votes, earned_coins, status, created_at')
          .eq('contributor_id', contributorId)
          .eq('status', 'published'),
        'created_at',
      ))
    }, [] as Row[]),
  ])

  const canonicalSubject = new Map<string, string>()
  Object.entries(SHARED_QUIZ_CLUSTERS).forEach(([canonical, aliases]) => {
    canonicalSubject.set(canonical, canonical)
    aliases.forEach((alias) => canonicalSubject.set(alias, canonical))
  })
  const subjectByQuizCode = Object.fromEntries(
    quizCatalog
      .filter((row) => row.code && row.subject_id)
      .map((row) => [row.code, canonicalSubject.get(String(row.subject_id)) || row.subject_id]),
  )
  const quiz = summarizeQuizAttempts(quizAttempts as RecapQuizAttempt[], subjectByQuizCode)

  const activityTimestamps = [
    ...quizAttempts.map((row) => row.solved_at),
    ...messages.map((row) => row.created_at),
    ...joinedIn2026.map((row) => row.joined_at),
    ...createdSpaces.map((row) => row.created_at),
    ...challengesStartedRows.map((row) => row.created_at),
    ...resourcesRows.map((row) => row.created_at),
    ...pollsRows.map((row) => row.created_at),
    ...pollVotesRows.map((row) => row.created_at),
    ...ideFiles.map((row) => row.updated_at),
    ...summaries.map((row) => row.created_at),
  ].filter(Boolean)
  const rhythm = summarizeActivity(activityTimestamps)

  const ideLanguages = [...new Set(ideFiles.map((file) => {
    const extension = String(file.name || '').split('.').pop()?.toLowerCase() || ''
    return languageByExtension[extension]
  }).filter(Boolean))] as string[]

  const community: RecapData['community'] = {
    spacesJoined: joinedIn2026.length,
    spacesCreated: createdSpaces.length,
    messages: messages.length,
    questionsAsked: messages.filter((row) => row.is_question).length,
    reactionsGiven: reactionsGiven2026,
    reactionsReceived,
    challengesStarted: challengesStartedRows.length,
    dailyChallengesCompleted: ownDailyProgress.filter((row) => row.is_completed).length,
    resourcesShared: resourcesRows.length,
    pollsCreated: pollsRows.length,
    pollVotes: pollVotesRows.length,
    fellowStudents: new Set(
      fellowMembers.map((row) => row.user_id).filter((id) => id && id !== authId),
    ).size,
    notificationsReceived: notificationsCount,
  }

  const builder: RecapData['builder'] = {
    ideFiles: ideFiles.length,
    ideLines: ideFiles.reduce((sum, file) => {
      const content = typeof file.content === 'string' ? file.content : ''
      return sum + (content ? content.split('\n').length : 0)
    }, 0),
    ideLanguages,
    ideSharedFiles: ideFiles.filter((file) => file.share_enabled).length,
    summariesPublished: summaries.length,
    summaryVotes: summaries.reduce((sum, row) => sum + (Number(row.votes) || 0), 0),
    summaryCoins: summaries.reduce((sum, row) => sum + (Number(row.earned_coins) || 0), 0),
    reportsSubmitted: reportsRows.length,
    reportsResolved: reportsRows.filter((row) => row.status === 'resolved' || row.status === 'closed').length,
  }

  const globalQuizByUser = countBy(globalQuizRows, 'auth_id')
  const globalMessagesByUser = countBy(globalMessageRows, 'user_id')
  const quizPercentileRaw = percentileAmongActive([...globalQuizByUser.values()], quiz.attempts)
  const messagePercentileRaw = percentileAmongActive([...globalMessagesByUser.values()], community.messages)

  const studentById = new Map(allStudents.map((row) => [row.auth_id, row]))
  const levelValues: number[] = []
  const departmentValues: number[] = []
  for (const [userId, attempts] of globalQuizByUser.entries()) {
    const student = studentById.get(userId)
    if (!student) continue
    if (session.current_level !== null && student.current_level === session.current_level) {
      levelValues.push(attempts)
    }
    if (session.specialization && student.specialization === session.specialization) {
      departmentValues.push(attempts)
    }
  }
  const levelRankRaw = rankAmong(levelValues, quiz.attempts)
  const departmentRankRaw = rankAmong(departmentValues, quiz.attempts)
  const showLevelRank = Boolean(
    levelRankRaw && levelValues.length >= 20 && levelRankRaw <= Math.ceil(levelValues.length / 2),
  )
  const showDepartmentRank = Boolean(
    departmentRankRaw && departmentValues.length >= 20 &&
    departmentRankRaw <= Math.ceil(departmentValues.length / 2),
  )

  const joinedAt = session.created_at || null
  const daysOnChameleon = joinedAt
    ? Math.max(1, Math.floor((Date.now() - new Date(joinedAt).getTime()) / 86_400_000) + 1)
    : 0

  const data: RecapData = {
    mode: 'real',
    year: 2026,
    user: {
      name: session.username || 'Chameleon Student',
      avatarUrl: session.profile_image || null,
      joinedAt,
      daysOnChameleon,
      departmentLabel: prettifySlug(session.specialization),
      levelLabel: session.status === 'graduated' || session.current_level === null
        ? 'Graduate'
        : `Level ${session.current_level || 1}`,
      coins: session.coins || 0,
    },
    quiz,
    rhythm,
    community,
    builder,
    persona: { title: '', description: '', supportingStat: '' },
    impact: {
      totalStudents: allStudents.length,
      studentsJoined,
      totalQuizAttempts: globalQuizAttemptsTotal || globalQuizRows.length,
      totalQuestionsAttempted: globalQuizRows.reduce(
        (sum, row) => sum + Math.max(0, Number(row.total_questions) || 0), 0,
      ),
      totalMessages: globalMessagesTotal || globalMessageRows.length,
      totalSpacesCreated: spacesCreatedTotal,
      totalSummariesPublished: summariesPublishedTotal,
      quizSharePercent: (globalQuizAttemptsTotal || globalQuizRows.length) ? (quiz.attempts / (globalQuizAttemptsTotal || globalQuizRows.length)) * 100 : 0,
      messageSharePercent: (globalMessagesTotal || globalMessageRows.length) ? (community.messages / (globalMessagesTotal || globalMessageRows.length)) * 100 : 0,
      quizPercentile: quizPercentileRaw !== null && quizPercentileRaw >= 50 ? quizPercentileRaw : null,
      messagePercentile: messagePercentileRaw !== null && messagePercentileRaw >= 50 ? messagePercentileRaw : null,
      levelRank: showLevelRank ? levelRankRaw : null,
      levelGroupSize: showLevelRank ? levelValues.length : null,
      departmentRank: showDepartmentRank ? departmentRankRaw : null,
      departmentGroupSize: showDepartmentRank ? departmentValues.length : null,
    },
    partialSources: [...new Set(partialSources)],
  }
  data.persona = choosePersona(data)
  return data
}
