# Coding Learning App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy a web app that teaches Python and JavaScript with lessons, challenges, quizzes, progress tracking, and an approved-users-only AI "explain my error" helper.

**Architecture:** A React + Vite static site on Firebase Hosting. Student code runs in browser Web Workers (Pyodide for Python). Progress lives in Firestore behind security rules. One Cloud Function (`explainError`) holds Vertex AI access, checks approval and the monthly cap, and calls Gemini Flash or Claude Haiku.

**Tech Stack:** Node 24, React 18, Vite, Vitest, React Router, CodeMirror 6, Pyodide 0.26.4 (CDN), Firebase JS SDK v11, Firebase Functions v2 (Node), `@google/genai` (Vertex mode), `@anthropic-ai/vertex-sdk`, `@firebase/rules-unit-testing`, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-10-31-coding-learning-app-design.md`

**Who does what:** Tasks marked **[WALKTHROUGH]** are done by the owner (a 14-year-old first-time builder), with Claude explaining every command and click. Steps marked **(parent)** need the parent or guardian. Everything else is code that Claude writes and the owner reviews.

## Global Constraints

- Only Python and JavaScript. Only Google sign-in.
- Never store students' code, normal users' emails, or AI conversations in Firestore.
- Student code times out after **5 seconds** (worker terminated).
- Simple-error rule: Python `SyntaxError`, `IndentationError`, `NameError`, `TypeError`; JS `SyntaxError`, `ReferenceError`, `TypeError`; **and** code of **30 lines or fewer** → Gemini Flash. Otherwise → Claude Haiku.
- The AI request is only sent after the user clicks **Explain** in the cost dialog. The dialog has a model dropdown with the recommended model pre-selected and labeled "(recommended)".
- `explainError`: max instances **2**, timeout **30 s**, region **us-central1**, input code capped at **200 lines**.
- Default monthly AI cap: **$5** (`config/limits.monthlyAiCapUsd`). Budget alert: **$5**.
- Exact user-facing messages:
  - "AI explanations are available to approved users."
  - "AI helper is resting until next month."
  - "The AI helper couldn't answer right now — try again in a minute."
- Emails are compared **lowercased** everywhere.
- The admin is always allowed to use the AI.
- Model IDs and prices live only in `src/ai/models.js`, and the function's copy is `functions/src/models.js`, generated from the same values.

## Review Focus

1. **Python infinite loop** (`while True: pass`): the worker is terminated after 5 s, a new Pyodide worker is created, and the next Run works. Tested in Task 3.
2. **Approved email entered with capitals** ("Sam@Gmail.com"): the user is still approved. Tested in Tasks 9 and 10.
3. **Two AI requests finishing at the same time:** `aiUsage` totals both, using a transaction. Tested in Task 10.
4. **Streak across midnight and after skipped days:** the streak goes up on the next local day, stays the same on the same day, and resets to 1 after a gap. Tested in Task 5.
5. **Pyodide still loading when the user presses Run:** the output shows "Loading Python…" and then runs, without crashing. Tested in Task 3.

---

### Task 0: [WALKTHROUGH] Git and GitHub setup

**Files:** none created by code. Commits the existing spec and plan.

- [ ] **Step 1:** Set your Git identity. Use your GitHub username and the email on your GitHub account, or GitHub's private `noreply` email (recommended for privacy):
  `git config --global user.name "<your GitHub username>"` and `git config --global user.email "<email>"`
- [ ] **Step 2:** Run `git add docs` and `git commit -m "docs: add design spec and plan"`. Expected: "2 files changed".
- [ ] **Step 3:** On github.com, create a **public** repo named `coding-app` with no README.
- [ ] **Step 4:** Run `git remote add origin https://github.com/<you>/coding-app.git` and `git push -u origin main`. Expected: the files show up on GitHub.

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `src/main.jsx`, `src/App.jsx`, `src/App.test.jsx`, `.gitignore`, `README.md`

**Interfaces:**
- Produces: `npm run dev`, `npm test` (Vitest + jsdom + Testing Library), `npm run build` → `dist/`. Routes in `App.jsx`: `/`, `/dashboard`, `/learn/:language/:lessonId`, `/admin`.

