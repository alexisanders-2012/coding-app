import { TIMEOUT_MESSAGE } from '../runner/runCode.js'

export function formatError(error) {
  const where = error.line ? ` (line ${error.line})` : ''
  return `${error.type}${where}: ${error.message}`
}

export default function OutputBox({ status, result }) {
  let content = <span className="muted">Press Run to see what your code prints.</span>
  if (status === 'loading') content = <span className="muted">Loading Python…</span>
  else if (status === 'running') content = <span className="muted">Running…</span>
  else if (result) {
    content = (
      <>
        {result.stdout && <pre className="stdout">{result.stdout}</pre>}
        {result.error && <pre className="error">{formatError(result.error)}</pre>}
        {result.timedOut && <p className="error">{TIMEOUT_MESSAGE}</p>}
        {!result.stdout && !result.error && !result.timedOut && <span className="muted">(no output)</span>}
      </>
    )
  }
  return (
    <section className="output" aria-label="Output">
      {content}
    </section>
  )
}
