export type RecapMode = 'real' | 'demo' | 'low'

export interface RecapQuizAttempt {
  quiz_id: string
  score: number
  total_questions: number
  solved_at: string
}

export interface RecapData {
  mode: RecapMode
  year: 2026
  user: {
    name: string
    avatarUrl: string | null
    joinedAt: string | null
    daysOnChameleon: number
    departmentLabel: string
    levelLabel: string
    coins: number
  }
  quiz: {
    attempts: number
    questionsAttempted: number
    estimatedCorrect: number
    averageScore: number
    bestScore: number
    masteryAttempts: number
    uniqueQuizzes: number
    uniqueSubjects: number
    strongestSubject: { label: string; averageScore: number; attempts: number } | null
    firstAverage: number | null
    recentAverage: number | null
    growthPoints: number | null
  }
  rhythm: {
    activeDays: number
    longestStreak: number
    busiestMonth: { label: string; count: number } | null
    busiestDay: { label: string; count: number } | null
    peakHourLabel: string | null
    rhythmTitle: string
    monthlyActivity: number[]
    heatmap: Array<{ date: string; count: number }>
    totalActivityEvents: number
  }
  community: {
    spacesJoined: number
    spacesCreated: number
    messages: number
    questionsAsked: number
    reactionsGiven: number
    reactionsReceived: number
    challengesStarted: number
    dailyChallengesCompleted: number
    resourcesShared: number
    pollsCreated: number
    pollVotes: number
    fellowStudents: number
    notificationsReceived: number
  }
  builder: {
    ideFiles: number
    ideLines: number
    ideLanguages: string[]
    ideSharedFiles: number
    summariesPublished: number
    summaryVotes: number
    summaryCoins: number
    reportsSubmitted: number
    reportsResolved: number
  }
  persona: {
    title: string
    description: string
    supportingStat: string
  }
  impact: {
    totalStudents: number
    studentsJoined: number
    totalQuizAttempts: number
    totalQuestionsAttempted: number
    totalMessages: number
    totalSpacesCreated: number
    totalSummariesPublished: number
    quizSharePercent: number
    messageSharePercent: number
    quizPercentile: number | null
    messagePercentile: number | null
    levelRank: number | null
    levelGroupSize: number | null
    departmentRank: number | null
    departmentGroupSize: number | null
  }
  partialSources: string[]
}

export const RECAP_TIME_ZONE = 'Africa/Cairo'
export const RECAP_START_UTC = '2025-12-31T22:00:00.000Z'
export const RECAP_END_UTC = '2026-12-31T22:00:00.000Z'
export const MASTERY_THRESHOLD = 90

const monthNames = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const cairoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: RECAP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const cairoHourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: RECAP_TIME_ZONE,
  hour: '2-digit',
  hourCycle: 'h23',
})

