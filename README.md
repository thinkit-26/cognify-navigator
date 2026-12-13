# Cognify Navigator

The website of Cognify Institute, live at [cognifyinstitute.com](https://cognifyinstitute.com): study material,
an AI oral viva and an admin panel for Classes 9–12.

Built by **COGNIFY Institute**

## What is on the site

| Page | What it does |
|---|---|
| `/` | Home: approach, programs, why Cognify |
| `/pyqs` | Previous year papers with solutions, by class, subject and year |
| `/derivations` | Derivation PDFs, by class, subject and chapter |
| `/narrated-solutions` | YouTube video explanations, by class, subject and chapter |
| `/viva/gate` | AI oral viva: spoken answers, marked automatically |
| `/login`, `/dashboard` | Student sign-in (email or Google) and dashboard |
| `/testimonials`, `/contact` | Testimonials and the trial class enquiry form |
| `/admin` | Admin panel (admins only) |

The admin panel has: Overview, Students, Viva Results, Viva Questions, Previous Year Papers, Derivations and
Narrated Solutions.

## Built with

TanStack Start (React 19, TypeScript), Tailwind CSS, Supabase (sign-in, database, file storage) and
Cloudflare Workers.

## Run it locally

You need Node 22.12 or newer.

1. Install: `npm install`
2. Create `.env.local` (never commit it):

   ```
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_PUBLISHABLE_KEY=...
   ```

3. Start: `npm run dev`

The viva and the contact form also need server keys, set in your shell before `npm run dev`:

| Name | Used for | Without it |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Viva answer keys, attempts and marks | The viva cannot start |
| `DEEPGRAM_API_KEY` | Turning recorded answers into text | The viva cannot hear answers |
| `GEMINI_API_KEY` | Marking answers, reading uploaded files in admin | Answers are marked by keywords |
| `RESEND_API_KEY` | Emailing contact form enquiries | The form shows an error |

Local development talks to whichever Supabase project `.env.local` points at. If that is the live project,
anything you add or delete is live.

## Check your changes

```bash
npm test
npm run build
```

## Database

Table definitions and access rules are in `supabase/migrations/`. Apply a new migration to the Supabase project
yourself (SQL editor or Supabase CLI); do not rely on a merge to do it.

To make someone an admin, have them sign up, then add a row to `user_roles` with their user id and the role
`admin`.

## Deployment

Merging to `main` builds and deploys the site on Cloudflare.

- The two `VITE_SUPABASE_*` values must be set as **build** variables.
- Server keys go in the Worker's settings as **Secrets**. Never put them in `wrangler.jsonc` or the code.
- Both `package-lock.json` and `bun.lock` are committed; update both when you change dependencies.

The viva has its own guide: [`VIVA_DEPLOYMENT.md`](VIVA_DEPLOYMENT.md).

## Folders

| Folder | Contents |
|---|---|
| `src/routes/` | One file per page |
| `src/components/` | Shared parts; admin panels are in `components/dashboard/` |
| `src/lib/` | Data access, server functions and their tests |
| `src/data/` | Fixed lists: subjects, chapters, years |
| `supabase/migrations/` | Database changes, in order |
