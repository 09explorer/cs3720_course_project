# SPECS: VEX Robotics Path Planner — Auth, Backend, Database

Course: CS3720 Mobile Application Development, Fall 2026 (Dr. Abraham Aldaco)
Team 04: Dominic Young, Matthew Backman
Existing repo: `09explorer/cs3720_course_project`
Final project due: Tuesday, Dec 15, 2026

This document is the source of truth for agents implementing the pieces below. Where it conflicts with the earlier project proposal, this document wins (conflicts are listed in section 9).

---

## 1. Scope

### In scope
1. **Frontend:** a login page (plus a register page, which login depends on), JWT session handling, an authenticated API client, and the changes needed to make the existing frontend talk to the new backend.
2. **Backend:** a FastAPI (Python) service using pymongo, configured by a `.env` file, with JWT auth and CRUD endpoints for paths.
3. **Database:** MongoDB Atlas, database `cs3720db`, collections `final_users` and `final_paths`.

### Out of scope (do NOT build or modify unless required to integrate)
- Planner canvas logic, point dragging, field rendering (already done, leave alone).
- The Saved Paths screen UI and the planner's save/load UI wiring. A separate spec covers these. This spec only guarantees the backend endpoints and the API client functions they will call.
- Bluetooth robot link, AI route optimization, token refresh, password reset, email verification, rate limiting.

---

## 2. Current project state (from the Midterm PDF, Nov 11, 2026)

| Area | Status |
|---|---|
| Expo + React Native frontend, Expo Router, JavaScript (prompt specified Expo SDK 58) | **Done** |
| Home screen (New Route, Import Route, Settings, team/course card) | **Done** |
| Planner screen: field image, add (+) point, drag points, edit X / Y / H, delete point, point tabs A/B/..., top toolbar (home, import, save, settings, collapse) | **Done** |
| Settings screen | **Placeholder only** ("no settings to configure yet") |
| `api.js` in frontend | **Exists but stale.** It targeted a removed stub (`/health`, `/routes`, `/routes/{id}`, `POST /routes`, `POST /feedback`). Must be rewritten for this spec. |
| Backend (FastAPI) | **Implemented and verified locally**. See section 7 for live verification. |
| MongoDB collections | **Backend configured** for both collections and their startup indexes. Live Atlas verification pending. |
| Login / register / auth | **Backend complete**. Frontend login, registration, and session handling are pending. |
| Saved Paths screen | **Not shown in midterm, assume not done** (out of scope here) |
| Frontend screen count | 3 now (home, planner, settings). Course requires at least 5. Login + register bring it to 5. |

> Agents must inspect the actual repo before editing. File names mentioned above (`api.js`, `FieldCanvas.js`) come from the midterm screenshots and may differ.

---

## 3. Course requirements that apply to this scope

From the Final Project Instructions:

- Frontend: Expo Router navigation, at least 5 functional screens, CRUD via `fetch`, `useState` and `useEffect`, forms and structured UI.
- Backend: REST CRUD endpoints, Pydantic input validation, MongoDB connection, proper status codes and JSON responses, **error management is mandatory**.
- Database: at least 5 fields per document, `ObjectId` identifiers.
- Submission layout: `TEAM04_final/frontend/` and `TEAM04_final/backend/`, **no `node_modules`**.

---

## 4. Architecture

```
Mobile app (Expo)  --HTTPS, JSON, Authorization: Bearer <JWT>-->  FastAPI (render.com)  --pymongo-->  MongoDB Atlas (cs3720db)
```

Rules:
- **The frontend talks only to the FastAPI backend.** No MongoDB driver, connection string, or Atlas URL may appear anywhere in the frontend.
- Only the backend touches the database, and only through **pymongo** (synchronous driver). Do not use Motor, Beanie, or ODMantic.
- The only secrets live in the backend `.env` (never committed).

---

## 5. Backend specification

**Implementation complete.** The FastAPI service handles account registration, login, and current-user lookup, plus authenticated path storage and CRUD. See section 7 for verification status.

