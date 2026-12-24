import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const outputDir = mkdtempSync(join(tmpdir(), 'chameleon-recap-'))

try {
  execFileSync(
    join(repoRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(repoRoot, 'src', 'lib', 'recap-2026.ts'),
      '--outDir', outputDir,
      '--module', 'commonjs',
      '--target', 'es2022',
      '--moduleResolution', 'node',
      '--esModuleInterop',
      '--skipLibCheck',
    ],
    { cwd: repoRoot, stdio: 'inherit' },
  )

  const require = createRequire(import.meta.url)
  const {
    buildDemoRecap,
    cairoDateKey,
    cairoHour,
    choosePersona,
    percentileAmongActive,
    rankAmong,
    summarizeActivity,
    summarizeQuizAttempts,
  } = require(join(outputDir, 'recap-2026.js'))

  assert.equal(cairoDateKey('2025-12-31T22:30:00.000Z'), '2026-01-01', 'Cairo year boundary')
  assert.equal(cairoHour('2026-06-01T21:30:00.000Z'), 0, 'Cairo summer midnight')

  const attempts = Array.from({ length: 12 }, (_, index) => ({
    quiz_id: index < 6 ? 'BDA_001' : 'DDS_001',
    score: index < 5 ? 60 : index < 7 ? 80 : 95,
    total_questions: 20,
    solved_at: `2026-0${Math.min(9, index + 1)}-10T20:00:00.000Z`,
  }))
  const quiz = summarizeQuizAttempts(attempts, {
    BDA_001: 'big-data-analytics',
    DDS_001: 'distributed-database-systems',
  })
  assert.equal(quiz.attempts, 12)
  assert.equal(quiz.questionsAttempted, 240)
  assert.equal(quiz.estimatedCorrect, 187)
  assert.equal(quiz.masteryAttempts, 5)
  assert.equal(quiz.uniqueSubjects, 2)
  assert.equal(quiz.strongestSubject.label, 'Distributed Database Systems')
  assert.equal(quiz.firstAverage, 60)
  assert.equal(quiz.recentAverage, 95)
  assert.equal(quiz.growthPoints, 35)

  const rhythm = summarizeActivity([
    '2026-01-01T20:00:00.000Z',
    '2026-01-02T20:00:00.000Z',
    '2026-01-03T20:00:00.000Z',
    '2026-01-03T21:00:00.000Z',
    '2026-12-31T21:30:00.000Z',
    '2025-12-31T21:30:00.000Z',
  ])
  assert.equal(rhythm.activeDays, 4)
  assert.equal(rhythm.longestStreak, 3)
  assert.equal(rhythm.heatmap.length, 365)
  assert.equal(rhythm.monthlyActivity[0], 4)
  assert.equal(rhythm.monthlyActivity[11], 1)
  assert.equal(rhythm.rhythmTitle, 'Night Owl')

  assert.equal(percentileAmongActive([0, 1, 2, 3, 100], 3), 75)
  assert.equal(percentileAmongActive([0, 0], 1), null)
  assert.equal(rankAmong([10, 30, 30, 5], 30), 1)
  assert.equal(rankAmong([10, 30], 0), null)

  const rich = buildDemoRecap('demo')
  const low = buildDemoRecap('low')
  assert.equal(rich.mode, 'demo')
  assert.equal(rich.rhythm.heatmap.length, 365)
  assert.ok(rich.quiz.attempts > low.quiz.attempts)
  assert.equal(low.persona.title, 'First-Step Explorer')
  assert.equal(choosePersona(low).title, 'First-Step Explorer')
  assert.ok(rich.persona.title.length > 0)
  assert.ok(rich.impact.quizPercentile >= 50)
  assert.equal(low.impact.quizPercentile, null, 'low activity never shows a percentile')

  console.log('recap-2026 tests passed')
} finally {
  rmSync(outputDir, { recursive: true, force: true })
}
