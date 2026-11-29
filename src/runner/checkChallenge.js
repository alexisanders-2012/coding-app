import { runCode } from './runCode.js'

// Spaces at the ends of lines and blank lines at the very end don't count as wrong.
function normalize(text) {
  const lines = text.split('\n').map((line) => line.trimEnd())
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines.join('\n')
}

export async function checkChallenge(language, code, tests, run = runCode) {
  const results = []
  for (const test of tests) {
    const { stdout, error, timedOut } = await run(language, code, { stdin: test.input ?? '' })
    const passed = !error && !timedOut && normalize(stdout) === normalize(test.expectedOutput)
    results.push({ passed, expected: test.expectedOutput, actual: stdout, ...(error && { error }), ...(timedOut && { timedOut }) })
  }
  return { passed: results.every((r) => r.passed), results }
}
