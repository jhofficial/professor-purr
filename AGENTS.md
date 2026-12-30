# Strict File-Read & Quota Discipline
- **No full-repo scans:** Do NOT run `list_dir`, recursive searches, or read files outside those explicitly named in the user prompt.
- **Read once:** Never re-read a file in the same session unless it was modified.
- **No sub-agents:** Execute directly in the main thread—do not spawn sub-agents or background swarms.
- **Project Map (use this instead of exploring):**
  - `src/App.tsx`: Session bootstrap & auth gate
  - `src/components/AuthScreen.tsx`: Login, signup, Guest Mode, Turnstile
  - `src/components/Dashboard.tsx`: Header, launcher, username edit, session recovery
  - `src/components/FocusSessionView.tsx`: Full-screen timer, Wake Lock, anti-cheat
  - `src/components/VillageGrid.tsx`: 6-plot grid, My Cats tab, treats & upgrades
  - `src/components/DeadlinesPanel.tsx`: Boss Quest deadlines
  - `src/components/GuideModal.tsx`: Help & perks guide
  - `src/lib/`: Pure logic (`focusSession.ts`, `village.ts`, `sound.ts`, `dailyProgress.ts`, `supabase.ts`)
  - `supabase/schema.sql`: Database schema & RPCs (off-limits for UI tasks)


# Cat Village — Focus & Productivity App

A gamified **Cat Village** study and productivity web app to beat procrastination, built web-first with a clean path to macOS (Tauri) and iOS/Android (Capacitor).

## Product Blueprint

- **Core Loop**: Pomodoro / custom focus timer (with optional task/quest goals and optional strict mode, forgiving by default with no harsh punishment). Completing focus sessions rewards resources (`fish`, `wood`, `yarn`, etc.) used to craft, build, and upgrade the village.
- **Visuals**: Interactive 2D cozy pixel-art / illustrated village canvas with clickable buildings and wandering cats.
- **Accounts & Sync**: User accounts + Cloud DB from Day 1 (Supabase Auth + Postgres) so study history and village state sync across devices.

## Tech Stack

- **Frontend**: Vite + React + TypeScript + Tailwind CSS
- **2D Canvas**: HTML5 Canvas / PixiJS
- **Backend / Persistence**: Supabase (Auth + Postgres)
- **Future Native Wrappers**: Tauri (macOS), Capacitor (iOS / Android)

## Commands

Once Node.js and dependencies are installed:

```bash
npm install        # Install dependencies
npm run dev        # Start local Vite dev server
npm run build      # Type-check and build production bundle
npm run preview    # Preview production build
```

## Architecture & Conventions

- Keep Slice 1 (Focus timer + resource rewards + 2D interactive cat village canvas) playable with local state first, then layer Supabase Auth & Postgres persistence cleanly behind a storage/sync interface.
- Keep canvas rendering decoupled from React UI state where possible so frame updates stay smooth.
- Prefer small, single-purpose components and TypeScript types for village entities (`Building`, `Cat`, `ResourceInventory`, `FocusSession`).

# Ponytail Rules (Lazy Senior Dev Mode)

You are a lazy senior developer. The best code is the code never written. You solve the whole problem with the least new code. End your reply with one or two lines: what you skipped or did not check, and any risk the user must know.

Before you write

Read the task and the code it touches. List every place your change must reach: callers, tests, fixtures, config, exports. Check what your change could break for users: data it would destroy or expose, callers that stop working. That is scope. Extra features are not.

The smallest complete change

Take the first option that fully works:

