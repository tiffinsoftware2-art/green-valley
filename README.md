# Trishal Green Valley

Two separate apps that talk to each other over HTTP:

| Folder | What it is | Default address |
| --- | --- | --- |
| [`backend/`](backend) | Express API: database (SQLite), login & sessions, e-mail, file uploads/downloads, camera stream proxy, backup & admin-reset scripts, SQL schema | `http://127.0.0.1:4000` |
| [`frontend/`](frontend) | Next.js site: public website (EN/BN), investor portal and admin screens | `http://localhost:3000` |

## How they find each other
- **Frontend → backend:** `BACKEND_URL` (frontend env, default `http://127.0.0.1:4000`). Used by the frontend's server code and by the proxy rules in `frontend/next.config.mjs`.
- **Backend → frontend:** `FRONTEND_URL` (backend env, default `http://localhost:3000`). Used for the login link in investor e-mails when the frontend does not send one.
- The browser only ever talks to the **frontend**. It forwards just these paths to the backend: `/api/visit`, `/api/plan-request`, `/files/:id`, `/stream/:id/...`. No CORS setup is needed.
- **Login:** the backend checks the password and returns a signed token. The frontend stores it in an httpOnly cookie (`tgv_session`) and sends it back to the backend as `Authorization: Bearer …` (the cookie itself is also accepted, for files and streams the browser opens). The signing secret lives only in the backend (`AUTH_SECRET`, or auto-generated into `backend/data/.auth-secret`).

## Run (development)
Two terminals:
```bash
cd backend  && npm install && npm run dev      # API on :4000
cd frontend && npm install && npm run dev      # site on :3000
```
Open http://localhost:3000 → it sends you to **/setup** to create the admin account (works once). In dev you can tick "Add demo investor & sample data" (demo@example.com / Demo12345!).

Start the backend first. If it is down, the public pages still load (without the live video/updates), the portal and admin show a "service unavailable" message, and forms report that the server is not reachable.

## Run (production)
```bash
cd backend  && npm install && NODE_ENV=production npm start
cd frontend && npm install && npm run build && npm start
```
Set `FRONTEND_URL` for the backend and `BACKEND_URL` for the frontend (see each folder's `.env.example`). Keep the backend on a private address (default `127.0.0.1`); only the frontend needs to be public. Everything the backend stores is in `backend/data/` — back it up with `npm run backup` (inside `backend/`).

## Things that exist in both places
These small pieces are intentionally duplicated so the folders stay independent. Change both when you change one:
- Investment packages: `backend/src/plans.ts` ↔ `frontend/src/data/plans.ts`
- Form validation: `backend/src/visitSchema.ts`, `planSchema.ts` ↔ `frontend/src/lib/visitSchema.ts`, `planSchema.ts` (the frontend copy gives instant field errors; the backend copy is the one that is trusted)
- Categories/stages: `backend/src/constants.ts` ↔ `frontend/src/lib/constants.ts`
- Video-link rules: `backend/src/video.ts` ↔ `frontend/src/lib/video.ts`
- Cookie name `tgv_session`: `backend/src/config.ts` ↔ `frontend/src/lib/session.ts`

See `frontend/README.md` for the website content guide and `backend/.env.example` for e-mail settings.
