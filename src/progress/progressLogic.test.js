import { applyActivity, localDateString, newUser } from './progressLogic.js'

const sizes = { python: 2, javascript: 2 }
const act = (user, type, today, extra = {}) =>
  applyActivity(user, { type, lessonId: 'python-01', language: 'python', firstTime: true, ...extra }, today, sizes)

test('first ever activity starts a streak of 1', () => {
  const user = act(newUser(), 'challengePassed', '2026-11-29')
  expect(user.streak).toBe(1)
  expect(user.lastActiveDate).toBe('2026-11-29')
})

test('activity on the same day keeps the streak', () => {
  const user = act({ ...newUser(), streak: 3, lastActiveDate: '2026-11-29' }, 'quizCompleted', '2026-11-29')
  expect(user.streak).toBe(3)
})

test('activity on the next day adds one to the streak, even across months', () => {
  const user = act({ ...newUser(), streak: 3, lastActiveDate: '2026-11-30' }, 'quizCompleted', '2026-12-01')
  expect(user.streak).toBe(4)
})

test('skipping a day or more resets the streak to 1', () => {
  const user = act({ ...newUser(), streak: 9, lastActiveDate: '2026-11-26' }, 'quizCompleted', '2026-11-29')
  expect(user.streak).toBe(1)
})

test('XP: challenge +20, quiz +10, lesson +10', () => {
  let user = act(newUser(), 'challengePassed', '2026-11-29')
  expect(user.xp).toBe(20)
  user = act(user, 'quizCompleted', '2026-11-29')
  expect(user.xp).toBe(30)
  user = act(user, 'lessonCompleted', '2026-11-29')
  expect(user.xp).toBe(40)
})

test('repeating something already done gives no extra XP', () => {
  const user = act({ ...newUser(), xp: 20 }, 'challengePassed', '2026-11-29', { firstTime: false })
  expect(user.xp).toBe(20)
})

test('completing a lesson records it once', () => {
  let user = act(newUser(), 'lessonCompleted', '2026-11-29')
  user = act(user, 'lessonCompleted', '2026-11-29', { firstTime: false })
  expect(user.completedLessons).toEqual(['python-01'])
})

test('first-lesson badge is awarded once, never twice', () => {
  let user = act(newUser(), 'lessonCompleted', '2026-11-29')
  expect(user.badges).toEqual(['first-lesson'])
  user = act(user, 'lessonCompleted', '2026-11-29', { lessonId: 'javascript-01', language: 'javascript' })
  expect(user.badges.filter((b) => b === 'first-lesson')).toHaveLength(1)
})

test('five-lessons badge after 5 completed lessons', () => {
  const user = act({ ...newUser(), completedLessons: ['a', 'b', 'c', 'd'] }, 'lessonCompleted', '2026-11-29', { lessonId: 'e' })
  expect(user.badges).toContain('five-lessons')
})

test('finishing every lesson in a course gives that course badge', () => {
  let user = act(newUser(), 'lessonCompleted', '2026-11-29', { lessonId: 'python-01' })
  expect(user.badges).not.toContain('python-finisher')
  user = act(user, 'lessonCompleted', '2026-11-29', { lessonId: 'python-02' })
  expect(user.badges).toContain('python-finisher')
  expect(user.badges).not.toContain('javascript-finisher')
})

test('streak-7 badge at a 7 day streak', () => {
  const user = act({ ...newUser(), streak: 6, lastActiveDate: '2026-11-28' }, 'quizCompleted', '2026-11-29')
  expect(user.badges).toContain('streak-7')
})

test('applyActivity does not change the user object it was given', () => {
  const before = newUser()
  act(before, 'challengePassed', '2026-11-29')
  expect(before).toEqual(newUser())
})

test('localDateString uses the local date, not UTC', () => {
  expect(localDateString(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
})