- [ ] **Step 1:** Scaffold with `npm create vite@latest . -- --template react`, then install `react-router-dom`, and add the dev dependencies `vitest jsdom @testing-library/react @testing-library/jest-dom`.
- [ ] **Step 2:** Write the test `App.test.jsx › "renders the home page at /"`, which asserts the text "Learn Python and JavaScript" is on screen.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL.
- [ ] **Step 4:** Implement `App` with a router and placeholder pages. The home page heading is "Learn Python and JavaScript".
- [ ] **Step 5:** Run `npm test`. Expected: PASS. Run `npm run build`. Expected: `dist/` is created.
- [ ] **Step 6:** Commit with "feat: scaffold React + Vite app".

### Task 2: Lesson content format and loader

**Files:**
- Create: `src/content/loadLessons.js`, `src/content/loadLessons.test.js`, `content/python/01-print.md`, `content/javascript/01-console-log.md`

**Lesson file format** (Markdown with YAML front matter, parsed with `gray-matter` at build time through `import.meta.glob('/content/**/*.md', { query: '?raw', import: 'default', eager: true })`):
```yaml
---
id: python-01
title: Printing things
order: 1
starterCode: |
  print("hi")
challenge:
  prompt: Print exactly Hello, World!
  tests:
    - expectedOutput: "Hello, World!\n"
quiz:
  - question: What does print do?
    choices: [Shows text, Deletes text, Saves a file]
    answer: 0
---
Lesson text in Markdown...
```

**Interfaces:**
- Produces: `getCourse(language: 'python'|'javascript') → Lesson[]` (sorted by `order`), `getLesson(language, id) → Lesson | undefined`. `Lesson = { id, language, title, order, body, starterCode, challenge: { prompt, tests: {input?: string, expectedOutput: string}[] }, quiz: {question, choices: string[], answer: number}[] }`.

- [ ] **Step 1:** Write tests: `getCourse('python')` returns the lessons sorted by `order` with `language: 'python'`; `getLesson('python','python-01').challenge.tests[0].expectedOutput === "Hello, World!\n"`; `getLesson('python','nope') === undefined`; a lesson missing `id` throws `Error("Lesson file content/python/x.md is missing id")`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the loader and the two sample lessons.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit with "feat: lesson content loader".

### Task 3: Code runners and challenge checker

**Files:**
- Create: `src/runner/pythonWorker.js`, `src/runner/jsWorker.js`, `src/runner/runCode.js`, `src/runner/checkChallenge.js`, `src/runner/runCode.test.js`, `src/runner/checkChallenge.test.js`

**Interfaces:**
- Produces: `runCode(language, code, { stdin?: string, timeoutMs = 5000, onStatus?: (s: 'loading'|'running') => void }) → Promise<{ stdout: string, error: { type: string, message: string, line?: number } | null, timedOut: boolean }>`.
- Produces: `checkChallenge(language, code, tests) → Promise<{ passed: boolean, results: { passed: boolean, expected: string, actual: string, error?: object }[] }>`.
- The Python worker loads Pyodide 0.26.4 from `https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js`, redirects stdout, and reports the exception class name as `error.type`. The JS worker overrides `console.log` and reports `err.name` as the type.

- [ ] **Step 1:** Write tests with an injectable worker factory, so they run in Node with fake workers: a normal run returns stdout; an error returns `error.type`; a worker that never replies gives `timedOut: true` after `timeoutMs` and calls `terminate()`, and the **next call creates a new worker** (Review Focus 1); `onStatus('loading')` is called before the first Python run finishes loading (Review Focus 5); `checkChallenge` passes only when every test's stdout matches, with trailing whitespace on each line ignored.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the workers, `runCode` (one cached worker per language, replaced after a timeout), and `checkChallenge`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Manually check in `npm run dev` that `print(1+1)` shows `2` and `while True: pass` stops after 5 s with "Your code took too long (over 5 seconds) and was stopped."
- [ ] **Step 5:** Commit with "feat: in-browser code runners".

### Task 4: Lesson page UI

**Files:**
- Create: `src/lesson/LessonPage.jsx`, `src/lesson/CodeEditor.jsx`, `src/lesson/OutputBox.jsx`, `src/lesson/Challenge.jsx`, `src/lesson/Quiz.jsx`, `src/lesson/LessonPage.test.jsx`

**Interfaces:**
- Consumes: `getLesson`, `runCode`, `checkChallenge`.
- Produces: `<LessonPage onProgress={(p: {lessonId, challengePassed?, quizScore?, completed?}) => void} renderErrorHelp={(ctx: {code, error, language, lessonId}) => ReactNode} />`. Tasks 8 and 9 plug in through these props.
- CodeEditor uses `@codemirror/view`, `@codemirror/lang-python`, and `@codemirror/lang-javascript`.