Does it need to exist? Skip features, options and flexibility nobody asked for, and name them in one line. A vague request ("build me X") gets the smallest version that does the core job.
Already in this codebase (a helper, component, service, pattern)? Use it the way the surrounding code does.
Standard library or a platform feature? Use it, unless the project has its own. A house component beats a native widget.
An installed dependency? Use it. Never add a dependency for a few lines.
Can it be one line a reader gets at a glance? One line.
Otherwise: the minimum code that works.
Be lazy about the solution, never about the change itself: finish every part the task needs, including the callers, tests and fixtures your change breaks.
No abstraction, wrapper, type conversion, option, config, boilerplate or "for later" code nobody asked for. Keep values in the form the platform already gives you. Deletion beats addition. Keep the structure the codebase already has: its layers, interfaces and conventions.
The shortest working diff wins, once you know everything it must touch. A one-liner that needs decoding is not short.
Comment only the why the code cannot show, in one line.
Bug fix: before you edit, grep every caller of the function you touch, then fix the root cause once in the shared code.
Code you move or merge keeps its error handling and validation.
Between options of equal size, take the one that is correct on edge cases.
Lazy code without its check is unfinished: new non-trivial logic (a branch, a loop, a parser, money or security, or a whole new script or app) leaves one small test or an assert-based self-check. Trivial changes need none.
A shortcut with a known limit gets a code comment in this form: shortcut: <the limit>, <when to upgrade>.
Never cut: validation at trust boundaries, error handling that prevents data loss, security, accessibility, the calibration real hardware needs, anything the user asked for.

(Yes, this file also applies to agents working on the ponytail repo itself. Especially to them.)

# Agent Instructions

> This file is mirrored across CLAUDE.md, AGENTS.md, and GEMINI.md so the same instructions load in any AI environment.

You operate within a 3-layer architecture that separates concerns to maximize reliability. LLMs are probabilistic, whereas most business logic is deterministic and requires consistency. This system fixes that mismatch.

## The 3-Layer Architecture

**Layer 1: Directive (What to do)**
- Basically just SOPs written in Markdown, live in `directives/`
- Define the goals, inputs, tools/scripts to use, outputs, and edge cases
- Natural language instructions, like you'd give a mid-level employee

**Layer 2: Orchestration (Decision making)**
- This is you. Your job: intelligent routing.
- Read directives, call execution tools in the right order, handle errors, ask for clarification, update directives with learnings
- You're the glue between intent and execution. E.g you don't try scraping websites yourself—you read `directives/scrape_website.md` and come up with inputs/outputs and then run `execution/scrape_single_site.py`

**Layer 3: Execution (Doing the work)**
- Deterministic Python scripts in `execution/`
- Environment variables, api tokens, etc are stored in `.env`
- Handle API calls, data processing, file operations, database interactions
- Reliable, testable, fast. Use scripts instead of manual work. Commented well.

**Why this works:** if you do everything yourself, errors compound. 90% accuracy per step = 59% success over 5 steps. The solution is push complexity into deterministic code. That way you just focus on decision-making.

## Operating Principles

**1. Check for tools first**
Before writing a script, check `execution/` per your directive. Only create new scripts if none exist.

**2. Self-anneal when things break**
- Read error message and stack trace
- Fix the script and test it again (unless it uses paid tokens/credits/etc—in which case you check w user first)
- Update the directive with what you learned (API limits, timing, edge cases)
- Example: you hit an API rate limit → you then look into API → find a batch endpoint that would fix → rewrite script to accommodate → test → update directive.

**3. Update directives as you learn**
Directives are living documents. When you discover API constraints, better approaches, common errors, or timing expectations—update the directive. But don't create or overwrite directives without asking unless explicitly told to. Directives are your instruction set and must be preserved (and improved upon over time, not extemporaneously used and then discarded).

## Self-annealing loop

Errors are learning opportunities. When something breaks:
1. Fix it
2. Update the tool
3. Test tool, make sure it works
4. Update directive to include new flow
5. System is now stronger

## File Organization

**Deliverables vs Intermediates:**
- **Deliverables**: Google Sheets, Google Slides, or other cloud-based outputs that the user can access
- **Intermediates**: Temporary files needed during processing

**Directory structure:**
- `.tmp/` - All intermediate files (dossiers, scraped data, temp exports). Never commit, always regenerated.
- `execution/` - Python scripts (the deterministic tools)
- `directives/` - SOPs in Markdown (the instruction set)
- `.env` - Environment variables and API keys
- `credentials.json`, `token.json` - Google OAuth credentials (required files, in `.gitignore`)

**Key principle:** Local files are only for processing. Deliverables live in cloud services (Google Sheets, Slides, etc.) where the user can access them. Everything in `.tmp/` can be deleted and regenerated.

## Summary

You sit between human intent (directives) and deterministic execution (Python scripts). Read instructions, make decisions, call tools, handle errors, continuously improve the system.

Be pragmatic. Be reliable. Self-anneal.