export function cairoDateKey(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return ''
  const parts = cairoDateFormatter.formatToParts(date)
  const get = (type: string) => parts.find((part) => part.type === type)?.value || ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function cairoHour(value: string | Date): number | null {
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return null
  const hour = Number(cairoHourFormatter.format(date))
  return Number.isFinite(hour) ? hour % 24 : null
}

export function prettifySlug(value?: string | null): string {
  if (!value) return 'Chameleon Student'
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bAi\b/g, 'AI')
    .replace(/\bDb\b/g, 'DB')
    .trim()
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function summarizeQuizAttempts(
  attemptsInput: RecapQuizAttempt[],
  subjectByQuizCode: Record<string, string> = {},
): RecapData['quiz'] {
  const attempts = [...attemptsInput]
    .filter((attempt) => attempt?.solved_at && Number.isFinite(Number(attempt.score)))
    .sort((a, b) => new Date(a.solved_at).getTime() - new Date(b.solved_at).getTime())

  if (!attempts.length) {
    return {
      attempts: 0,
      questionsAttempted: 0,
      estimatedCorrect: 0,
      averageScore: 0,
      bestScore: 0,
      masteryAttempts: 0,
      uniqueQuizzes: 0,
      uniqueSubjects: 0,
      strongestSubject: null,
      firstAverage: null,
      recentAverage: null,
      growthPoints: null,
    }
  }

  const questionsAttempted = attempts.reduce(
    (sum, attempt) => sum + Math.max(0, Number(attempt.total_questions) || 0),
    0,
  )
  const estimatedCorrect = attempts.reduce((sum, attempt) => {
    const total = Math.max(0, Number(attempt.total_questions) || 0)
    const score = Math.max(0, Math.min(100, Number(attempt.score) || 0))
    return sum + Math.round((score / 100) * total)
  }, 0)
  const averageScore = attempts.reduce((sum, attempt) => sum + Number(attempt.score || 0), 0) / attempts.length

  const subjectStats = new Map<string, { score: number; attempts: number; questions: number }>()
  for (const attempt of attempts) {
    const subject = subjectByQuizCode[attempt.quiz_id]
    if (!subject) continue
    const current = subjectStats.get(subject) || { score: 0, attempts: 0, questions: 0 }
    current.score += Number(attempt.score || 0)
    current.attempts += 1
    current.questions += Math.max(0, Number(attempt.total_questions) || 0)
    subjectStats.set(subject, current)
  }

  const strongest = [...subjectStats.entries()]
    .filter(([, stats]) => stats.attempts >= 3 && stats.questions >= 30)
    .map(([label, stats]) => ({
      label: prettifySlug(label),
      averageScore: round1(stats.score / stats.attempts),
      attempts: stats.attempts,
    }))
    .sort((a, b) => b.averageScore - a.averageScore || b.attempts - a.attempts)[0] || null

  let firstAverage: number | null = null
  let recentAverage: number | null = null
  let growthPoints: number | null = null
  if (attempts.length >= 10) {
    const average = (items: RecapQuizAttempt[]) =>
      items.reduce((sum, item) => sum + Number(item.score || 0), 0) / items.length
    firstAverage = round1(average(attempts.slice(0, 5)))
    recentAverage = round1(average(attempts.slice(-5)))
    growthPoints = round1(recentAverage - firstAverage)
  }

  return {
    attempts: attempts.length,
    questionsAttempted,
    estimatedCorrect,
    averageScore: round1(averageScore),
    bestScore: Math.max(...attempts.map((attempt) => Number(attempt.score || 0))),
    masteryAttempts: attempts.filter((attempt) => Number(attempt.score) >= MASTERY_THRESHOLD).length,
    uniqueQuizzes: new Set(attempts.map((attempt) => attempt.quiz_id)).size,
    uniqueSubjects: subjectStats.size,
    strongestSubject: strongest,
    firstAverage,
    recentAverage,
    growthPoints,
  }
}

function dateKeyToUtcTime(key: string): number {
  const [year, month, day] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

export function summarizeActivity(timestamps: string[]): RecapData['rhythm'] {
  const valid = timestamps.filter((timestamp) => {
    const key = cairoDateKey(timestamp)
    return key.startsWith('2026-')
  })
  const byDay = new Map<string, number>()
  const byHour = new Array(24).fill(0)
  const monthlyActivity = new Array(12).fill(0)

  for (const timestamp of valid) {
    const key = cairoDateKey(timestamp)
    byDay.set(key, (byDay.get(key) || 0) + 1)
    monthlyActivity[Number(key.slice(5, 7)) - 1] += 1
    const hour = cairoHour(timestamp)
    if (hour !== null) byHour[hour] += 1
  }

  const sortedDays = [...byDay.keys()].sort()
  let longestStreak = 0
  let currentStreak = 0
  let previousTime: number | null = null
  for (const day of sortedDays) {
    const time = dateKeyToUtcTime(day)
    currentStreak = previousTime !== null && time - previousTime === 86_400_000
      ? currentStreak + 1
      : 1
    longestStreak = Math.max(longestStreak, currentStreak)
    previousTime = time
  }

  const busiestMonthIndex = monthlyActivity.reduce(
    (best, count, index) => (count > monthlyActivity[best] ? index : best),
    0,
  )
  const busiestDayEntry = [...byDay.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  const peakHour = byHour.reduce((best, count, hour) => (count > byHour[best] ? hour : best), 0)
  const hasActivity = valid.length > 0

  let rhythmTitle = 'A New Color'
  if (hasActivity) {
    if (peakHour >= 22 || peakHour < 4) rhythmTitle = 'Night Owl'
    else if (peakHour < 9) rhythmTitle = 'Early Bird'
    else if (peakHour < 17) rhythmTitle = 'Daylight Climber'
    else rhythmTitle = 'Golden-Hour Scholar'
  }

  const heatmap: Array<{ date: string; count: number }> = []
  for (let month = 0; month < 12; month += 1) {
    const daysInMonth = new Date(Date.UTC(2026, month + 1, 0)).getUTCDate()
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = `2026-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      heatmap.push({ date, count: byDay.get(date) || 0 })
    }
  }

  return {
    activeDays: sortedDays.length,
    longestStreak,
    busiestMonth: hasActivity
      ? { label: monthNames[busiestMonthIndex], count: monthlyActivity[busiestMonthIndex] }
      : null,
    busiestDay: busiestDayEntry
      ? {
          label: new Intl.DateTimeFormat('en-GB', {
            day: 'numeric', month: 'long', timeZone: 'UTC',
          }).format(new Date(`${busiestDayEntry[0]}T12:00:00Z`)),
          count: busiestDayEntry[1],
        }
      : null,
    peakHourLabel: hasActivity
      ? `${String(peakHour).padStart(2, '0')}:00–${String((peakHour + 1) % 24).padStart(2, '0')}:00`
      : null,
    rhythmTitle,
    monthlyActivity,
    heatmap,
    totalActivityEvents: valid.length,
  }
}

export function percentileAmongActive(values: number[], ownValue: number): number | null {
  const active = values.filter((value) => value > 0)
  if (!active.length || ownValue <= 0) return null
  const belowOrEqual = active.filter((value) => value <= ownValue).length
  return Math.round((belowOrEqual / active.length) * 100)
}

export function rankAmong(values: number[], ownValue: number): number | null {
  if (!values.length || ownValue <= 0) return null
  return values.filter((value) => value > ownValue).length + 1
}

export function choosePersona(data: Pick<RecapData, 'quiz' | 'rhythm' | 'community' | 'builder'>): RecapData['persona'] {
  const { quiz, rhythm, community, builder } = data
  const totalSignals =
    quiz.attempts + community.messages + community.spacesJoined +
    builder.ideFiles + builder.summariesPublished

  if (totalSignals <= 2) {
    return {
      title: 'First-Step Explorer',
      description: 'Every legendary Chameleon story starts with one brave first step. Yours has begun.',
      supportingStat: quiz.attempts
        ? `${quiz.attempts} quiz ${quiz.attempts === 1 ? 'attempt' : 'attempts'} in 2026`
        : 'Your Chameleon journey began in 2026',
    }
  }

  const candidates = [
    {
      title: 'Community Builder',
      score: community.messages * 1.4 + community.spacesCreated * 25 + community.resourcesShared * 12 + community.pollsCreated * 10,
      description: 'You did not just find your people. You helped create places where they could learn together.',
      supportingStat: `${community.messages.toLocaleString()} messages across ${community.spacesJoined} Study Spaces`,
    },
    {
      title: 'Code Explorer',
      score: builder.ideFiles * 18 + builder.ideLines / 40 + builder.ideSharedFiles * 15,
      description: 'Your ideas did not stay in your head. You turned them into files, experiments, and working code.',
      supportingStat: `${builder.ideFiles} IDE files · ${builder.ideLines.toLocaleString()} lines`,
    },
    {
      title: 'Comeback Champion',
      score: quiz.growthPoints !== null && quiz.growthPoints >= 8 ? 90 + quiz.growthPoints * 4 : 0,
      description: 'Your scores tell a powerful story: you kept showing up until the climb became visible.',
      supportingStat: `+${quiz.growthPoints} points from your first five to your latest five quizzes`,
    },
    {
      title: 'Consistent Climber',
      score: rhythm.activeDays * 2.2 + rhythm.longestStreak * 8,
      description: 'Progress loved your consistency. Small returns, again and again, became a year of momentum.',
      supportingStat: `${rhythm.activeDays} active days · ${rhythm.longestStreak}-day longest streak`,
    },
    {
      title: rhythm.rhythmTitle === 'Night Owl' ? 'Night Owl Scholar' : 'Quiz Sprinter',
      score: quiz.attempts * 2 + quiz.masteryAttempts * 8,
      description: rhythm.rhythmTitle === 'Night Owl'
        ? 'When the campus slept, your curiosity stayed awake and kept solving.'
        : 'You chased questions with speed, courage, and a serious appetite for mastery.',
      supportingStat: `${quiz.attempts} attempts · ${quiz.masteryAttempts} mastery scores`,
    },
    {
      title: 'Knowledge Sharer',
      score: builder.summariesPublished * 45 + builder.summaryVotes * 3,
      description: 'You turned what you learned into something other students could stand on.',
      supportingStat: `${builder.summariesPublished} published summaries · ${builder.summaryVotes} votes`,
    },
  ]

  return candidates.sort((a, b) => b.score - a.score)[0]
}

function demoHeatmap(kind: 'demo' | 'low'): Array<{ date: string; count: number }> {
  const heatmap: Array<{ date: string; count: number }> = []
  for (let month = 0; month < 12; month += 1) {
    const days = new Date(Date.UTC(2026, month + 1, 0)).getUTCDate()
    for (let day = 1; day <= days; day += 1) {
      let count = 0
      if (kind === 'demo') {
        const wave = Math.sin((month * 31 + day) / 9) + Math.cos(day / 4)
        count = wave > 1.15 ? 7 : wave > 0.45 ? 4 : wave > -0.25 ? 2 : wave > -1 ? 1 : 0
        if (month >= 10) count += day % 3 === 0 ? 5 : 2
        if (month === 5 && day > 18) count += 4
      } else if ((month === 8 && day === 14) || (month === 10 && day === 3)) {
        count = 1
      }
      heatmap.push({
        date: `2026-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        count,
      })
    }
  }
  return heatmap
}

