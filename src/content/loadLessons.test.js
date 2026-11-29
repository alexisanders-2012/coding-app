import { getCourse, getLesson, parseLesson } from './loadLessons.js'

test('getCourse returns python lessons sorted by order', () => {
  const course = getCourse('python')
  expect(course.length).toBeGreaterThan(0)
  expect(course.every((l) => l.language === 'python')).toBe(true)
  const orders = course.map((l) => l.order)
  expect(orders).toEqual([...orders].sort((a, b) => a - b))
})

test('getLesson finds a lesson by id with its challenge tests', () => {
  const lesson = getLesson('python', 'python-01')
  expect(lesson.challenge.tests[0].expectedOutput).toBe('Hello, World!\n')
  expect(lesson.quiz.length).toBeGreaterThan(0)
  expect(lesson.body).toContain('print')
})

test('getLesson returns undefined for an unknown id', () => {
  expect(getLesson('python', 'nope')).toBeUndefined()
})

test('javascript course has its first lesson', () => {
  expect(getLesson('javascript', 'javascript-01').title).toBeTruthy()
})

test('a lesson file missing id throws a helpful error', () => {
  const raw = '---\ntitle: No id\norder: 1\n---\nText'
  expect(() => parseLesson('/content/python/x.md', raw)).toThrow(
    'Lesson file content/python/x.md is missing id',
  )
})
