import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import LessonPage from './LessonPage.jsx'
import { runCode } from '../runner/runCode.js'
import { checkChallenge } from '../runner/checkChallenge.js'

vi.mock('../runner/runCode.js', () => ({
  runCode: vi.fn(),
  TIMEOUT_MESSAGE: 'Your code took too long (over 5 seconds) and was stopped.',
}))
vi.mock('../runner/checkChallenge.js', () => ({ checkChallenge: vi.fn() }))
// CodeMirror needs a real browser; a textarea stands in for it here.
vi.mock('./CodeEditor.jsx', () => ({
  default: ({ value, onChange }) => (
    <textarea aria-label="Code editor" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}))
vi.mock('../content/loadLessons.js', () => {
  const lessons = [
    {
      id: 'python-01', language: 'python', title: 'Printing things', order: 1, body: 'Use **print**.',
      starterCode: 'print("hi")\n',
      challenge: { prompt: 'Print Hello', tests: [{ expectedOutput: 'Hello\n' }] },
      quiz: [
        { question: 'What does print do?', choices: ['Shows text', 'Deletes text'], answer: 0 },
        { question: 'Strings need?', choices: ['Quotes', 'Nothing'], answer: 0 },
      ],
    },
    {
      id: 'python-02', language: 'python', title: 'Variables', order: 2, body: '', starterCode: '',
      challenge: { prompt: '', tests: [] }, quiz: [],
    },
  ]
  return {
    getCourse: () => lessons,
    getLesson: (lang, id) => lessons.find((l) => l.id === id),
  }
})

function renderLesson(props = {}, path = '/learn/python/python-01') {
  const onProgress = vi.fn()
  const renderErrorHelp = vi.fn(() => <div>error help here</div>)
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/learn/:language/:lessonId"
          element={<LessonPage onProgress={onProgress} renderErrorHelp={renderErrorHelp} {...props} />}
        />
      </Routes>
    </MemoryRouter>,
  )
  return { onProgress, renderErrorHelp, user: userEvent.setup() }
}

beforeEach(() => vi.clearAllMocks())

test('shows the lesson title, text and starter code', () => {
  renderLesson()
  expect(screen.getByRole('heading', { name: 'Printing things' })).toBeInTheDocument()
  expect(screen.getByText('print')).toBeInTheDocument()
  expect(screen.getByLabelText('Code editor')).toHaveValue('print("hi")\n')
})

test('Run shows the program output', async () => {
  runCode.mockResolvedValue({ stdout: 'hi\n', error: null, timedOut: false })
  const { user, renderErrorHelp } = renderLesson()
  await user.click(screen.getByRole('button', { name: 'Run' }))
  expect(await screen.findByText('hi')).toBeInTheDocument()
  expect(runCode).toHaveBeenCalledWith('python', 'print("hi")\n', expect.any(Object))
  expect(renderErrorHelp).not.toHaveBeenCalled()
})

test('an error is shown and the error help is offered with the code and error', async () => {
  const error = { type: 'NameError', message: "name 'x' is not defined", line: 1 }
  runCode.mockResolvedValue({ stdout: '', error, timedOut: false })
  const { user, renderErrorHelp } = renderLesson()
  await user.click(screen.getByRole('button', { name: 'Run' }))
  expect(await screen.findByText(/NameError/)).toBeInTheDocument()
  expect(screen.getByText('error help here')).toBeInTheDocument()
  expect(renderErrorHelp).toHaveBeenLastCalledWith({
    code: 'print("hi")\n', error, language: 'python', lessonId: 'python-01', challengeFailedWithoutError: false,
  })
})

test('a timeout shows the too-long message', async () => {
  runCode.mockResolvedValue({ stdout: '', error: null, timedOut: true })
  const { user } = renderLesson()
  await user.click(screen.getByRole('button', { name: 'Run' }))
  expect(await screen.findByText('Your code took too long (over 5 seconds) and was stopped.')).toBeInTheDocument()
})

test('passing the challenge shows a check mark and reports progress', async () => {
  checkChallenge.mockResolvedValue({ passed: true, results: [{ passed: true, expected: 'Hello\n', actual: 'Hello\n' }] })
  const { user, onProgress } = renderLesson()
  await user.click(screen.getByRole('button', { name: 'Check my answer' }))
  expect(await screen.findByText(/✅/)).toBeInTheDocument()
  expect(onProgress).toHaveBeenCalledWith({ lessonId: 'python-01', challengePassed: true })
})

test('a wrong answer shows what was expected and offers error help', async () => {
  checkChallenge.mockResolvedValue({ passed: false, results: [{ passed: false, expected: 'Hello\n', actual: 'hi\n' }] })
  const { user, onProgress, renderErrorHelp } = renderLesson()
  await user.click(screen.getByRole('button', { name: 'Check my answer' }))
  expect(await screen.findByText(/Not quite/)).toBeInTheDocument()
  expect(onProgress).not.toHaveBeenCalled()
  expect(renderErrorHelp).toHaveBeenLastCalledWith(expect.objectContaining({ challengeFailedWithoutError: true }))
})

test('answering the quiz reports the score and marks the lesson complete', async () => {
  const { user, onProgress } = renderLesson()
  await user.click(screen.getByLabelText('Shows text'))
  await user.click(screen.getByLabelText('Nothing'))
  await user.click(screen.getByRole('button', { name: 'Submit quiz' }))
  expect(screen.getByText('1 / 2 correct')).toBeInTheDocument()
  expect(onProgress).toHaveBeenCalledWith({ lessonId: 'python-01', quizScore: 1, completed: true })
})

test('Next lesson links to the next lesson in the course', () => {
  renderLesson()
  expect(screen.getByRole('link', { name: 'Next lesson →' })).toHaveAttribute('href', '/learn/python/python-02')
})

test('the last lesson links back to the dashboard', () => {
  renderLesson({}, '/learn/python/python-02')
  expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/dashboard')
})

test('an unknown lesson says it was not found', () => {
  renderLesson({}, '/learn/python/nope')
  expect(screen.getByText('Lesson not found.')).toBeInTheDocument()
})
