import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const outputDir = mkdtempSync(join(tmpdir(), 'chameleon-quiz-subjects-'))

try {
  execFileSync(
    join(repoRoot, 'node_modules', '.bin', 'tsc'),
    [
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
  const { getQuizSubjectOptions, resolveQuizSubject } = require(
    join(outputDir, 'quiz-subject-options.js')
  )

  const bigData = resolveQuizSubject(
    'computing-data-sciences',
    4,
    'big-data-analytics'
  )
  assert.equal(bigData?.source, 'core')
  assert.equal(bigData?.term, 'term1')
  assert.equal(bigData?.displayName, 'Big Data Analytics')

  const distributedDatabase = resolveQuizSubject(
    'computing-data-sciences',
    4,
    'distributed-database-systems'
  )
  assert.equal(distributedDatabase?.source, 'program-elective')
  assert.equal(distributedDatabase?.term, 'term1')
  assert.equal(
    distributedDatabase?.displayName,
    'Distributed Database Systems (Program Elective)'
  )

  assert.equal(
    resolveQuizSubject(
      'computing-data-sciences',
      2,
      'distributed-database-systems'
    ),
    null,
    'electives must not be offered at Level 2'
  )
  assert.equal(
    resolveQuizSubject(
      'business-analytics',
      4,
      'distributed-database-systems'
    ),
    null,
    'program electives must stay scoped to their department'
  )
  assert.equal(
    resolveQuizSubject('not-a-department', 4, 'big-data-analytics'),
    null
  )

  for (const departmentSlug of [
    'computing-data-sciences',
    'business-analytics',
    'artificial-intelligence',
    'media-analytics',
    'healthcare-informatics',
    'cybersecurity',
  ]) {
    for (const levelNum of [1, 2, 3, 4]) {
      const options = getQuizSubjectOptions(departmentSlug, levelNum)
      const ids = options.map((option) => option.subject.id)
      assert.equal(
        new Set(ids).size,
        ids.length,
        `${departmentSlug} Level ${levelNum} contains duplicate subject IDs`
      )
      if (levelNum < 3) {
        assert.ok(
          options.every((option) => option.source === 'core'),
          `${departmentSlug} Level ${levelNum} must not contain electives`
        )
      }
    }
  }

  console.log('Quiz subject option checks passed.')
} finally {
  rmSync(outputDir, { recursive: true, force: true })
}