### 5.1 Stack and layout

- Python 3.11+, FastAPI, Uvicorn, pymongo, python-dotenv, PyJWT, bcrypt (use the `bcrypt` package directly; avoid `passlib` because of known incompatibilities with recent bcrypt releases), Pydantic v2 (with `email-validator` only if email is added, which it is not).
- Because pymongo is synchronous, declare route handlers with plain `def` (not `async def`) so FastAPI runs them in its threadpool.

**The entire backend is ONE Python file: `backend/main.py`.** Do not split it into modules, packages, or routers. Organize it with clearly commented sections in this order: imports, settings (.env loading), database setup, Pydantic schemas, security helpers, FastAPI app and CORS, exception handlers, auth routes, path routes.

```
backend/
├── main.py              # the whole backend (everything above, in one file)
├── requirements.txt
├── .env.example         # committed, no real secrets
└── README.md            # install and run steps (feeds the Installation Guide deliverable)
```

`.env` must be listed in `.gitignore`. Provide `.env.example` only.

### 5.2 Environment variables (`.env`)

| Variable | Example / default | Notes |
|---|---|---|
| `MONGODB_URI` | `mongodb+srv://<user>:<pw>@<cluster>/` | Required. Atlas connection string. |
| `DB_NAME` | `cs3720db` | Default `cs3720db`. |
| `USERS_COLLECTION` | `final_users` | Default `final_users`. |
| `PATHS_COLLECTION` | `final_paths` | Default `final_paths`. |
| `JWT_SECRET` | long random string | Required, at least 32 characters. Refuse to start if missing. |
| `JWT_ALGORITHM` | `HS256` | Tokens do not expire (see 5.4). |
| `CORS_ORIGINS` | `*` for dev | Comma-separated list. |

The same variables must be set in the render.com dashboard for deployment.

### 5.3 Database

- Database: **`cs3720db`**
- Users collection: **`final_users`**
- Paths collection: **`final_paths`**
- All `_id` values are MongoDB `ObjectId`. API responses expose them as 24-char hex strings in a field named `id`.

**`final_users` document**

```json
{
  "_id": "ObjectId",
  "name": "string",
  "username": "string (stored lowercase, unique)",
  "hashedPassword": "string (bcrypt hash)",
  "createdAt": "datetime (UTC)"
}
```

**`final_paths` document**

```json
{
  "_id": "ObjectId",
  "userId": "ObjectId (final_users._id of the owner)",
  "name": "string",
  "team": "string",
  "points": [
    { "id": "string", "label": "string", "x": 76.41, "y": 31.91, "h": 0 }
  ],
  "createdAt": "datetime (UTC)",
  "updatedAt": "datetime (UTC)"
}
```

Both collections have at least 5 fields, satisfying the course minimum.

**Indexes (create idempotently at startup):**
- `final_users`: unique index on `username`.
- `final_paths`: index on `userId`.

**Validation rules (Pydantic):**
- `username`: 3–32 chars, `[a-zA-Z0-9_]`, normalized to lowercase.
- `password`: 8–128 chars (request only; never stored or returned).
- `name` (user): 1–64 chars, trimmed.
- Path `name`: 1–100 chars, trimmed. Path `team`: 0–100 chars, default empty string.
- `points`: 0–200 items. Each point: `id` (string, 1–64), `label` (string, 0–32), `x`, `y`, `h` finite numbers (floats; the midterm UI shows decimals like 76.41). Do not add range clamps unless the existing frontend already enforces a field range; check first.
- Reject unknown/extra fields (`extra="forbid"`) on request models. Never accept `userId` or `_id` from the client; ownership comes from the JWT.

### 5.4 Authentication (JWT)

