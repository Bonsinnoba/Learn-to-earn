# 🔍 Learn-to-Earn: Loopholes & Incomplete Steps

This document tracks all known security gaps, incomplete implementations, and developer-experience issues in the current codebase.

---

## 🔴 Critical Security Gaps — ✅ ALL FIXED

### 1. ✅ Plain-text PIN Comparison — FIXED
**File:** `server/index.js` → `POST /api/child/login`
```js
if (child && child.pin === pin) { ... }
```
PINs are stored and compared as **plain text**. A database breach exposes every child's PIN immediately.
- **Fix:** Hash PINs with `bcrypt` on creation and use `bcrypt.compare()` on login.

---

### 2. ✅ Task Completion Has No Ownership Check — FIXED
**File:** `server/index.js` → `POST /api/child/tasks/:taskId/complete`
```js
const task = await db.get('SELECT * FROM Tasks WHERE id = ?', [taskId]);
```
Any authenticated child can complete **any task** by guessing its numeric ID — including another family's tasks or tasks that are already completed. Completing them twice awards coins twice.
- **Fix:** Add `AND child_id = ?` to the query, using `req.user.id`. Also add `AND status = 'pending'`.

---

### 3. ✅ Task Creation Has No Ownership Verification — FIXED
**File:** `server/index.js` → `POST /api/parent/tasks`
```js
await db.run('INSERT INTO Tasks ... (child_id, ...)', [child_id, ...]);
```
A parent can assign tasks to **any child in the database** by supplying an arbitrary `child_id` — including children from other families.
- **Fix:** Before inserting, verify the target `child_id` belongs to `req.user.id`:
  ```js
  const child = await db.get('SELECT id FROM Children WHERE id = ? AND parent_id = ?', [child_id, req.user.id]);
  if (!child) return res.status(403).send({ error: 'Unauthorized' });
  ```

---

### 4. ✅ Task Retrieval by Parent Has No Ownership Check — FIXED
**File:** `server/index.js` → `GET /api/parent/tasks/:childId`
```js
const tasks = await db.all('SELECT * FROM Tasks WHERE child_id = ?', [req.params.childId]);
```
Any authenticated parent can read tasks for any `childId`, including other families' children.
- **Fix:** Join with `Children` and add `AND parent_id = ?`.

---

### 5. ✅ JWT Contains Age (Stale After Profile Update) — FIXED
**File:** `server/index.js` → `POST /api/child/login`
```js
jwt.sign({ id, name, role: 'child', age: child.age, ... }, JWT_SECRET)
```
The child's age is baked into their JWT at login. If a parent updates the age, the child's token still carries the **old age** until they log out and log back in. Age-based content filtering uses this stale value.
- **Fix:** Do not embed `age` in the JWT. Fetch it fresh from the database on each request, or set a very short JWT expiry + use refresh tokens.

---

## 🟡 Incomplete Implementations

### 6. Child Tasks Only Show Today's Tasks
**File:** `server/index.js` → `GET /api/child/tasks`
```js
'SELECT * FROM Tasks WHERE child_id = ? AND date = ?', [..., new Date().toISOString().split('T')[0]]
```
Tasks assigned for future dates or missed past tasks are **invisible** to the child. There's no way to catch up.
- **Fix:** Optionally remove the date filter or add a query param (`?all=true`) to fetch all pending tasks.

---

### 7. No Server Auto-Restart in Development
**File:** `server/` (developer experience)
The server must be **manually restarted** with every code change — this caused the entire persistence debugging session in this conversation.
- **Fix:** Install `nodemon` and update the dev script:
  ```bash
  npm install -D nodemon
  ```
  `package.json`:
  ```json
  "scripts": { "dev": "nodemon index.js" }
  ```

---

### 8. Learning Sync Is a Stub
**File:** `server/index.js` → `POST /api/parent/learning/sync`
The sync endpoint inserts placeholder data rather than fetching from a real cloud source. The "cloud database" is not connected to any live content API or CMS.
- **Fix:** Define a real content source (e.g., Firebase Firestore, a CMS API, a curated JSON endpoint) and replace the stub logic.

---

### 9. Evaluation Rejection Has No Feedback Mechanism
**File:** `server/index.js` → `POST /api/parent/submissions/:id/reject`
When a submission is rejected, the child has no way to see **why** — the parent's rejection note is stored but there's no UI to surface it to the child.
- **Fix:** Display `parent_notes` in the child's evaluation history view.

---

### 10. No Global Error Boundary in React
**File:** `client/src/App.jsx`
If a component throws an unhandled error, the entire app goes blank with no user-facing message.
- **Fix:** Wrap the app in a React `ErrorBoundary` class component that shows a friendly "Something went wrong" screen.

---

### 11. Family Code Displayed in Plain Text
**File:** `client/src/components/ParentDashboard.jsx`
The 8-character family code — the key that lets anyone look up and log into your family — is displayed in the dashboard with no masking or copy-protection.
- **Fix:** Show the code masked by default, with a "reveal" toggle and a "Copy" button. Add a warning that sharing this code grants access to children's accounts.

---

### 12. No Rate Limiting on Login Endpoints
**File:** `server/index.js`
Both `POST /api/parent/login` and `POST /api/child/login` have no rate limiting. An attacker can brute-force PINs (especially 4-digit ones with `10,000` combinations) indefinitely.
- **Fix:** Add `express-rate-limit` middleware:
  ```bash
  npm install express-rate-limit
  ```
  Apply it to auth routes.

---

### 13. `parseInt(age) || 0` Overwrites Valid Zero-Age
**File:** `server/index.js` → PUT/POST child routes
The pattern `parseInt(age) || 0` silently zeroes out age=0. While edge-case for children, it's a logic flaw that makes "not set" indistinguishable from "set to 0".
- **Fix:** Use `isNaN(parseInt(age)) ? null : parseInt(age)` and store `NULL` in the DB for "not set".

---

## 🟢 Developer Experience Improvements

### 14. No `.env` File for Secrets
`JWT_SECRET` is hardcoded as `'learn-to-earn-secret-key'` in `server/index.js`. This will be committed to version control.
- **Fix:** Move to `.env`, add `.env` to `.gitignore`, and use `dotenv`.

### 15. No Input Validation Library
API routes accept raw body fields without length, type, or content validation (e.g., a PIN of 10,000 characters is accepted).
- **Fix:** Add `express-validator` or `zod` for schema validation on all POST/PUT routes.

### 16. No Database Migrations System
Schema changes are applied by editing `database.js` directly. There's no record of what changed or when, and re-running `initDb()` skips existing tables silently.
- **Fix:** Use a migration library like `db-migrate` or `knex` with versioned migration files.

---

*Last updated: 2026-03-26*
