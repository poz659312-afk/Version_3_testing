export interface QuizWriteMetadata {
  code: string
  name: string
  departmentSlug: string
  levelNum: number
  subjectId: string
  term: string
}

export interface ExistingQuizRow {
  code: string
  name: string
  department_slug: string
  level_num: number
  subject_id: string
  term: string
  questions_count?: number | null
}

export type QuizWriteDecision =
  | { action: 'create' }
  | { action: 'replace'; existing: ExistingQuizRow }
  | { action: 'reject'; error: string }

export type QuizQuestionsValidation =
  | { success: true; questions: Record<string, unknown>[] }
  | { success: false; error: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Validate and normalize quiz questions on the server. The AI verification
 * step is advisory; this is the last schema gate before either inserting a
 * new quiz or replacing an existing quiz's questions.
 */
export function validateQuizQuestions(
  questions: unknown,
  questionsCount: number
): QuizQuestionsValidation {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { success: false, error: 'Questions must be a non-empty array.' }
  }
  if (!Number.isInteger(questionsCount) || questionsCount !== questions.length) {
    return {
      success: false,
      error: 'Questions count does not match the submitted questions.',
    }
  }

  const normalized: Record<string, unknown>[] = []

  for (const [index, item] of questions.entries()) {
    const label = `Question at index ${index}`
    if (!isRecord(item)) {
      return { success: false, error: `${label} is not an object.` }
    }
    if (typeof item.question !== 'string' || !item.question.trim()) {
      return { success: false, error: `${label} is missing a valid question.` }
    }
    if (!Array.isArray(item.options) || item.options.length < 2) {
      return {
        success: false,
        error: `${label} must have at least 2 options.`,
      }
    }

    const options: string[] = []
    for (const [optionIndex, option] of item.options.entries()) {
      if (typeof option !== 'string' || !option.trim()) {
        return {
          success: false,
          error: `${label}, option at index ${optionIndex} must be a non-empty string.`,
        }
      }
      options.push(option)
    }
    if (new Set(options.map((option) => option.trim())).size !== options.length) {
      return { success: false, error: `${label} contains duplicate options.` }
    }

    let correct: number | null = null
    if (typeof item.correct === 'number' && Number.isInteger(item.correct)) {
      correct = item.correct
    } else if (
      typeof item.correct === 'string' &&
      /^-?\d+$/.test(item.correct.trim())
    ) {
      correct = Number.parseInt(item.correct, 10)
    }

    const answer = typeof item.answer === 'string' ? item.answer : null
    if (correct === null && answer !== null) {
      const answerIndex = options.findIndex(
        (option) => option.trim() === answer.trim()
      )
      if (answerIndex !== -1) correct = answerIndex
    }
    if (correct === null || correct < 0 || correct >= options.length) {
      return {
        success: false,
        error: `${label} has an invalid correct option index.`,
      }
    }
    if (answer !== null && answer.trim() !== options[correct].trim()) {
      return {
        success: false,
        error: `${label} answer does not match the correct option.`,
      }
    }

    normalized.push({
      ...item,
      question: item.question,
      options,
      answer: options[correct],
      correct,
    })
  }

  return { success: true, questions: normalized }
}

/**
 * Decide whether a quiz write may proceed. Replacement is deliberately
 * narrower than creation: the code must already exist and every identity
 * field must match, so this path can never rename or move a quiz.
 */
export function decideQuizWrite(params: {
  replaceExisting: boolean
  existing: ExistingQuizRow | null
  submitted: QuizWriteMetadata
}): QuizWriteDecision {
  const { replaceExisting, existing, submitted } = params

  if (!replaceExisting) {
    if (existing) {
      return {
        action: 'reject',
        error: `Quiz code '${submitted.code}' already exists. Enable replacement mode to replace its questions, or enter a different unique code.`,
      }
    }
    return { action: 'create' }
  }

  if (!existing) {
    return {
      action: 'reject',
      error: `Quiz code '${submitted.code}' does not exist. Replacement mode cannot create a new quiz.`,
    }
  }

  const mismatches: string[] = []
  if (existing.name.trim() !== submitted.name.trim()) mismatches.push('name')
  if (existing.department_slug !== submitted.departmentSlug) {
    mismatches.push('department')
  }
  if (existing.level_num !== submitted.levelNum) mismatches.push('level')
  if (existing.subject_id !== submitted.subjectId) mismatches.push('subject')
  if (existing.term !== submitted.term) mismatches.push('term')

  if (mismatches.length > 0) {
    return {
      action: 'reject',
      error: `Replacement rejected for quiz '${submitted.code}': ${mismatches.join(', ')} does not match the existing quiz. Nothing was changed.`,
    }
  }

  return { action: 'replace', existing }
}