- `POST /auth/register` creates the user (hash with bcrypt) and returns the same payload as login, so the app can sign the user in right away.
- `POST /auth/login` verifies credentials and returns a signed JWT.
- Token claims: `sub` (user `_id` as string), `username`, `iat`. **Tokens are not timed: do not set an `exp` claim, and decode without requiring one** (for PyJWT, pass `options={"verify_exp": False}` or simply never issue `exp`). Signed with `JWT_SECRET` using `JWT_ALGORITHM`.
- Protected routes read `Authorization: Bearer <token>` through a reusable FastAPI dependency (`get_current_user`) that validates the signature, loads the user from `final_users`, and raises 401 if anything fails (including a deleted user).
- Because tokens never expire, logout is client-side only (the app deletes its stored token). A token stops working only if the user document is deleted or `JWT_SECRET` is rotated. No refresh flow and no token blocklist.
- Login failure must return the same generic message for "no such user" and "wrong password" (no user enumeration).
- Never return or log `hashedPassword`, the token, or the secret.

### 5.5 Endpoints

All bodies and responses are JSON. Errors use FastAPI's `{"detail": "..."}` shape (validation errors keep FastAPI's default 422 structure).

| Method | Path | Auth | Purpose | Success |
|---|---|---|---|---|
| GET | `/health` | no | Liveness check and optional DB ping | 200 `{"status":"ok"}` |
| POST | `/auth/register` | no | Create account | 201 `AuthResponse` |
| POST | `/auth/login` | no | Log in | 200 `AuthResponse` |
| GET | `/auth/me` | yes | Current user (used to validate a stored token on app launch) | 200 `UserOut` |
| GET | `/paths` | yes | List the caller's paths | 200 `[PathOut]` |
| GET | `/paths/{id}` | yes | One path (also used by the robot-programming script) | 200 `PathOut` |
| POST | `/paths` | yes | Create a path | 201 `PathOut` |
| PUT | `/paths/{id}` | yes | Update name, team, and/or points | 200 `PathOut` |
| DELETE | `/paths/{id}` | yes | Delete a path | 204 no body |

**Schemas**
- `RegisterRequest`: `name`, `username`, `password`
- `LoginRequest`: `username`, `password`
- `UserOut`: `id`, `name`, `username`
- `AuthResponse`: `access_token`, `token_type` (`"bearer"`), `user` (`UserOut`)
- `PathCreate`: `name`, `team` (optional), `points` (optional, default `[]`)
- `PathUpdate`: all fields optional, at least one required
- `PathOut`: `id`, `name`, `team`, `points`, `createdAt`, `updatedAt` (ISO 8601 UTC strings). `userId` is not exposed.

**Behavior rules**
- `GET /paths` returns only documents whose `userId` matches the token's user, newest first by `updatedAt`. The `{user}` segment from the proposal's `GET /paths/{user}` is replaced by the token.
- A path owned by someone else behaves exactly like a path that does not exist: **404**, never 403.
- `PUT` sets `updatedAt`. `POST` sets `createdAt` and `updatedAt`.
- The robot-programming workflow (proposal: "make an API call from another computer") now requires logging in first, then calling `GET /paths/{id}` with the bearer token.

### 5.6 Status codes and error handling (mandatory)

| Situation | Code |
|---|---|
| Created | 201 |
| OK | 200 |
| Deleted | 204 |
| Malformed `id` (not a valid ObjectId) | 400 |
| Missing or invalid token; bad login | 401 |
| Path not found or not owned by caller | 404 |
| Username already taken (also catch `DuplicateKeyError` for race conditions) | 409 |
| Pydantic validation failure | 422 |
| Database unreachable or other pymongo error | 503 with a generic message |
| Unexpected exception | 500 with a generic message |

- Register global exception handlers for `PyMongoError` and unhandled `Exception`. Log details server-side. Never leak stack traces, URIs, or secrets in a response.
- Fail fast at startup with a clear message if `MONGODB_URI` or `JWT_SECRET` is missing.
- Use `bson.ObjectId.is_valid` before querying by id.

### 5.7 Deployment notes

