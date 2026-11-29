export default function Challenge({ prompt, checking, outcome, onCheck }) {
  const firstFail = outcome && !outcome.passed && outcome.results.find((r) => !r.passed)
  return (
    <section className="card">
      <h2>Challenge</h2>
      <p>{prompt}</p>
      <button type="button" onClick={onCheck} disabled={checking}>
        {checking ? 'Checking…' : 'Check my answer'}
      </button>
      {outcome?.passed && <p className="success">✅ Challenge passed! Nice work.</p>}
      {firstFail && (
        <div className="fail">
          <p>Not quite yet. Here&apos;s what we expected:</p>
          <pre>{firstFail.expected}</pre>
          <p>Your code printed:</p>
          <pre>{firstFail.timedOut ? '(it took too long)' : firstFail.actual || '(nothing)'}</pre>
        </div>
      )}
    </section>
  )
}
