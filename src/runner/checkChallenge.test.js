import { checkChallenge } from './checkChallenge.js'

const runReturning = (outputs) => {
  let i = 0
  return async () => outputs[i++]
}

test('passes when every test output matches', async () => {
  const run = runReturning([{ stdout: 'Hello, World!\n', error: null, timedOut: false }])
  const result = await checkChallenge('python', 'code', [{ expectedOutput: 'Hello, World!\n' }], run)
  expect(result.passed).toBe(true)
  expect(result.results[0]).toMatchObject({ passed: true, expected: 'Hello, World!\n', actual: 'Hello, World!\n' })
})

test('fails when one of the tests does not match', async () => {
  const run = runReturning([
    { stdout: '4\n', error: null, timedOut: false },
    { stdout: '5\n', error: null, timedOut: false },
  ])
  const tests = [{ input: '2\n', expectedOutput: '4\n' }, { input: '3\n', expectedOutput: '6\n' }]
  const result = await checkChallenge('python', 'code', tests, run)
  expect(result.passed).toBe(false)
  expect(result.results.map((r) => r.passed)).toEqual([true, false])
})

test('trailing spaces at the end of lines and extra blank lines at the end are ignored', async () => {
  const run = runReturning([{ stdout: 'a  \nb\n\n', error: null, timedOut: false }])
  const result = await checkChallenge('javascript', 'code', [{ expectedOutput: 'a\nb\n' }], run)
  expect(result.passed).toBe(true)
})

test('a test whose run errors fails and keeps the error', async () => {
  const error = { type: 'TypeError', message: 'bad' }
  const run = runReturning([{ stdout: '', error, timedOut: false }])
  const result = await checkChallenge('python', 'code', [{ expectedOutput: 'x\n' }], run)
  expect(result.passed).toBe(false)
  expect(result.results[0].error).toEqual(error)
})

test('each test gets its own stdin', async () => {
  const seen = []
  const run = async (lang, code, opts) => {
    seen.push(opts.stdin)
    return { stdout: '', error: null, timedOut: false }
  }
  await checkChallenge('python', 'code', [{ input: '1\n', expectedOutput: '' }, { expectedOutput: '' }], run)
  expect(seen).toEqual(['1\n', ''])
})
