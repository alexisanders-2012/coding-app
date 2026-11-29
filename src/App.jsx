import { BrowserRouter, Route, Routes } from 'react-router-dom'
import LessonPage from './lesson/LessonPage.jsx'
import HomePage from './pages/HomePage.jsx'

function Placeholder({ title }) {
  return <h1>{title}</h1>
}

// All the app's pages. Kept separate from <App> so tests can render it in a MemoryRouter.
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/dashboard" element={<Placeholder title="Dashboard" />} />
      <Route path="/learn/:language/:lessonId" element={<LessonPage />} />
      <Route path="/admin" element={<Placeholder title="Admin" />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
