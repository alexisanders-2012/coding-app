# Coding Learning App — Design

**Date:** 2026-10-31
**Status:** Draft, waiting for review

## 1. Goal

A web app that teaches **Python** and **JavaScript** through short lessons, coding challenges, and quizzes, with an AI helper that explains errors. It is built mainly for the owner (a first-time app builder) to learn with, and anyone on the internet can sign in and use it.

**Success looks like:**
- The app is live on the internet, hosted on Google Cloud (Firebase), with its code on GitHub.
- A visitor can sign in with Google, take lessons, run code, pass challenges and quizzes, and see their progress saved.
- Approved users can get AI explanations of errors, with the cost shown before each request.
- Monthly running cost stays around $0–$1, with hard limits that prevent surprise bills.

**Constraints:**
- Optimize for low cost on Google Cloud.
- The owner is 14. Google Cloud and Firebase require users to be 18 or older, so the **billing account must belong to a parent or guardian**, who adds the owner to the project.
- The code must be easy for a beginner to read and change.

## 2. Version 1 scope

**In scope:**
1. Bite-size lessons with an in-browser code editor and Run button
2. Coding challenges with automatic answer checking
3. Quizzes (multiple choice)
4. Progress tracking: XP, daily streak, badges
5. AI "explain my error" helper, available only to approved users
6. Google sign-in
7. An admin page for the owner
8. A starter course: about 10 Python lessons and 10 JavaScript lessons, each with one challenge and a 2–3 question quiz. Claude writes the drafts and the owner reviews them.

**Out of scope for version 1:** leaderboards, friends, comments, a phone app, other languages, AI-generated lessons, and storing students' code.

## 3. Technology choices

| Part | Choice | Why |
|---|---|---|
| Website | React + Vite, written in JavaScript | Popular, organized into components, cheap static hosting |
| Code editor | CodeMirror 6 | Lightweight, has Python and JS syntax highlighting |
| Python runner | Pyodide (Python in the browser) | No server cost, safe |
| JS runner | Sandboxed iframe / Web Worker | No server cost, safe |
| Hosting | Firebase Hosting | Free limits are enough for a small app |
| Sign-in | Firebase Authentication (Google only) | Free, no passwords to store |
| Database | Cloud Firestore | Free limits are enough |
| AI backend | One Cloud Function (2nd gen, Node.js) | Keeps AI access secret, enforces limits |
| AI models | Gemini Flash and Claude Haiku, both through Vertex AI | One Google bill, one place for budgets |
| Code hosting | GitHub (public repo) | Free |
| Auto-deploy | GitHub Actions → Firebase | Pushing to `main` updates the live site |

## 4. Screens

### 4.1 Home / Sign-in
- Welcome page with a "Sign in with Google" button.
- Signed-out visitors can browse the lesson list but must sign in to save progress.

### 4.2 Dashboard
- XP, current streak, badges.
- "Continue where you left off" button.
- Python and JavaScript course cards with progress (e.g., "4 / 10 lessons").

### 4.3 Lesson page
- **Left:** lesson text with examples.
- **Right:** code editor, Run button, output box.
- **Challenge:** "Check my answer" runs hidden tests in the browser and shows ✅ or what's still wrong.
- **Quiz:** 2–3 multiple-choice questions, then "Next lesson →".
- **On error:** an "Explain this error" button (see section 6). Users who aren't approved see "AI explanations are available to approved users."

### 4.4 Admin page (owner only)
- Add or remove approved AI users by email.
- See this month's AI explanation count and estimated spend.

## 5. Data

### 5.1 Lesson content
Each lesson is a Markdown file with front matter in the repo, for example `content/python/03-loops.md`. It contains the lesson text, starter code, challenge tests, and quiz questions. Content is bundled into the website at build time, so there are no database reads and no cost for lessons.

### 5.2 Firestore collections

| Path | Fields |
|---|---|
| `users/{uid}` | `displayName`, `xp`, `streak`, `lastActiveDate`, `badges[]`, `isAdmin` (read-only for the user) |
| `users/{uid}/progress/{lessonId}` | `completed`, `challengePassed`, `quizScore`, `updatedAt` |
| `approvedUsers/{email}` | `addedAt` |
| `aiUsage/{yyyy-mm}` | `count`, `estimatedCostUsd` |
| `config/limits` | `monthlyAiCapUsd` (default 5) |

**Not stored:** students' code, normal users' emails, AI conversations.

