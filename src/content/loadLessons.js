import { parse as parseYaml } from 'yaml'

const LANGUAGES = ['python', 'javascript']

// Turns one lesson file (YAML front matter between --- lines, then Markdown) into a lesson object.
export function parseLesson(path, raw) {
  const filePath = path.replace(/^\//, '')
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) throw new Error(`Lesson file ${filePath} has no front matter`)

  const data = parseYaml(match[1]) ?? {}
  if (!data.id) throw new Error(`Lesson file ${filePath} is missing id`)

  const language = filePath.split('/')[1]
  if (!LANGUAGES.includes(language)) throw new Error(`Lesson file ${filePath} is not in a language folder`)

  return {
    id: data.id,
    language,
    title: data.title ?? data.id,
    order: data.order ?? 0,
    body: match[2].trim(),
    starterCode: data.starterCode ?? '',
    challenge: data.challenge ?? { prompt: '', tests: [] },
    quiz: data.quiz ?? [],
    solution: data.solution,
  }
}

// Vite bundles every lesson file into the site at build time.
const files = import.meta.glob('/content/**/*.md', { query: '?raw', import: 'default', eager: true })

const courses = Object.fromEntries(LANGUAGES.map((lang) => [lang, []]))
for (const [path, raw] of Object.entries(files)) {
  const lesson = parseLesson(path, raw)
  courses[lesson.language].push(lesson)
}
for (const lang of LANGUAGES) courses[lang].sort((a, b) => a.order - b.order)

export function getCourse(language) {
  return courses[language] ?? []
}

export function getLesson(language, id) {
  return getCourse(language).find((l) => l.id === id)
}
