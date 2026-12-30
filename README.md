# Professor Purr

A full-stack gamified focus timer and 2D cat village web application built with **React, TypeScript, Vite, and Supabase**.

**Live Demo:** [profpurr.com](https://profpurr.com) Valid until 28/12/2027.

<p align="center">
  <img src="docs/lightmode.png" width="48%" alt="Light Mode" />
  <img src="docs/darkmode.png" width="48%" alt="Dark Mode" />
</p>


## Overview

Professor Purr pairs a structured study timer (Cozy, Balanced, and Strict modes) with lightweight progression mechanics: users attach real exam or assignment deadlines as **Boss Quests**, earn XP and Fish from completed sessions, upgrade village plots, and interact with companion cats.

The project was built and deployed end-to-end as a production web app (Cloudflare DNS, Vercel hosting, Supabase Postgres) with a focus on zero-friction onboarding and strict server-side state integrity.

## Technical Architecture & Engineering Highlights

### 1. Zero-Friction Anonymous-to-Account Auth
- New visitors enter immediately via Supabase Anonymous Auth (`supabase.auth.signInAnonymously()`), receiving a real `auth.users` UUID and full relational persistence from their first click.
- When a guest decides to save their village, `supabase.auth.updateUser()` upgrades the anonymous session in place—preserving the exact `user.id` and all foreign-keyed rows (`profiles`, `cats`, `village_plots`, `study_sessions`) with zero client-side data migration.

### 2. Server-Enforced Game State (RLS + `SECURITY DEFINER` RPCs)
- Client access to core Postgres tables is restricted to **SELECT-only Row Level Security (RLS)** scoped to `auth.uid() = user_id`.
- All state mutations—completing sessions, awarding XP/Fish, upgrading plots, adopting cats, and petting/affection caps—execute through parameterized **`SECURITY DEFINER` Postgres RPCs** (`SET search_path = public`) with explicit ownership validation and server-side anti-spam/rate limits. This prevents client-side tampering via DevTools.

### 3. Resilient Optimistic UI & Schema-Safe Fallbacks
- Interactive features (such as companion cat affection and daily petting caps) update optimistically in `localStorage` before syncing to Postgres RPCs.
- If a database migration has not yet been applied in a local or preview environment, the client detects PostgREST schema errors and gracefully falls back to `localStorage` without crashing the UI, reconciling state automatically once the DB schema is available.

### 4. Focus Session Integrity & UX
- Uses the browser **Screen Wake Lock API** alongside a visibility-change grace timer to handle tab switches cleanly without punishing brief interruptions.
- **Cozy Light / Dark Mode** built on CSS custom properties with `localStorage` persistence across both the public landing page and authenticated app routes.
- **Decoupled Content Configs** (`src/content/landingContent.ts`, `src/data/catPersonalities.ts`) separating copy and dialogue data from React layout components.


## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend & Auth:** Supabase (PostgreSQL, Anonymous & Email Auth, RLS, PL/pgSQL RPCs)
- **Testing:** Node built-in test runner (`node --test`) for pure state/timer/affection logic
- **Infrastructure:** Vercel (CI/CD & Preview Deployments), Cloudflare (DNS & SSL)

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
# Create a .env.local file with your Supabase project credentials:
# VITE_SUPABASE_URL=your_supabase_url
# VITE_SUPABASE_ANON_KEY=your_supabase_anon_key

# 3. Apply database schema
# Run supabase/schema.sql (and any migrations in supabase/migrations/) in your Supabase SQL Editor.

# 4. Run dev server
npm run dev

# 5. Run unit tests & production build
node --test
npm run build
``` 

## Project Status and reflective comments

**Archived / Completed.** Thank you to everyone who tested early builds and provided feedback.

After shipping the core app, landing page, dark mode, and V2 architecture, I chose to pause active development rather than spend more time into a heavily saturated cozy-Pomodoro market. Key takeaway for anyone building in this space: validate distribution and visual differentiation *before* scaling features—unless you are building purely for the joy of it.

Otherwise, have fun building and feel free to take a look through my project!