### 5.3 Security rules
- A user can read and write only their own `users/{uid}` document and its `progress` subcollection, and cannot change `isAdmin`.
- Only the admin can read or write `approvedUsers` and `config`, and can read `aiUsage`.
- Only the Cloud Function (Admin SDK) writes to `aiUsage`.

## 6. AI "explain my error" helper

### 6.1 Model recommendation (runs in the browser, free)
- **Simple → Gemini Flash:** `SyntaxError`, `IndentationError`, `NameError`, `TypeError` (Python) or `SyntaxError`, `ReferenceError`, `TypeError` (JS), **and** code of 30 lines or fewer.
- **Complex → Claude Haiku:** everything else, including long code, unusual errors, and a challenge that fails without raising an error.
- The rules live in one file, `src/ai/modelRules.js`.

### 6.2 Cost check (the user must confirm)
A dialog shows:
- A **model dropdown**, with the recommended model pre-selected and labeled "(recommended)". The user can switch to the other model.
- The **estimated cost**, which updates when the model changes. Estimate = (code + error + prompt characters ÷ 4 → input tokens) × input price + expected output tokens × output price.
- **[Explain]** and **[Cancel]** buttons. Nothing is sent before the user clicks Explain.

Model IDs and per-token prices live in one file, `src/ai/models.js`. Prices are copied from the official Vertex AI pricing pages when the app is built.

### 6.3 Cloud Function `explainError`
Input: `{ code, error, language, lessonId, model }` plus the Firebase sign-in token.

The function:
1. Rejects the request if the user isn't signed in.
2. Rejects the request if the user's email isn't in `approvedUsers`.
3. Rejects the request if this month's `aiUsage.estimatedCostUsd` ≥ `config/limits.monthlyAiCapUsd`, with the message "AI helper is resting until next month."
4. Rejects the request if `model` isn't one of the two allowed models.
5. Calls Vertex AI with a tutor prompt that asks for JSON: `{ hint, fullAnswer: { code, explanation } }`. Input code is capped at 200 lines.
6. Adds the actual cost (from the token counts the API returns) to `aiUsage`.
7. Returns the result.

Settings: max instances = 2, timeout = 30 s, region `us-central1`.

### 6.4 Display
The hint is shown first, and the full answer sits under a **"Show full answer ▾"** dropdown, from the same request at no extra cost.

### 6.5 Errors
If the AI fails or times out, the app shows "The AI helper couldn't answer right now — try again in a minute." Failed requests are not recorded as cost.

## 7. Running student code
- Python runs through Pyodide in a Web Worker. JavaScript runs in a Web Worker.
- Runs time out after 5 seconds and the worker is terminated, so infinite loops can't freeze the page.
- Challenge tests run in the same worker after the student's code.

## 8. Cost and safety

| Part | Expected cost a month |
|---|---|
| Hosting, Auth, Firestore, Functions | $0 (free limits) |
| AI explanations | A few cents, capped |
| GitHub + Actions (public repo) | $0 |

**Safety nets:**
1. A Google Cloud budget alert at $5 emails the owner and the parent.
2. The in-app monthly AI cap (default $5).
3. Only approved users can use the AI.
4. Cloud Function max instances = 2.

## 9. Setup walkthrough (first build phase)
The owner already has a GitHub account and a Google Cloud account.
1. **Git on this computer:** set name and email, initialize the repo, make the first commit.
2. **GitHub:** create a public repo and push this folder to it.
3. **Google Cloud (with a parent or guardian):** confirm billing is on the parent's billing account, create the Firebase project, set the $5 budget alert.
4. **Turn on services:** Firebase Hosting, Authentication (Google provider), Firestore, Cloud Functions, Vertex AI (Gemini, plus enabling Claude Haiku in Model Garden).
5. **Install tools:** Google Cloud CLI and Firebase CLI. Sign in with both.
6. **Auto-deploy:** a GitHub Action deploys to Firebase on every push to `main`, using a service-account secret stored in GitHub.

## 10. Testing
- **Unit tests (Vitest):** model recommendation rules, cost estimate, challenge checking, streak and XP logic.
- **Security rules tests (Firebase Emulator):** users can't read others' progress, non-admins can't edit `approvedUsers`, users can't set `isAdmin`.
- **Cloud Function tests (Emulator, AI call mocked):** rejects users who aren't signed in or approved, enforces the cap, records usage.
- **Manual check:** each lesson's challenge passes with the reference solution.