- Host on render.com. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`.
- Atlas Network Access must allow Render's outbound IPs (or `0.0.0.0/0` for the class project).
- Render free instances sleep when idle, so the first request can take around 30–60 seconds. The frontend must handle this (section 6.6).

---

## 6. Frontend specification

Stack stays as built: standard JavaScript (no TypeScript) with React + Expo (SDK 58 per the midterm prompt) and Expo Router. Use `.js` files only. Use `useState` and `useEffect` for state and effects (course requirement). Use `fetch` for all network calls (no new HTTP library).

### 6.1 New and changed screens

| Route | Screen | Status |
|---|---|---|
| `login` | Login | **New** |
| `register` | Register | **New** (needed so accounts can be created) |
| Home | Shows the signed-in user's name, otherwise unchanged | Small change |
| Settings | Add the signed-in user's name/username and a **Log out** button | Small change |
| Planner | No changes in this spec | Untouched |

Put `login` and `register` in an Expo Router route group (for example `app/(auth)/`) and the existing screens in a protected group (for example `app/(app)/`), or use an equivalent structure that fits the existing layout. Do not break existing routes.

### 6.2 Login screen

- Fields: username, password (secure entry). Button: **Log in**. Link: "Create an account" that goes to `register`.
- Client-side checks before calling the API: both fields non-empty. Show server errors inline (for example "Invalid username or password").
- Disable the button and show a loading indicator while the request is in flight; prevent double submits.
- On success: store the token, update auth state, and navigate to Home (replace, so Back does not return to login).
- Match the existing dark navy / blue visual style from the midterm (dark background `~#0B1A2B`, blue accent buttons, same button and input styling as the planner and home screens). Reuse existing theme constants or components where they exist.

### 6.3 Register screen

- Fields: name, username, password, confirm password. Button: **Create account**. Link back to login.
- Client-side checks mirror backend rules (section 5.3), and confirm password must match.
- On success the backend returns an `AuthResponse`, so treat it as a login and go to Home.
- Show 409 as "That username is taken."

### 6.4 Auth state and token storage

- Create an `AuthContext` and provider mounted in the root `_layout`, exposing: `user`, `token`, `isLoading`, `login(username, password)`, `register(name, username, password)`, `logout()`.
- Persist the JWT with **`expo-secure-store`** (key e.g. `auth_token`). Do not use plain AsyncStorage for the token.
- The token is stored until the user logs out; it has no expiry. On app launch (`useEffect`): read the stored token, call `GET /auth/me`. If valid, set the user; if 401 (invalid token or deleted user) or missing, clear it. Show a splash or loading view while this runs (`isLoading`) so the login screen does not flash.
- Route guard in the root layout: unauthenticated users are redirected to `login`; authenticated users who open `login` or `register` are redirected to Home.
- `logout()` deletes the stored token, clears state, and redirects to `login`.

### 6.5 API client (`api.js` rewrite)

- Base URL from `process.env.EXPO_PUBLIC_API_URL` (document it in `frontend/.env.example` and the README). No hard-coded hosts.
- One central `request(path, options)` helper that:
  - adds `Content-Type: application/json`,
  - adds `Authorization: Bearer <token>` when a token exists,
  - parses JSON (and handles 204 with no body),
  - throws an error object containing `status` and the backend's `detail` message,
  - on **401** from a protected call, triggers `logout()` (token invalid or user no longer exists).
- Exported functions (names are a suggestion, keep them consistent):
  `register`, `login`, `getMe`, `listPaths`, `getPath(id)`, `createPath(body)`, `updatePath(id, body)`, `deletePath(id)`.
- Remove the old `/routes` and `/feedback` calls and any mock/stub switches. Nothing in the frontend may reference MongoDB.
- The planner's path shape maps directly to the backend `points` array: `{ id, label, x, y, h }`. If the planner stores different keys internally, convert at the API boundary.

### 6.6 UX requirements for networking

