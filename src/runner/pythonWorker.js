/* global importScripts, loadPyodide */
// Runs Python with Pyodide (Python compiled to run in the browser).
const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'

let pyodideReady = null

function loadPython() {
  if (!pyodideReady) {
    importScripts(PYODIDE_URL + 'pyodide.js')
    pyodideReady = loadPyodide({ indexURL: PYODIDE_URL })
  }
  return pyodideReady
}

// Python tracebacks end with "ErrorType: message"; the student's code is called "<exec>".
function describeError(err) {
  const text = String(err.message ?? err)
  const lines = text.trim().split('\n')
  const last = lines[lines.length - 1]
  const type = err.type || last.split(':')[0] || 'Error'
  const message = last.includes(':') ? last.slice(last.indexOf(':') + 1).trim() : last
  const lineMatches = [...text.matchAll(/File "<exec>", line (\d+)/g)]
  const line = lineMatches.length ? Number(lineMatches[lineMatches.length - 1][1]) : undefined
  return { type, message, ...(line && { line }) }
}

self.onmessage = async ({ data: { id, code, stdin } }) => {
  let pyodide
  try {
    if (!pyodideReady) self.postMessage({ id, type: 'status', status: 'loading' })
    pyodide = await loadPython()
  } catch {
    pyodideReady = null
    self.postMessage({
      id,
      type: 'result',
      stdout: '',
      error: { type: 'LoadError', message: "Couldn't load Python. Check your internet connection and try again." },
    })
    return
  }

  let stdout = ''
  const inputLines = stdin ? stdin.replace(/\n$/, '').split('\n') : []
  pyodide.setStdout({ batched: (text) => (stdout += text + '\n') })
  pyodide.setStderr({ batched: (text) => (stdout += text + '\n') })
  pyodide.setStdin({ stdin: () => (inputLines.length ? inputLines.shift() : undefined) })

  self.postMessage({ id, type: 'status', status: 'running' })
  try {
    // A fresh set of variables for every run, so old runs don't leak into new ones.
    const globals = pyodide.toPy({})
    await pyodide.runPythonAsync(code, { globals, filename: '<exec>' })
    globals.destroy()
    self.postMessage({ id, type: 'result', stdout, error: null })
  } catch (err) {
    self.postMessage({ id, type: 'result', stdout, error: describeError(err) })
  }
}
