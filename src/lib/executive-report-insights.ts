export type ExecutiveInsightInput = {
  totalUsers: number
  activeSolvers: number
  totalAttempts: number
  totalQuizzes: number
  totalQuestions: number
  topTenAttempts: number
  goodOrMasteryAttempts: number
  completionRate: number
  dailyAttempts: number[]
  durationDays: number
  quizzesByLevel: { level: string; count: number }[]
  topSpecialization: { name: string; count: number; percentage: number } | null
  studyRooms: number
  studyMembers: number
  averageCoinsPerUser: number
  upperCoinTierUsers: number
  notifications: number
  activeAiUsers: number
  totalAiTokens: number
  totalReports: number
}

const round1 = (value: number) => Math.round(value * 10) / 10
const ratio = (numerator: number, denominator: number) =>
  denominator > 0 ? round1(numerator / denominator) : 0
const percent = (numerator: number, denominator: number) =>
  denominator > 0 ? round1((numerator / denominator) * 100) : 0

export function growthRateOrNull(current: number, prior: number): number | null {
  if (prior <= 0) return null
  return round1(((current - prior) / prior) * 100)
}

export function computeExecutiveInsights(input: ExecutiveInsightInput) {
  const peakDailyAttempts = input.dailyAttempts.length
    ? Math.max(...input.dailyAttempts)
    : 0
  const averageDailyAttempts = ratio(input.totalAttempts, Math.max(1, input.durationDays))
  const sortedLevels = [...input.quizzesByLevel].sort((a, b) => b.count - a.count)
  const topTwoLevels = sortedLevels.slice(0, 2)
  const levelFour = input.quizzesByLevel.find((entry) => entry.level === 'Level 4')

  return {
    attemptsPerActiveSolver: ratio(input.totalAttempts, input.activeSolvers),
    attemptsPerRegisteredStudent: ratio(input.totalAttempts, input.totalUsers),
    solverAdoptionRate: percent(input.activeSolvers, input.totalUsers),
    attemptsPerQuiz: ratio(input.totalAttempts, input.totalQuizzes),
    questionsPerQuiz: ratio(input.totalQuestions, input.totalQuizzes),
    topTenAttemptShare: percent(input.topTenAttempts, input.totalAttempts),
    goodOrMasteryShare: percent(input.goodOrMasteryAttempts, input.totalAttempts),
    completionRate: input.completionRate,
    peakDailyAttempts,
    averageDailyAttempts,
    peakToAverageRatio:
      averageDailyAttempts > 0 ? round1(peakDailyAttempts / averageDailyAttempts) : 0,
    topTwoLevelNames: topTwoLevels.map((entry) => entry.level),
    topTwoLevelQuizShare: percent(
      topTwoLevels.reduce((sum, entry) => sum + entry.count, 0),
      input.totalQuizzes
    ),
    levelFourQuizCount: levelFour?.count ?? 0,
    levelFourQuizShare: percent(levelFour?.count ?? 0, input.totalQuizzes),
    topSpecializationName: input.topSpecialization?.name ?? 'Unassigned',
    topSpecializationShare: input.topSpecialization?.percentage ?? 0,
    studyMembersPerSpace: ratio(input.studyMembers, input.studyRooms),
    studyAdoptionRate: percent(input.studyMembers, input.totalUsers),
    averageCoinsPerUser: input.averageCoinsPerUser,
    upperCoinTierShare: percent(input.upperCoinTierUsers, input.totalUsers),
    notificationsPerStudent: ratio(input.notifications, input.totalUsers),
    aiAdoptionRate: percent(input.activeAiUsers, input.totalUsers),
    tokensPerAiLearner:
      input.activeAiUsers > 0
        ? Math.round(input.totalAiTokens / input.activeAiUsers)
        : 0,
    ticketsPerThousandStudents:
      input.totalUsers > 0
        ? Math.round((input.totalReports / input.totalUsers) * 1000 * 100) / 100
        : 0,
  }
}

export type ExecutiveInsights = ReturnType<typeof computeExecutiveInsights>