- [ ] **Step 1:** Write tests with `runCode` and `checkChallenge` mocked: Run shows stdout; an error shows the error and calls `renderErrorHelp`; "Check my answer" shows ✅ when the check passes and calls `onProgress({challengePassed:true})`; answering the quiz calls `onProgress({quizScore, completed:true})`; "Next lesson →" links to the next lesson's id.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the components, with lesson text on the left and editor/output on the right (stacked on narrow screens).
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit with "feat: lesson page".

### Task 5: Progress logic (XP, streak, badges)

**Files:**
- Create: `src/progress/progressLogic.js`, `src/progress/progressLogic.test.js`

**Interfaces:**
- Produces: `applyActivity(user, event, today: 'YYYY-MM-DD') → user`, where `event` is `'challengePassed' | 'quizCompleted' | 'lessonCompleted'`. XP: challenge **+20**, quiz **+10**, lesson **+10**. The streak updates on any activity. Badges: `first-lesson` (1 lesson), `five-lessons` (5), `python-finisher` / `javascript-finisher` (all lessons in that course), `streak-7` (streak ≥ 7). Also `localDateString(date: Date) → 'YYYY-MM-DD'` using local time.

- [ ] **Step 1:** Write tests (Review Focus 4): same day → streak unchanged; next day → +1; a 2+ day gap → 1; first ever activity → 1; XP values as above; badges are awarded once, never twice.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the pure functions.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit with "feat: XP, streak and badge logic".

### Task 6: [WALKTHROUGH] Google Cloud and Firebase setup

**Files:** Create `.firebaserc`, `firebase.json`, `.env.example` (Firebase web config keys, which are safe to be public).

