import assert from 'node:assert'
import { describeAnnouncementTarget, validateAnnouncementInput } from '../announcement-targeting'

const base = {
  title: 'Exam schedule updated',
  message: 'Please check the new schedule.',
  type: 'info' as const,
  clientRequestId: 'test-request-1',
}

export function runAnnouncementTargetingTests() {
  const segment = validateAnnouncementInput({
    ...base,
    target: { mode: 'segment', levels: [4, 4, 0], specializations: ['Data Science'], audience: 'students' },
  })
  assert.deepStrictEqual(segment.target.levels, [4, 0])
  assert.strictEqual(describeAnnouncementTarget(segment.target), 'Level 4, Graduated · Data Science · Students')

  assert.throws(
    () => validateAnnouncementInput({ ...base, target: { mode: 'segment', levels: [], specializations: [], audience: 'all' } }),
    /at least one/
  )
  assert.throws(
    () => validateAnnouncementInput({ ...base, link: 'http://example.com', target: { mode: 'all' } }),
    /https/
  )
  assert.throws(
    () => validateAnnouncementInput({ ...base, target: { mode: 'user', userAuthId: 'not-a-uuid' } }),
    /valid user/
  )
  assert.throws(
    () => validateAnnouncementInput({ ...base, target: { mode: 'segment', specializations: ['Unknown'] } }),
    /department/
  )
}
