export const XP = { challengePassed: 20, quizCompleted: 10, lessonCompleted: 10 }

export const BADGES = {
  'first-lesson': 'First lesson done',
  'five-lessons': '5 lessons done',
  'python-finisher': 'Finished Python',
  'javascript-finisher': 'Finished JavaScript',
  'streak-7': '7 day streak',
}

export function newUser() {
  return { xp: 0, streak: 0, lastActiveDate: null, badges: [], completedLessons: [] }
}

// "YYYY-MM-DD" in the student's own time zone, so a streak day matches their real day.
export function localDateString(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function daysBetween(fromDay, toDay) {
  const toUtc = (day) => {
    const [y, m, d] = day.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUtc(toDay) - toUtc(fromDay)) / 86400000)
}

function nextStreak(user, today) {
  if (!user.lastActiveDate) return 1
  const gap = daysBetween(user.lastActiveDate, today)
  if (gap <= 0) return user.streak
  if (gap === 1) return user.streak + 1
  return 1
}

// event: { type: 'challengePassed' | 'quizCompleted' | 'lessonCompleted', lessonId, language, firstTime }
// courseSizes: how many lessons each course has, e.g. { python: 10, javascript: 10 }
export function applyActivity(user, event, today, courseSizes) {
  const completedLessons =
    event.type === 'lessonCompleted' && !user.completedLessons.includes(event.lessonId)
      ? [...user.completedLessons, event.lessonId]
      : user.completedLessons
  const streak = nextStreak(user, today)

  const earned = []
  if (completedLessons.length >= 1) earned.push('first-lesson')
  if (completedLessons.length >= 5) earned.push('five-lessons')
  for (const [language, size] of Object.entries(courseSizes)) {
    const done = completedLessons.filter((id) => id.startsWith(`${language}-`)).length
    if (size > 0 && done >= size) earned.push(`${language}-finisher`)
  }
  if (streak >= 7) earned.push('streak-7')

  return {
    ...user,
    xp: user.xp + (event.firstTime ? XP[event.type] : 0),
    streak,
    lastActiveDate: today,
    completedLessons,
    badges: [...user.badges, ...earned.filter((b) => !user.badges.includes(b))],
  }
}