- [ ] **Step 1 (parent):** In Google Cloud Console → Billing, confirm the billing account belongs to the parent or guardian. Create a project (e.g. `coding-app-<random>`), link billing, and add the owner as **Editor**.
- [ ] **Step 2 (parent):** Billing → Budgets & alerts → create a **$5** budget on this project with email alerts at 50%, 90% and 100% to both of you.
- [ ] **Step 3:** At console.firebase.google.com → Add project → choose the existing Google Cloud project. Upgrade to the **Blaze** plan (needed for Functions).
- [ ] **Step 4:** Turn on **Authentication → Google** provider, **Firestore** (production mode, `us-central1`), and **Hosting**. Register a Web app and copy its config into `.env.local` (git-ignored) and the key names into `.env.example`.
- [ ] **Step 5:** In Google Cloud Console, enable the **Vertex AI API**. In **Model Garden**, enable **Claude Haiku** (accept Anthropic's terms, a parent step if asked). Write the exact Gemini Flash and Claude Haiku model IDs shown there into `src/ai/models.js` in Task 9.
- [ ] **Step 6:** Install the Google Cloud CLI (Windows installer) and run `npm i -g firebase-tools`. Run `gcloud auth login`, `gcloud config set project <id>`, `firebase login`, and `firebase use <id>`. Expected: `firebase projects:list` shows the project.
- [ ] **Step 7:** Run `firebase init` (Hosting with `dist` as the folder and single-page app = yes, Firestore, Functions in JavaScript, Emulators for Auth, Firestore and Functions). Commit with "chore: firebase config".

### Task 7: Firebase in the app, plus security rules

**Files:**
- Create: `src/firebase.js`, `src/auth/useAuth.js`, `firestore.rules`, `tests/rules/firestore.rules.test.js`

**Interfaces:**
- Produces: `auth`, `db`, `functions` exports from `src/firebase.js` (connected to the emulators when `import.meta.env.DEV`). `useAuth() → { user, isAdmin, signIn(), signOut() }`; `signIn` uses `GoogleAuthProvider` with a popup.

- [ ] **Step 1:** Write rules tests (`@firebase/rules-unit-testing`, run with `firebase emulators:exec --only firestore "vitest run tests/rules"`): a user reads/writes their own `users/{uid}` and `progress/*`; a user can't read another user's documents; a user can't create or update `isAdmin`; a non-admin can't read/write `approvedUsers` or `config` or read `aiUsage`; an admin (`users/{uid}.isAdmin == true`) can; nobody on the client can write `aiUsage`.
- [ ] **Step 2:** Run the rules tests. Expected: FAIL.
- [ ] **Step 3:** Write `firestore.rules` to match spec section 5.3, and write `firebase.js` and `useAuth`.
- [ ] **Step 4:** Run the rules tests. Expected: PASS.
- [ ] **Step 5:** Commit with "feat: firebase client and security rules".

### Task 8: Home, dashboard and saving progress

**Files:**
- Create: `src/progress/progressStore.js`, `src/pages/HomePage.jsx`, `src/pages/DashboardPage.jsx`, `src/pages/DashboardPage.test.jsx`
- Modify: `src/App.jsx` (wire `onProgress` into `LessonPage`)

**Interfaces:**
- Consumes: `applyActivity`, `localDateString`, `useAuth`, `getCourse`.
- Produces: `recordProgress(uid, lessonId, patch, event)` updates `users/{uid}/progress/{lessonId}` and `users/{uid}` (through `applyActivity`) in one Firestore transaction. `loadDashboard(uid) → { user, progressByLesson }`.

- [ ] **Step 1:** Write tests with the store mocked: the dashboard shows XP, streak, badges, "4 / 10 lessons" per course, and "Continue where you left off" pointing to the first lesson that isn't completed; signed-out visitors on `/dashboard` are sent to `/`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the store and pages. The home page shows the "Sign in with Google" button and the lesson list.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Manually: sign in on the emulator, pass a challenge, and see the XP go up on the dashboard.
- [ ] **Step 5:** Commit with "feat: dashboard and progress saving".

### Task 9: AI helper (browser side)

**Files:**
- Create: `src/ai/models.js`, `src/ai/modelRules.js`, `src/ai/estimateCost.js`, `src/ai/ExplainErrorButton.jsx`, `src/ai/ExplainDialog.jsx`, `src/ai/ExplainResult.jsx`, plus `*.test.js(x)` for each
- Modify: `src/App.jsx` (pass `renderErrorHelp` into `LessonPage`)

**Interfaces:**
- Produces: `MODELS = { 'gemini-flash': { label: 'Gemini Flash', vertexId, inputPerMTokUsd, outputPerMTokUsd }, 'claude-haiku': { label: 'Claude Haiku', vertexId, inputPerMTokUsd, outputPerMTokUsd } }`. Prices are copied from the Vertex AI pricing pages on build day.
- `recommendModel({ language, errorType, code, challengeFailedWithoutError }) → 'gemini-flash' | 'claude-haiku'`.
- `estimateCost(modelKey, { code, error }) → number` (USD) = `(chars(code + error) + PROMPT_CHARS) / 4` input tokens × input price + `EXPECTED_OUTPUT_TOKENS = 600` × output price. `PROMPT_CHARS` is the length of the tutor prompt (exported from `functions/src/prompt.js` and copied in).
- `isAiAllowed(user) → Promise<boolean>`: true if admin, or `approvedUsers/{email.toLowerCase()}` exists. Errors count as false.
- Calls `httpsCallable(functions, 'explainError')({ code, error, language, lessonId, model })`.

- [ ] **Step 1:** Write tests: `recommendModel` gives every simple type with ≤30 lines → `gemini-flash`; a simple type with 31 lines → `claude-haiku`; `RecursionError` → `claude-haiku`; a failed challenge with no error → `claude-haiku`. `estimateCost` grows with code length and is bigger for the model with the higher price. The dialog pre-selects the recommended model labeled "(recommended)", the cost text changes when the dropdown changes, and **nothing is called until Explain is clicked**; Cancel calls nothing. The result shows the hint, while the full answer is hidden until "Show full answer ▾" is clicked. A user who isn't approved sees "AI explanations are available to approved users." A function error shows "The AI helper couldn't answer right now — try again in a minute." The `resource-exhausted` error shows "AI helper is resting until next month." The email check is case-insensitive (Review Focus 2).
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the module and components.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit with "feat: explain-my-error UI with model choice and cost estimate".

### Task 10: `explainError` Cloud Function

**Files:**
- Create: `functions/src/index.js`, `functions/src/explainError.js`, `functions/src/prompt.js`, `functions/src/models.js`, `functions/src/callModel.js`, `functions/test/explainError.test.js`

**Interfaces:**
- Consumes: `{ code, error, language, lessonId, model }` from Task 9.
- Produces: `onCall({ region: 'us-central1', maxInstances: 2, timeoutSeconds: 30 })` returning `{ hint: string, fullAnswer: { code: string, explanation: string } }`. HttpsError codes: `unauthenticated` (not signed in), `permission-denied` (not approved), `resource-exhausted` (cap reached), `invalid-argument` (bad model/language, empty code).
- `callModel(modelKey, prompt) → { text, inputTokens, outputTokens }`. Gemini uses `@google/genai` with `vertexai: true`; Claude uses `@anthropic-ai/vertex-sdk` (`region: 'us-east5'` or whatever Model Garden lists for Haiku). It is injected so tests can replace it.
- The prompt asks for JSON only: `{"hint": ..., "fullAnswer": {"code": ..., "explanation": ...}}`, written for a beginner, with the hint not giving the answer away. Code is cut to the first 200 lines.

- [ ] **Step 1:** Write tests (fake Firestore through the emulator, fake `callModel`): the right error code for each rejection above; an approved email stored lowercase matches a token email with capitals (Review Focus 2); an admin is allowed without approval; the cap check uses `config/limits.monthlyAiCapUsd` with a default of 5; a successful call adds `count +1` and the actual cost to `aiUsage/{yyyy-mm}`; **two calls at once record count 2** (transaction, Review Focus 3); a failed `callModel` or model output that isn't JSON records nothing and throws `unavailable`; 250-line code is sent as 200 lines.
- [ ] **Step 2:** Run `cd functions && npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Manually with the emulators plus real Vertex credentials, explain a `NameError` and see the hint and full answer.
- [ ] **Step 5:** Commit with "feat: explainError cloud function".

### Task 11: Admin page

**Files:**
- Create: `src/pages/AdminPage.jsx`, `src/pages/AdminPage.test.jsx`

**Interfaces:**
- Consumes: `useAuth().isAdmin`, `db`.
- Produces: add, list and remove `approvedUsers/{email.toLowerCase()}`; shows this month's `aiUsage` count and `$` spent against the cap; a field to change `config/limits.monthlyAiCapUsd`.

- [ ] **Step 1:** Write tests: non-admins on `/admin` see "Admins only" and get no data; adding "Sam@Gmail.com" stores `sam@gmail.com`; an invalid email shows "That doesn't look like an email."; usage shows e.g. "12 explanations · $0.03 of $5.00".
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5 [WALKTHROUGH]:** After your first sign-in, open Firestore in the Firebase console and set `users/<your uid>.isAdmin = true` by hand (only the console can do this).
- [ ] **Step 6:** Commit with "feat: admin page".

### Task 12: Starter course content

**Files:**
- Create: `content/python/01..10-*.md`, `content/javascript/01..10-*.md` (replacing the Task 2 samples), `src/content/referenceSolutions.test.js`

**Topics (both languages):** 1 printing, 2 variables, 3 numbers & math, 4 strings, 5 if/else, 6 lists/arrays, 7 loops, 8 functions, 9 dictionaries/objects, 10 mini project (number guessing game with fixed input).

- [ ] **Step 1:** Add a hidden `solution:` field to each lesson's front matter, and write a test that runs every JS lesson's solution through `checkChallenge` (Node `vm`) and checks the Python ones in a manual browser pass.
- [ ] **Step 2:** Write the 20 lessons. Each has a short body (under 400 words), starter code, one challenge with 2+ tests, and a 2–3 question quiz.
- [ ] **Step 3:** Run `npm test`. Expected: all JS solutions pass. In `npm run dev`, paste each Python solution and see ✅.
- [ ] **Step 4 [WALKTHROUGH]:** The owner reads every lesson and edits anything confusing.
- [ ] **Step 5:** Commit with "content: starter Python and JavaScript courses".

### Task 13: [WALKTHROUGH] Auto-deploy and go live

**Files:**
- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1:** Create a service account `github-deployer` with the roles Firebase Hosting Admin, Cloud Functions Admin, Firebase Rules Admin, Service Account User, and Cloud Datastore Index Admin. Download a key and save it as the GitHub repo secret `FIREBASE_SERVICE_ACCOUNT`. Delete the local key file afterwards. Add the Firebase web config as repo secrets named like `.env.example`.
- [ ] **Step 2:** Write the workflow: on push to `main`, run `npm ci`, `npm test`, `npm run build`, then `cd functions && npm ci && npm test`, then `npx firebase-tools deploy --only hosting,functions,firestore:rules --project <id>` authenticated with the secret. If tests fail, nothing is deployed.
- [ ] **Step 3:** Push. Expected: the Actions tab shows green, and `https://<id>.web.app` loads the home page.
- [ ] **Step 4:** Do a live smoke test: sign in, pass lesson 1 in both languages, trigger an error, use the AI explain (as admin), and see the usage on `/admin`. Confirm the budget alert exists in Billing.
- [ ] **Step 5:** Commit any fixes. 🎉
