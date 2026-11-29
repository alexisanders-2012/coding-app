import { useState } from 'react'
import Markdown from 'react-markdown'
import { Link, useParams } from 'react-router-dom'
import { getCourse, getLesson } from '../content/loadLessons.js'
import { checkChallenge } from '../runner/checkChallenge.js'
import { runCode } from '../runner/runCode.js'
import Challenge from './Challenge.jsx'
import CodeEditor from './CodeEditor.jsx'
import OutputBox from './OutputBox.jsx'
import Quiz from './Quiz.jsx'

export default function LessonPage({ onProgress = () => {}, renderErrorHelp = () => null }) {
  const { language, lessonId } = useParams()
  const lesson = getLesson(language, lessonId)
  if (!lesson) {
    return (
      <main className="page">
        <p>Lesson not found.</p>
      </main>
    )
  }
  // `key` resets all the page's state when moving to another lesson.
  return <Lesson key={lesson.id} lesson={lesson} onProgress={onProgress} renderErrorHelp={renderErrorHelp} />
}

function Lesson({ lesson, onProgress, renderErrorHelp }) {
  const [code, setCode] = useState(lesson.starterCode)
  const [status, setStatus] = useState('idle')
  const [result, setResult] = useState(null)
  const [checking, setChecking] = useState(false)
  const [outcome, setOutcome] = useState(null)
  // What the error helper should explain: the last error, or a wrong challenge answer.
  const [problem, setProblem] = useState(null)

  const course = getCourse(lesson.language)
  const next = course[course.findIndex((l) => l.id === lesson.id) + 1]

  const run = async () => {
    setStatus('running')
    setOutcome(null)
    const res = await runCode(lesson.language, code, { onStatus: setStatus })
    setResult(res)
    setStatus('done')
    setProblem(res.error ? { error: res.error, challengeFailedWithoutError: false } : null)
  }

  const check = async () => {
    setChecking(true)
    const res = await checkChallenge(lesson.language, code, lesson.challenge.tests)
    setChecking(false)
    setOutcome(res)
    if (res.passed) {
      setProblem(null)
      onProgress({ lessonId: lesson.id, challengePassed: true })
      return
    }
    const fail = res.results.find((r) => !r.passed)
    setProblem(
      fail.error
        ? { error: fail.error, challengeFailedWithoutError: false }
        : {
            error: {
              type: 'WrongAnswer',
              message: `Expected output:\n${fail.expected}\nActual output:\n${fail.actual}`,
            },
            challengeFailedWithoutError: true,
          },
    )
  }

  return (
    <main className="page lesson">
      <div className="lesson-text">
        <h1>{lesson.title}</h1>
        <Markdown>{lesson.body}</Markdown>
      </div>
      <div className="lesson-code">
        <CodeEditor language={lesson.language} value={code} onChange={setCode} />
        <button type="button" onClick={run} disabled={status === 'running' || status === 'loading'}>
          Run
        </button>
        <OutputBox status={status} result={result} />
        {problem &&
          renderErrorHelp({
            code,
            error: problem.error,
            language: lesson.language,
            lessonId: lesson.id,
            challengeFailedWithoutError: problem.challengeFailedWithoutError,
          })}
      </div>
      <div className="lesson-practice">
        <Challenge prompt={lesson.challenge.prompt} checking={checking} outcome={outcome} onCheck={check} />
        <Quiz
          questions={lesson.quiz}
          onSubmit={(score) => onProgress({ lessonId: lesson.id, quizScore: score, completed: true })}
        />
        {next ? (
          <Link to={`/learn/${lesson.language}/${next.id}`}>Next lesson →</Link>
        ) : (
          <Link to="/dashboard">Back to dashboard</Link>
        )}
      </div>
    </main>
  )
}
