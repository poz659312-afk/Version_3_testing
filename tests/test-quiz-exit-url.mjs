import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const outputDir = mkdtempSync(join(tmpdir(), 'chameleon-quiz-exit-url-'))

try {
  execFileSync(
    join(repoRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(repoRoot, 'src', 'lib', 'quiz-exit-url.ts'),
      join(repoRoot, 'src', 'lib', 'quiz-subject-options.ts'),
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
  const { buildQuizExitUrl, canonicalizeQuizSubjectId } = require(
    join(outputDir, 'quiz-exit-url.js')
  )
  const { resolveQuizSubject } = require(
    join(outputDir, 'quiz-subject-options.js')
  )

  // Core subject keeps its numeric level segment.
  assert.equal(
    buildQuizExitUrl({
      departmentSlug: 'computing-data-sciences',
      subjectId: 'big-data-analytics',
      levelNum: 4,
      source: 'core',
    }),
    '/specialization/computing-data-sciences/4/big-data-analytics?tab=quizzes'
  )

  // Program elective filed at Level 4 exits to program-electives.
  const distributed = resolveQuizSubject(
    'computing-data-sciences',
    4,
    'distributed-database-systems'
  )
  assert.equal(distributed?.source, 'program-elective')
  assert.equal(
    buildQuizExitUrl({
      departmentSlug: 'computing-data-sciences',
      subjectId: 'distributed-database-systems',
      levelNum: 4,
      source: distributed?.source,
    }),
    '/specialization/computing-data-sciences/program-electives/distributed-database-systems?tab=quizzes'
  )

  // Suffixed slug is canonicalized and still routes as a program elective,
  // even without a resolved source.
  assert.equal(
    canonicalizeQuizSubjectId('distributed-database-systems-program-elective'),
    'distributed-database-systems'
  )
  assert.equal(
    buildQuizExitUrl({
      departmentSlug: 'computing-data-sciences',
      subjectId: 'distributed-database-systems-program-elective',
      levelNum: 4,
    }),
    '/specialization/computing-data-sciences/program-electives/distributed-database-systems?tab=quizzes'
  )

  // Faculty elective exits to faculty-electives.
  assert.equal(
    buildQuizExitUrl({
      departmentSlug: 'computing-data-sciences',
      subjectId: 'software-engineering',
      levelNum: 3,
      source: 'faculty-elective',
    }),
    '/specialization/computing-data-sciences/faculty-electives/software-engineering?tab=quizzes'
  )
  assert.equal(
    buildQuizExitUrl({
      departmentSlug: 'computing-data-sciences',
      subjectId: 'software-engineering-faculty-elective',
      levelNum: 3,
    }),
    '/specialization/computing-data-sciences/faculty-electives/software-engineering?tab=quizzes'
  )

  console.log('quiz exit url tests passed')
} finally {
  rmSync(outputDir, { recursive: true, force: true })
}
