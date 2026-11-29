import { createRunner } from './runCode.js'

// A pretend Web Worker. `reply` decides what it sends back for each message.
function fakeWorkerFactory(reply) {
  const made = []
  const factory = (language) => {
    const worker = {
      language,
      terminated: false,
      onmessage: null,
      postMessage(msg) {
        reply(msg, (data) => worker.onmessage?.({ data: { id: msg.id, ...data } }))
      },
      terminate() {
        worker.terminated = true
      },
    }
    made.push(worker)
    return worker
  }
  return { factory, made }
}

test('a normal run returns stdout and no error', async () => {
  const { factory } = fakeWorkerFactory((msg, send) => send({ type: 'result', stdout: '2\n', error: null }))
  const { runCode } = createRunner({ createWorker: factory })
  const result = await runCode('python', 'print(1+1)')
  expect(result).toEqual({ stdout: '2\n', error: null, timedOut: false })
})

test('an error comes back with its type', async () => {
  const error = { type: 'NameError', message: "name 'x' is not defined", line: 1 }
  const { factory } = fakeWorkerFactory((msg, send) => send({ type: 'result', stdout: '', error }))
  const { runCode } = createRunner({ createWorker: factory })
  const result = await runCode('python', 'print(x)')
  expect(result.error.type).toBe('NameError')
})

test('stdin is passed to the worker', async () => {
  let seen
  const { factory } = fakeWorkerFactory((msg, send) => {
    seen = msg.stdin
    send({ type: 'result', stdout: '', error: null })
  })
  const { runCode } = createRunner({ createWorker: factory })
  await runCode('javascript', 'x', { stdin: '5\n' })
  expect(seen).toBe('5\n')
})

test('a worker that never answers times out, is terminated, and the next run gets a new worker', async () => {
  vi.useFakeTimers()
  let calls = 0
  const { factory, made } = fakeWorkerFactory((msg, send) => {
    calls++
    if (calls > 1) send({ type: 'result', stdout: 'ok\n', error: null })
  })
  const { runCode } = createRunner({ createWorker: factory })

  const pending = runCode('python', 'while True: pass', { timeoutMs: 5000 })
  await vi.advanceTimersByTimeAsync(5000)
  const result = await pending
  expect(result.timedOut).toBe(true)
  expect(made[0].terminated).toBe(true)

  const next = await runCode('python', 'print("ok")')
  expect(made.length).toBe(2)
  expect(next.stdout).toBe('ok\n')
  vi.useRealTimers()
})

test('the worker is reused between runs of the same language', async () => {
  const { factory, made } = fakeWorkerFactory((msg, send) => send({ type: 'result', stdout: '', error: null }))
  const { runCode } = createRunner({ createWorker: factory })
  await runCode('python', 'a')
  await runCode('python', 'b')
  expect(made.length).toBe(1)
})

test('status messages (loading, running) reach onStatus', async () => {
  const { factory } = fakeWorkerFactory((msg, send) => {
    send({ type: 'status', status: 'loading' })
    send({ type: 'status', status: 'running' })
    send({ type: 'result', stdout: '', error: null })
  })
  const { runCode } = createRunner({ createWorker: factory })
  const statuses = []
  await runCode('python', 'x', { onStatus: (s) => statuses.push(s) })
  expect(statuses).toEqual(['loading', 'running'])
})

test('the loading timer does not count: timeout starts when the code starts running', async () => {
  vi.useFakeTimers()
  const { factory } = fakeWorkerFactory((msg, send) => {
    send({ type: 'status', status: 'loading' })
    setTimeout(() => send({ type: 'status', status: 'running' }), 8000)
    setTimeout(() => send({ type: 'result', stdout: 'done\n', error: null }), 9000)
  })
  const { runCode } = createRunner({ createWorker: factory })
  const pending = runCode('python', 'x', { timeoutMs: 5000 })
  await vi.advanceTimersByTimeAsync(9000)
  const result = await pending
  expect(result).toEqual({ stdout: 'done\n', error: null, timedOut: false })
  vi.useRealTimers()
})

test('if Python never finishes loading, the run ends with a LoadError', async () => {
  vi.useFakeTimers()
  const { factory, made } = fakeWorkerFactory((msg, send) => send({ type: 'status', status: 'loading' }))
  const { runCode } = createRunner({ createWorker: factory, loadTimeoutMs: 60000 })
  const pending = runCode('python', 'x')
  await vi.advanceTimersByTimeAsync(60000)
  const result = await pending
  expect(result.error.type).toBe('LoadError')
  expect(made[0].terminated).toBe(true)
  vi.useRealTimers()
})
