export const TIMEOUT_MESSAGE = 'Your code took too long (over 5 seconds) and was stopped.'
export const LOAD_ERROR_MESSAGE = "Couldn't load Python. Check your internet connection and try again."

function createBrowserWorker(language) {
  if (language === 'python') return new Worker(new URL('./pythonWorker.js', import.meta.url))
  return new Worker(new URL('./jsWorker.js', import.meta.url))
}

// Runs student code in a Web Worker so a bad loop can be stopped without freezing the page.
// Workers answer with {type:'status', status} messages and then one {type:'result', stdout, error}.
export function createRunner({ createWorker = createBrowserWorker, loadTimeoutMs = 60000 } = {}) {
  const workers = {}
  let nextId = 1

  function getWorker(language) {
    if (!workers[language]) workers[language] = createWorker(language)
    return workers[language]
  }

  function runCode(language, code, { stdin = '', timeoutMs = 5000, onStatus } = {}) {
    const worker = getWorker(language)
    const id = nextId++

    return new Promise((resolve) => {
      let timer

      const finish = (result) => {
        clearTimeout(timer)
        worker.onmessage = null
        resolve(result)
      }

      const kill = (result) => {
        worker.terminate()
        delete workers[language]
        finish(result)
      }

      // The timer measures only running time; loading Python can take a while the first time.
      const startTimer = (ms, onExpire) => {
        clearTimeout(timer)
        timer = setTimeout(onExpire, ms)
      }
      const runTimeout = () => kill({ stdout: '', error: null, timedOut: true })
      const loadTimeout = () =>
        kill({ stdout: '', error: { type: 'LoadError', message: LOAD_ERROR_MESSAGE }, timedOut: false })

      worker.onmessage = ({ data }) => {
        if (data.id !== id) return
        if (data.type === 'status') {
          onStatus?.(data.status)
          if (data.status === 'loading') startTimer(loadTimeoutMs, loadTimeout)
          if (data.status === 'running') startTimer(timeoutMs, runTimeout)
        } else if (data.type === 'result') {
          finish({ stdout: data.stdout, error: data.error, timedOut: false })
        }
      }

      startTimer(timeoutMs, runTimeout)
      worker.postMessage({ id, code, stdin })
    })
  }

  return { runCode }
}

export const { runCode } = createRunner()
