# AI Oral Viva — Deployment Guide

The AI Oral Viva runs entirely inside this website on Cloudflare. Merging to `main` deploys it;
there is no separate backend server any more. (The old Python backend in `Oral_bot/backend` is no
longer used by the site.)

| Piece | Where |
|---|---|
| Viva pages | `src/routes/viva/*` |
| Picking questions, marking, follow-ups, transcription, saving | Server functions in `src/lib/viva/viva.functions.ts` (run on Cloudflare, never in the browser) |
| Questions, attempts, answers, marks, flags | Supabase tables `viva_questions`, `viva_sessions`, `viva_answers`, `viva_mark_changes`, `viva_flags` |

## 1. Cloudflare secrets

In Cloudflare, open the site's Worker → **Settings → Variables and Secrets** and add each as a
**Secret** (encrypted, readable only by the server code, never sent to browsers):

| Secret | What it is for |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Reading the answer keys and saving attempts and marks. Supabase → Project Settings → API → service_role. |
| `GEMINI_API_KEY` | Marking answers, writing follow-ups and summaries, and the admin booklet/derivation readers. |
| `DEEPGRAM_API_KEY` | Turning recorded answers into text. |

`SUPABASE_URL` and the publishable key come from the existing `VITE_SUPABASE_*` build values.
`VITE_ORALBOT_BACKEND`, `VIVA_TOKEN_SECRET` and `VIVA_ACCESS_CODE` are no longer used and can be deleted.

Without `GEMINI_API_KEY` answers are still marked, by keywords. Without the other two the viva cannot start
or hear answers.

## 2. How it works

- **Sign-in:** students sign in with Supabase (email or Google) on `/viva/gate`. Every server function
  checks that sign-in; each viva belongs to the student who started it.
- **Progress:** each attempt's questions, current question and a waiting follow-up live on its
  `viva_sessions` row, because the server keeps no memory between requests.
- **Marking:** each answer is marked when it arrives (Gemini, one retry, then keywords). A partly right
  answer gets one leak-checked follow-up; the reply can only raise the mark.
- **Saving:** only the server writes attempts and marks (service role). Students read their own rows and
  add integrity flags; teachers change marks through `viva_change_mark`.

## 3. Verify after a deploy

1. Open the site → **Start AI Viva** → sign in.
2. Pick a chapter and topic → begin → answer a question out loud.
3. The answer's text appears, the next question follows, and at the end the result page shows the marks.
4. **Dashboard** shows the attempt.

## 4. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Chapters never load / "SUPABASE_SERVICE_ROLE_KEY is not set" in Cloudflare logs | Secret missing | Add it (section 1) |
| Every answer says "Transcription failed" | `DEEPGRAM_API_KEY` missing or wrong | Add or fix the secret |
| Marks feel rough and every answer is "marked by keywords" | `GEMINI_API_KEY` missing or Gemini down | Add or fix the secret |
| Sign-in works but viva pages send you back | No Supabase session in the browser | Sign in again |

Cloudflare's **Logs** tab for the Worker shows `viva start` and `viva answer marked` lines for each viva.

## 5. Running locally

`npm run dev` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`GEMINI_API_KEY` and `DEEPGRAM_API_KEY` in the environment. `GEMINI_API_BASE` and `DEEPGRAM_API_BASE`
can point at local stand-ins for tests.
