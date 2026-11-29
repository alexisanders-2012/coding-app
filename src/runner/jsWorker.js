// Runs student JavaScript away from the page, with console.log captured.
// new Function() adds 2 header lines and we add 2 more, so error line numbers are shifted by 4.
function format(value) {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

self.onmessage = async ({ data: { id, code, stdin } }) => {
  let stdout = ''
  const inputLines = stdin ? stdin.replace(/\n$/, '').split('\n') : []
  const log = (...args) => (stdout += args.map(format).join(' ') + '\n')
  const fakeConsole = { log, info: log, warn: log, error: log }
  // prompt() reads the next line of the challenge's input, like input() in Python.
  const prompt = () => (inputLines.length ? inputLines.shift() : null)

  self.postMessage({ id, type: 'status', status: 'running' })
  try {
    const run = new Function('console', 'prompt', `"use strict";\nreturn (async () => {\n${code}\n})()`)
    await run(fakeConsole, prompt)
    self.postMessage({ id, type: 'result', stdout, error: null })
  } catch (err) {
    const lineMatch = String(err.stack ?? '').match(/<anonymous>:(\d+):\d+/)
    const line = lineMatch ? Number(lineMatch[1]) - 4 : undefined
    self.postMessage({
      id,
      type: 'result',
      stdout,
      error: { type: err.name ?? 'Error', message: err.message ?? String(err), ...(line > 0 && { line }) },
    })
  }
}
