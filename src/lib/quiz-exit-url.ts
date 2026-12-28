import type { QuizSubjectSource } from './quiz-subject-options'

const ELECTIVE_SUFFIXES = ['-program-elective', '-faculty-elective'] as const

/**
 * Some entry points carry the elective kind as a slug suffix
 * (e.g. "distributed-database-systems-program-elective"), while the
 * canonical subject id in department/electives data has no suffix.
 */
export function canonicalizeQuizSubjectId(subjectId: string): string {
  for (const suffix of ELECTIVE_SUFFIXES) {
    if (subjectId.endsWith(suffix)) {
      return subjectId.slice(0, -suffix.length)
    }
  }
  return subjectId
}

/** Elective kind hinted by a suffixed slug, if any. */
export function electiveSourceFromSubjectId(
  subjectId: string
): QuizSubjectSource | null {
  if (subjectId.endsWith('-program-elective')) return 'program-elective'
  if (subjectId.endsWith('-faculty-elective')) return 'faculty-elective'
  return null
}

/**
 * Route segment for a subject page: core subjects live under their numeric
 * level, electives under program-electives / faculty-electives.
 */
export function quizSubjectRouteSegment(
  source: QuizSubjectSource | null | undefined,
  levelNum: number | string
): string {
  if (source === 'program-elective') return 'program-electives'
  if (source === 'faculty-elective') return 'faculty-electives'
  return String(levelNum)
}

export function buildQuizExitUrl({
  departmentSlug,
  subjectId,
  levelNum,
  source,
}: {
  departmentSlug: string
  subjectId: string
  levelNum: number | string
  source?: QuizSubjectSource | null
}): string {
  const resolvedSource = source ?? electiveSourceFromSubjectId(subjectId)
  const segment = quizSubjectRouteSegment(resolvedSource, levelNum)
  const canonicalSubjectId = canonicalizeQuizSubjectId(subjectId)
  return `/specialization/${departmentSlug}/${segment}/${canonicalSubjectId}?tab=quizzes`
}