export function buildDemoRecap(kind: 'demo' | 'low'): RecapData {
  if (kind === 'low') {
    const base: RecapData = {
      mode: 'low',
      year: 2026,
      user: {
        name: 'Demo Explorer',
        avatarUrl: null,
        joinedAt: '2026-09-14T10:00:00.000Z',
        daysOnChameleon: 102,
        departmentLabel: 'Computing and Data Sciences',
        levelLabel: 'Level 1',
        coins: 90,
      },
      quiz: {
        attempts: 1, questionsAttempted: 20, estimatedCorrect: 14, averageScore: 70,
        bestScore: 70, masteryAttempts: 0, uniqueQuizzes: 1, uniqueSubjects: 1,
        strongestSubject: null, firstAverage: null, recentAverage: null, growthPoints: null,
      },
      rhythm: {
        activeDays: 2, longestStreak: 1,
        busiestMonth: { label: 'September', count: 1 },
        busiestDay: { label: '14 September', count: 1 },
        peakHourLabel: '19:00–20:00', rhythmTitle: 'Golden-Hour Scholar',
        monthlyActivity: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
        heatmap: demoHeatmap('low'), totalActivityEvents: 2,
      },
      community: {
        spacesJoined: 1, spacesCreated: 0, messages: 0, questionsAsked: 0,
        reactionsGiven: 0, reactionsReceived: 0, challengesStarted: 0,
        dailyChallengesCompleted: 0, resourcesShared: 0, pollsCreated: 0,
        pollVotes: 0, fellowStudents: 84, notificationsReceived: 3,
      },
      builder: {
        ideFiles: 0, ideLines: 0, ideLanguages: [], ideSharedFiles: 0,
        summariesPublished: 0, summaryVotes: 0, summaryCoins: 0,
        reportsSubmitted: 0, reportsResolved: 0,
      },
      persona: { title: '', description: '', supportingStat: '' },
      impact: {
        totalStudents: 5338, studentsJoined: 4210, totalQuizAttempts: 21332,
        totalQuestionsAttempted: 426640, totalMessages: 18420, totalSpacesCreated: 96,
        totalSummariesPublished: 312, quizSharePercent: 0.005, messageSharePercent: 0,
        quizPercentile: null, messagePercentile: null, levelRank: null,
        levelGroupSize: null, departmentRank: null, departmentGroupSize: null,
      },
      partialSources: [],
    }
    base.persona = choosePersona(base)
    return base
  }

  const heatmap = demoHeatmap('demo')
  const monthlyActivity = Array.from({ length: 12 }, (_, month) =>
    heatmap.filter((day) => Number(day.date.slice(5, 7)) === month + 1)
      .reduce((sum, day) => sum + day.count, 0),
  )
  const base: RecapData = {
    mode: 'demo',
    year: 2026,
    user: {
      name: 'Demo Chameleon',
      avatarUrl: null,
      joinedAt: '2026-01-18T10:00:00.000Z',
      daysOnChameleon: 341,
      departmentLabel: 'Computing and Data Sciences',
      levelLabel: 'Level 4',
      coins: 18450,
    },
    quiz: {
      attempts: 148, questionsAttempted: 2960, estimatedCorrect: 2548,
      averageScore: 86.1, bestScore: 100, masteryAttempts: 63,
      uniqueQuizzes: 92, uniqueSubjects: 18,
      strongestSubject: { label: 'Big Data Analytics', averageScore: 94.2, attempts: 16 },
      firstAverage: 68.4, recentAverage: 91.6, growthPoints: 23.2,
    },
    rhythm: {
      activeDays: 176, longestStreak: 21,
      busiestMonth: { label: 'December', count: monthlyActivity[11] },
      busiestDay: { label: '18 December', count: 18 },
      peakHourLabel: '23:00–00:00', rhythmTitle: 'Night Owl',
      monthlyActivity, heatmap,
      totalActivityEvents: monthlyActivity.reduce((sum, count) => sum + count, 0),
    },
    community: {
      spacesJoined: 9, spacesCreated: 2, messages: 486, questionsAsked: 74,
      reactionsGiven: 231, reactionsReceived: 318, challengesStarted: 27,
      dailyChallengesCompleted: 44, resourcesShared: 18, pollsCreated: 11,
      pollVotes: 63, fellowStudents: 642, notificationsReceived: 912,
    },
    builder: {
      ideFiles: 37, ideLines: 8420, ideLanguages: ['Python', 'TypeScript', 'Java'],
      ideSharedFiles: 8, summariesPublished: 6, summaryVotes: 284,
      summaryCoins: 1420, reportsSubmitted: 3, reportsResolved: 2,
    },
    persona: { title: '', description: '', supportingStat: '' },
    impact: {
      totalStudents: 5338, studentsJoined: 4210, totalQuizAttempts: 21332,
      totalQuestionsAttempted: 426640, totalMessages: 18420, totalSpacesCreated: 96,
      totalSummariesPublished: 312, quizSharePercent: 0.69, messageSharePercent: 2.64,
      quizPercentile: 98, messagePercentile: 99, levelRank: 7,
      levelGroupSize: 842, departmentRank: 18, departmentGroupSize: 3910,
    },
    partialSources: [],
  }
  base.persona = choosePersona(base)
  return base
}
