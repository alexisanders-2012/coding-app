import { useState } from 'react'

export default function Quiz({ questions, onSubmit }) {
  const [answers, setAnswers] = useState({})
  const [score, setScore] = useState(null)

  if (!questions.length) return null

  const submit = (e) => {
    e.preventDefault()
    const correct = questions.filter((q, i) => answers[i] === q.answer).length
    setScore(correct)
    onSubmit(correct)
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Quiz</h2>
      {questions.map((q, i) => (
        <fieldset key={i}>
          <legend>{q.question}</legend>
          {q.choices.map((choice, c) => (
            <label key={c} className={score !== null && c === q.answer ? 'right-answer' : undefined}>
              <input
                type="radio"
                name={`q${i}`}
                checked={answers[i] === c}
                onChange={() => setAnswers({ ...answers, [i]: c })}
              />
              {choice}
            </label>
          ))}
        </fieldset>
      ))}
      <button type="submit" disabled={Object.keys(answers).length < questions.length}>
        Submit quiz
      </button>
      {score !== null && (
        <p>
          {score} / {questions.length} correct
        </p>
      )}
    </form>
  )
}
