import { departmentData, type Subject } from './department-data'
import {
  getFacultyElectivesForDepartment,
  getProgramElectivesForDepartment,
  type ElectiveSubject,
} from './electives-data'

export type QuizSubjectSource = 'core' | 'program-elective' | 'faculty-elective'
export type QuizTerm = 'term1' | 'term2'

export interface QuizSubjectOption {
  subject: Subject | ElectiveSubject
  source: QuizSubjectSource
  term: QuizTerm
  displayName: string
}

/**
 * Electives are upper-level choices. Keeping them out of Levels 1 and 2
 * prevents the upload form from implying that every elective is available
 * from the first year, while still allowing a quiz to be filed for either
 * Level 3 or Level 4 students who can take the subject.
 */
export const QUIZ_ELECTIVE_LEVELS = [3, 4] as const

function electiveTerm(subject: ElectiveSubject): QuizTerm {
  return subject.termRecommended === 2 ? 'term2' : 'term1'
}

function addOption(
  options: QuizSubjectOption[],
  seenSubjectIds: Set<string>,
  option: QuizSubjectOption
) {
  if (seenSubjectIds.has(option.subject.id)) return
  seenSubjectIds.add(option.subject.id)
  options.push(option)
}

/**
 * Subjects that may receive a quiz for a department/level.
 *
 * Core subjects keep their existing term. Program and faculty electives are
 * added for Levels 3 and 4 and labelled in the admin dropdown. Elective data
 * does not currently carry a term for most subjects, so term1 is the
 * deterministic fallback unless termRecommended explicitly says term2.
 * IDs are de-duplicated with core subjects taking precedence.
 */
export function getQuizSubjectOptions(
  departmentSlug: string,
  levelNum: number
): QuizSubjectOption[] {
  const department = departmentData[departmentSlug]
  const level = department?.levels[levelNum]
  if (!department || !level) return []

  const options: QuizSubjectOption[] = []
  const seenSubjectIds = new Set<string>()

  for (const subject of level.subjects.term1) {
    addOption(options, seenSubjectIds, {
      subject,
      source: 'core',
      term: 'term1',
      displayName: subject.name,
    })
  }

  for (const subject of level.subjects.term2) {
    addOption(options, seenSubjectIds, {
      subject,
      source: 'core',
      term: 'term2',
      displayName: subject.name,
    })
  }

  if ((QUIZ_ELECTIVE_LEVELS as readonly number[]).includes(levelNum)) {
    for (const subject of getProgramElectivesForDepartment(departmentSlug)) {
      addOption(options, seenSubjectIds, {
        subject,
        source: 'program-elective',
        term: electiveTerm(subject),
        displayName: `${subject.name} (Program Elective)`,
      })
    }

    for (const subject of getFacultyElectivesForDepartment(departmentSlug)) {
      addOption(options, seenSubjectIds, {
        subject,
        source: 'faculty-elective',
        term: electiveTerm(subject),
        displayName: `${subject.name} (Faculty Elective)`,
      })
    }
  }

  return options
}

export function resolveQuizSubject(
  departmentSlug: string,
  levelNum: number,
  subjectId: string
): QuizSubjectOption | null {
  return (
    getQuizSubjectOptions(departmentSlug, levelNum).find(
      (option) => option.subject.id === subjectId
    ) ?? null
  )
}
