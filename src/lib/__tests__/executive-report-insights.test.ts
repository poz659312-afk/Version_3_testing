import assert from 'node:assert'
import {
  computeExecutiveInsights,
  growthRateOrNull,
} from '../executive-report-insights'

export function runExecutiveReportInsightsTests() {
  assert.strictEqual(growthRateOrNull(100, 0), null)
  assert.strictEqual(growthRateOrNull(150, 100), 50)
  assert.strictEqual(growthRateOrNull(80, 100), -20)

  const insights = computeExecutiveInsights({
    totalUsers: 5338,
    activeSolvers: 1943,
    totalAttempts: 21332,
    totalQuizzes: 211,
    totalQuestions: 6001,
    topTenAttempts: 6058,
    goodOrMasteryAttempts: 6249 + 10370,
    completionRate: 93.8,
    dailyAttempts: [25, 1450, 300],
    durationDays: 858,
    quizzesByLevel: [
      { level: 'Level 1', count: 71 },
      { level: 'Level 2', count: 52 },
      { level: 'Level 3', count: 82 },
      { level: 'Level 4', count: 6 },
    ],
    topSpecialization: { name: 'Data Science', count: 3291, percentage: 61.7 },
    studyRooms: 3,
    studyMembers: 220,
    averageCoinsPerUser: 5585,
    upperCoinTierUsers: 658 + 507,
    notifications: 37615,
    activeAiUsers: 288,
    totalAiTokens: 6424607,
    totalReports: 1,
  })

  assert.strictEqual(insights.attemptsPerActiveSolver, 11)
  assert.strictEqual(insights.attemptsPerRegisteredStudent, 4)
  assert.strictEqual(insights.attemptsPerQuiz, 101.1)
  assert.strictEqual(insights.questionsPerQuiz, 28.4)
  assert.strictEqual(insights.topTenAttemptShare, 28.4)
  assert.strictEqual(insights.goodOrMasteryShare, 77.9)
  assert.strictEqual(insights.peakDailyAttempts, 1450)
  assert.strictEqual(insights.topTwoLevelQuizShare, 72.5)
  assert.strictEqual(insights.levelFourQuizCount, 6)
  assert.strictEqual(insights.studyMembersPerSpace, 73.3)
  assert.strictEqual(insights.studyAdoptionRate, 4.1)
  assert.strictEqual(insights.notificationsPerStudent, 7)
  assert.strictEqual(insights.aiAdoptionRate, 5.4)
  assert.strictEqual(insights.tokensPerAiLearner, 22308)
  assert.strictEqual(insights.ticketsPerThousandStudents, 0.19)

  const empty = computeExecutiveInsights({
    totalUsers: 0,
    activeSolvers: 0,
    totalAttempts: 0,
    totalQuizzes: 0,
    totalQuestions: 0,
    topTenAttempts: 0,
    goodOrMasteryAttempts: 0,
    completionRate: 0,
    dailyAttempts: [],
    durationDays: 1,
    quizzesByLevel: [],
    topSpecialization: null,
    studyRooms: 0,
    studyMembers: 0,
    averageCoinsPerUser: 0,
    upperCoinTierUsers: 0,
    notifications: 0,
    activeAiUsers: 0,
    totalAiTokens: 0,
    totalReports: 0,
  })
  assert.strictEqual(empty.attemptsPerActiveSolver, 0)
  assert.strictEqual(empty.peakToAverageRatio, 0)
  assert.strictEqual(empty.ticketsPerThousandStudents, 0)
}