- Every request that blocks the UI shows a loading state.
- Use a request timeout of about 60 seconds and show a message such as "Waking up the server, this can take a moment…" if a request runs longer than about 5 seconds (render.com cold start).
- Network failure shows a friendly retryable error, not a crash.

### 6.7 Packages to add

`expo-secure-store` (install with `npx expo install expo-secure-store`). No other new dependency is required for this scope.

---

## 7. Acceptance criteria

**Backend**

Local verification used FastAPI’s test client with an in-memory MongoDB test double. Uvicorn was also run with required settings missing to verify the startup errors.

- [x] The backend is a single file, `backend/main.py`.
- [x] `uvicorn main:app` starts only when `.env` has `MONGODB_URI` and `JWT_SECRET`; otherwise it exits with a clear message.
- [ ] Data lands in `cs3720db.final_users` and `cs3720db.final_paths` (verify in Atlas, since the live demo must show Atlas updates).
- [x] Register then login returns a valid JWT, a bcrypt hash is stored, and a duplicate username returns 409 in local verification.
- [ ] Verify the stored bcrypt hash in Atlas.
- [x] All `/paths` routes return 401 without a valid token.
- [x] User A cannot read, update, or delete user B's path (404).
- [x] Local HTTP checks exercised every status code in section 5.6, including simulated database and unexpected server failures.
- [ ] Run the manual checks from section 5.6 against the deployed API.
- [x] Invalid input is rejected by Pydantic (422), including extra fields.
- [x] Local checks confirm MongoDB documents use ObjectId identifiers and the API returns them as `id` strings.
- [ ] Verify ObjectId values in Atlas.

**Frontend**
- [ ] Fresh install opens on Login; cannot reach Home or Planner without logging in.
- [ ] Register, login, logout, and app restart (session persists via SecureStore) all work.
- [ ] An invalid token (or deleted user) sends the user back to Login. Tokens never time out on their own.
- [ ] Backend errors display readable messages.
- [ ] No MongoDB references or connection strings in `frontend/`.
- [ ] The app now has at least 5 screens (login, register, home, planner, settings).
- [ ] Visual style matches the existing screens.

**Repo hygiene**
- [x] `.env` is git-ignored and `backend/.env.example` exists.
- [ ] `frontend/.env.example` exists.
- [x] `backend/requirements.txt` is complete and pinned.
- [x] `backend/README.md` gives install and run steps.
- [ ] Update `frontend/README.md` with install and run steps for the authenticated app.
- [ ] No `node_modules` in the submission ZIP.

---

## 8. Suggested implementation order

1. Backend (`main.py`): settings, DB connection, `/health`, index creation.
2. Backend (`main.py`): security helpers, `/auth/register`, `/auth/login`, `/auth/me`.
3. Backend (`main.py`): `/paths` CRUD with ownership checks and error handlers.
4. Frontend: rewrite `api.js`, `AuthContext`, route guard.
5. Frontend: login and register screens, logout in Settings, user name on Home.
6. Deploy backend to render.com, point `EXPO_PUBLIC_API_URL` at it, run through section 7.

---

## 9. Deviations from the proposal (intentional)

| Proposal | This spec | Reason |
|---|---|---|
| Path `"id": int` | `_id` is `ObjectId` | Course requires ObjectId identifiers. |
| Path `"user": string` | `userId` is `ObjectId` referencing `final_users._id` | Reliable ownership checks. |
| Point `x`, `y`, `h` as `int` | Numbers (floats) | The built UI produces decimals (e.g. 76.41). |
| `GET /paths/{user}` | `GET /paths` (user comes from JWT) | Prevents reading other users' paths. |
| Users doc has 4 fields | Added `createdAt` | Course requires at least 5 fields per document. |
| Collections "users" and "paths" | `final_users` and `final_paths` in `cs3720db` | Per team instruction. |
| Robot device calls the API anonymously | Must authenticate with a JWT | Auth is required on all `/paths` routes. |
| `/routes` and `/feedback` in old `api.js` | Removed | Replaced by `/paths`; feedback is not part of the proposal. |

