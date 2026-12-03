# AI Oral Viva — Deployment Guide

The **AI Oral Viva** feature ships in two parts that must both be running for a
student to take a viva:

| Part | What it does | Where it runs |
|---|---|---|
| **Frontend** (this repo) | Renders the viva pages + the access-code gate | Cloudflare (Workers/Pages) |
| **Backend** (`Oral_bot/backend`) | Serves questions, transcribes speech, evaluates answers (FastAPI + Deepgram + Gemini) | A Python host — **NOT Cloudflare** |

> Cloudflare Workers cannot run Python/FastAPI, so the backend **must** be hosted
> on a separate service. Pushing this repo only deploys the frontend pages; the
> viva will not work until the backend is also live and the frontend points at it.

---

## 1. Deploy the backend (Render)

### 1.1 Create the service

1. Go to [Render Dashboard](https://dashboard.render.com) → **New** → **Web Service**.
2. Connect your GitHub repo (`cognify-navigator`).
3. Set the root directory to: `Oral_bot/backend`
   - Render will auto-detect the `Procfile` (added to this repo) and run:
     `uvicorn main:app --host 0.0.0.0 --port $PORT`
4. Choose a **free** instance type (fine for testing).
5. Create the service. Render installs deps from `requirements.txt` and starts it.

### 1.2 Set environment variables

In the service's **Environment** tab, add:

| Variable | Value | Source |
|---|---|---|
| `DEEPGRAM_API_KEY` | your Deepgram key | `Oral_bot/backend/.env` |
| `GEMINI_API_KEY` | your Gemini key | `Oral_bot/backend/.env` |
| `CORS_ORIGINS` | `https://your-frontend-domain` | your deployed site URL |

`CORS_ORIGINS` is optional for local dev; in production set it to the exact URL
the site is served from (e.g. `https://app.cognify.in`). Multiple origins are
comma-separated.

After saving, Render redeploys automatically. The health check endpoint is
`GET /` → `{ "status": "Backend Running" }`. Note the service URL, e.g.
`https://cognify-oral-viva.onrender.com`.

---

## 2. Point the frontend at the backend

The frontend calls `http://127.0.0.1:8000` by default (your own machine). For the
deployed site you must override this at build time.

In the **Cloudflare** deployment settings (Workers/Pages build environment), set:

| Variable | Value |
|---|---|
| `VITE_ORALBOT_BACKEND` | `https://your-render-service.onrender.com` |
| `GEMINI_API_KEY` | your Gemini key, add it as a **Secret**. Used by the admin Viva Questions tab to read uploaded booklets (it never reaches the browser) |

Then redeploy the frontend.

### Student accounts

Students sign in (or create an account, or use Google) on `/viva/gate`, through the same Supabase
project as the rest of the site. The page sends the student's Supabase access token with every
backend call, and the backend checks it with Supabase (`core/auth.py`), so there is no shared
secret between the site and the backend. `VIVA_ACCESS_CODE` and `VIVA_TOKEN_SECRET` are no longer
used and can be deleted from Cloudflare and the backend `.env`.

The backend saves each attempt to the student's account (service role key, `core/results.py`):
`viva_sessions` for the attempt and `viva_answers` for every marked answer. Students can read
their own rows but cannot write attempts or marks; admins read all and change marks through
`viva_change_mark`. Students see their history at `/viva/history`.

In the Supabase dashboard, check **Authentication > URL configuration** (site URL and the
`/reset-password` redirect) and whether **Confirm email** is on: if it is, a new student must
click the link in their email before signing in.

---

## 3. Verify end-to-end

With both the backend (Render) and frontend (Cloudflare) deployed:

1. Open the deployed site and click **Start AI Viva**.
2. Create a student account (or sign in) → you should reach the topic/viva selection. After a test, the attempt appears under **My results**.
3. Pick a chapter/topic → start the viva → record a spoken answer.
4. After answering, confirm the transcript comes back (Deepgram) and the
   evaluation loads (Gemini) on the results page.

---

## 4. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Every viva call returns 401 and the student is sent back to sign in | Backend `SUPABASE_URL` points at a different Supabase project than the site | Use the site's project URL and its service role key in the backend `.env`, restart |
| Backend will not start: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set" | Missing from the backend `.env` | Add both, restart |
| Chapters never load / network error | Frontend still calling `127.0.0.1:8000` | Set `VITE_ORALBOT_BACKEND` to the Render URL and redeploy |
| CORS error in the browser console | `CORS_ORIGINS` doesn't include your site | Add the exact origin to `CORS_ORIGINS` on Render, redeploy backend |
| "DEEPGRAM_API_KEY not found" / "GEMINI_API_KEY not found" | Keys not set on Render | Add them in the Render Environment tab |
| Transcript comes back empty | Microphone/recording issue | Check browser mic permission; re-record |

---

## 5. Running locally (for development)

**Backend** (terminal 1):
```powershell
cd Oral_bot/backend
.\.venv\Scripts\Activate.ps1
uvicorn main:app --reload --port 8000
```

**Frontend** (terminal 2):
```powershell
npm run dev
```
Then open `http://localhost:8080/viva/gate`. Keep the Supabase keys in
`.env.local` and the Deepgram/Gemini keys in `Oral_bot/backend/.env`
(both files are gitignored — they never get committed).
