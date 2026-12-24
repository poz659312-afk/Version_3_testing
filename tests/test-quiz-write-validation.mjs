import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const outputDir = mkdtempSync(join(tmpdir(), 'chameleon-quiz-write-'))

try {
  execFileSync(
    join(repoRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(repoRoot, 'src', 'lib', 'quiz-write-validation.ts'),
      '--outDir',
      outputDir,
      '--module',
      'commonjs',
      '--target',
      'es2022',
      '--moduleResolution',
      'node',
      '--esModuleInterop',
      '--skipLibCheck',
    ],
    { cwd: repoRoot, stdio: 'inherit' }
  )

  const require = createRequire(import.meta.url)
  const { decideQuizWrite, validateQuizQuestions } = require(
    join(outputDir, 'quiz-write-validation.js')
  )

  const submitted = {
    code: 'BDA_001',
    name: 'Lecture 1 - Foundations & 5Vs',
    departmentSlug: 'computing-data-sciences',
    levelNum: 4,
    subjectId: 'big-data-analytics',
    term: 'term1',
  }
  const existing = {
    code: 'BDA_001',
    name: 'Lecture 1 - Foundations & 5Vs',
    department_slug: 'computing-data-sciences',
    level_num: 4,
    subject_id: 'big-data-analytics',
    term: 'term1',
    questions_count: 20,
  }

  assert.deepEqual(
    decideQuizWrite({ replaceExisting: false, existing: null, submitted }),
    { action: 'create' },
    'create mode allows a new code'
  )
  assert.equal(
    decideQuizWrite({ replaceExisting: false, existing, submitted }).action,
    'reject',
    'create mode still rejects an existing code'
  )
  assert.equal(
    decideQuizWrite({ replaceExisting: true, existing, submitted }).action,
    'replace',
    'replace mode allows an exact metadata match'
  )
  assert.equal(
    decideQuizWrite({ replaceExisting: true, existing: null, submitted }).action,
    'reject',
    'replace mode cannot silently create a missing quiz'
  )

  for (const mismatch of [
    { name: 'Renamed Quiz' },
    { departmentSlug: 'business-analytics' },
    { levelNum: 3 },
    { subjectId: 'distributed-database-systems' },
    { term: 'term2' },
  ]) {
    const decision = decideQuizWrite({
      replaceExisting: true,
      existing,
      submitted: { ...submitted, ...mismatch },
    })
    assert.equal(decision.action, 'reject', `mismatch must reject: ${JSON.stringify(mismatch)}`)
    assert.match(decision.error, /Nothing was changed/)
  }

  const valid = validateQuizQuestions(
    [
      {
        question: 'For $TP=40, FP=10, FN=60$, recall is?',
        options: ['0.40', '0.50', '0.67', '0.80'],
        answer: '0.40',
        correct: 0,
      },
      {
        question: 'Which action reduces skew?',
        options: ['Salting keys', 'Dropping keys', 'Sorting keys', 'Caching keys'],
        answer: 'Salting keys',
      },
    ],
    2
  )
  assert.equal(valid.success, true)
  assert.equal(valid.questions[1].correct, 0, 'correct is derived from answer')
  assert.equal(valid.questions[1].answer, 'Salting keys')

  for (const [questions, count, label] of [
    [[], 0, 'empty questions'],
    [[{ question: 'Q?', options: ['A', 'B'], answer: 'A', correct: 0 }], 2, 'count mismatch'],
    [[{ question: '', options: ['A', 'B'], answer: 'A', correct: 0 }], 1, 'empty question'],
    [[{ question: 'Q?', options: ['A'], answer: 'A', correct: 0 }], 1, 'too few options'],
    [[{ question: 'Q?', options: ['A', 'A'], answer: 'A', correct: 0 }], 1, 'duplicate options'],
    [[{ question: 'Q?', options: ['A', 'B'], answer: 'B', correct: 0 }], 1, 'answer/correct mismatch'],
    [[{ question: 'Q?', options: ['A', 'B'], answer: 'A', correct: 2 }], 1, 'correct out of range'],
    [[{ question: 'Q?', options: ['A', 'B'] }], 1, 'missing answer and correct'],
  ]) {
    assert.equal(
      validateQuizQuestions(questions, count).success,
      false,
      `${label} must be rejected`
    )
  }

  console.log('Quiz write validation checks passed.')
} finally {
  rmSync(outputDir, { recursive: true, force: true })
}
