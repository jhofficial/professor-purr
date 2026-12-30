# Cat Village — V1 Pre-Launch Audit

**Scope:** `supabase/schema.sql`, `index.html`, `public/manifest.json`, all of `src/` (one pass, no builds or tests run, no code changed).
**Commit audited:** `cdd8453` (working tree clean except for the untracked `src/lib/stress.test.ts`).

Severity key: **P0 Blocker** = must fix before any public launch · **P1 Fix Before Beta** · **P2 Post-V1**

---

## 0. Triage Summary (fix in this order)

| ID | Sev | One-liner | Location |
|----|-----|-----------|----------|
| C1 | **P0** | `complete_study_session` is not idempotent. A lost response at 00:00 plus the auto-retry leaves the user stuck on "Failed to complete" even though the XP was already awarded | `FocusSessionView.tsx:193-215`, `schema.sql:405-411` |
| C2 | **P0** | Strict/Balanced users who reach 00:00 while the tab is hidden (iOS suspends JS) get **abandoned/paused instead of completed**: −50% XP and a streak reset for a finished session | `FocusSessionView.tsx:449-460`, `schema.sql:207-221, 326-371` |
| G1 | **P0 (only if Guest Mode ships)** | "Sign Out" for an anonymous user permanently deletes access to their village. There is no upgrade path, and "Sign Up" would create a *new* user | `Dashboard.tsx:507-519`, `AuthScreen.tsx:35-38` |
| C3 | P1 | Concurrent `start_study_session` calls can create 2 open sessions (check-then-insert with no lock or unique index) | `schema.sql:178-201` |
| C4 | P1 | Refresh failure after a successful paid RPC shows "Failed to adopt/build", so the user retries and **pays twice** | `VillageGrid.tsx:101-113, 123-134` |
| C5 | P1 | Streak uses the UTC date while Daily Progress uses the local date. The streak can increment twice in one local evening, or skip a day | `schema.sql:404`, `dailyProgress.ts:16-26` |
| C6 | P1 | Re-running `schema.sql` (or its Phase 4 block) re-grants fish via the backfill | `schema.sql:379-380` |
| C7 | P1 | Clock offset is measured *after* the slowest of 3 parallel queries and never re-synced. A device clock jump causes an early-complete rejection and a permanent stuck state | `Dashboard.tsx:179-187`, `FocusSessionView.tsx:205-214` |
| C8 | P1 | Header streak never decays (shows "12 days" weeks after the last session) | `Dashboard.tsx:124, 439`, `schema.sql:436-445` |
| M1 | P1 | iOS: no reliable Wake Lock (absent or broken in home-screen PWAs before iOS 18.4), so auto-lock → `visibilitychange` → **Strict auto-fails, Balanced auto-pauses** | `FocusSessionView.tsx:143-163, 424-447` |
| M2 | P1 | All text inputs/selects are 14px, so iOS Safari zooms on focus | multiple, see M2 |
| M3 | P1 | ~25 touch targets are below 44px (some 16px) | see M3 table |
| M4 | P1 | Countdown overflows horizontally on 360px phones for sessions of 100 minutes or more | `FocusSessionView.tsx:513` |
| M5 | P1 | Long unbroken cat names blow out the 2-column village grid, causing horizontal page scroll | `VillageGrid.tsx:231, 270-282` |
| M6 | P1 | `apple-touch-icon` is an SVG (iOS ignores it). The manifest has no PNG 192/512 or maskable icons | `index.html:13`, `manifest.json:9-16` |

**Verified OK (no action):** every frontend RPC name and parameter matches the schema exactly (`start_study_session`, `pause/resume/complete/abandon_study_session`, `update_difficulty_mode`, `upgrade_village_plot`, `assign_cat_to_plot`, `adopt_cat`, `get_server_time`). Profile select columns (`username, total_xp, fish, streak_count, difficulty_mode`) all exist after Phase 4. Game tables are SELECT-only under RLS, and every mutation goes through `security definer` RPCs that scope to `auth.uid()`. `upgrade_village_plot` and `adopt_cat` lock the profile row before reading balances, so there is no fish double-spend at the DB level. `FOR UPDATE` + `status='active'` in `complete_study_session` makes a **double award impossible**; the bugs below are about the client's reaction to that guard.

---

## 1. Critical Bugs & Security

### C1 — Non-idempotent completion + blind retry traps the user · **P0 Blocker**
- **Where:** `src/components/FocusSessionView.tsx:193-200` (`executeWithSingleRetry`), `:205-214` (catch → `completionFailed`), `src/lib/focusSession.ts:97-109`; server `supabase/schema.sql:405-411` (`status = 'active'` filter → `raise 'Active session not found'`).
- **Failure:** at 00:00 on flaky mobile data, the first RPC commits but the response is lost. The retry after 1s hits `Active session not found`, and the UI shows "Failed to complete session" with a **Retry** button that fails forever. "Escape / Give Up" also fails (`Open session not found`, `schema.sql:338-344`). Only a full reload escapes. The same thing happens with two tabs or devices open on one session: the second to hit 00:00 is trapped.
- **Smallest fix (server, preferred):** at the top of `complete_study_session`, return the existing award when the session is already completed:
  ```sql
  select * into v_session from public.study_sessions
   where id = p_session_id and user_id = auth.uid() for update;
  if not found then raise exception 'Session not found'; end if;
  if v_session.status = 'completed' then return v_session.xp_awarded; end if;
  if v_session.status <> 'active' then raise exception 'Active session not found'; end if;
  ```
  **Client alternative:** in the catch at `FocusSessionView.tsx:205`, call `fetchSessionById(currentSessionId)`. If `status === 'completed'`, call `onExitRef.current({ kind: 'completed', xpAwarded: row.xp_awarded })`.

### C2 — Completed sessions get punished when 00:00 passes while hidden · **P0 Blocker**
- **Where:** `src/components/FocusSessionView.tsx:449-460` (the visibility-return handler checks the tab-leave grace **before** remaining time), `:390-396` (the tick has the same order); server `schema.sql:207-221` (pause) and `:326-371` (abandon) never check elapsed time.
- **Failure:** iOS suspends timers in hidden tabs. A user flips away at 24:55 of a 25-minute Strict session and returns at 25:10. `hasExceededTabLeaveGrace` fires first, so `abandon_study_session` runs: −50% XP and streak = 0 for a session that met its target. Balanced users are paused instead of completed. The same applies when a user at 00:00 with a failing complete taps "Give Up".
- **Smallest fix:**
  1. Client: in both places, compute `calculateRemainingMs(sessionRef.current, getSyncedNow()) <= 0` first and call `handleComplete()` instead of `handleTabLeaveExceeded()`.
  2. Server (defence in depth): in `pause_study_session` and `abandon_study_session`, if `extract(epoch from now()-started_at) - total_paused_seconds >= target_minutes*60 - 5`, `return public.complete_study_session(p_session_id)` (or raise `'Target reached; complete instead'`).

### C3 — Race: two open sessions per user · **P1**
- **Where:** `supabase/schema.sql:178-183` (`if exists (...)` with no lock) → `:194-201` insert. There is no unique constraint.
- **Failure:** double-start from two tabs or devices, or a retried request. Both calls pass the check, leaving two `active` rows. The orphan later blocks every new start ("An active or paused session already exists").
- **Fix (one line):**
  ```sql
  create unique index one_open_session_per_user on public.study_sessions(user_id)
    where status in ('active','paused');
  ```

### C4 — Paid actions can be repeated after a refresh failure (double charge) · **P1**
- **Where:** `src/components/VillageGrid.tsx:105-113` (adopt), `:127-134` (build), `:148-154` (upgrade), `:169-173` (move); also `DeadlinesPanel.tsx:61-66, 81-87, 101-107`.
- **Failure:** the RPC succeeds and fish is spent, but `await onRefresh()` throws (it is the 5-query `refreshWorld`, `Dashboard.tsx:114-173`). The catch shows "Failed to adopt cat" and leaves the modal open. The user retries, which **adopts a second cat** or, for build, **upgrades to Lv 2 for 40 more fish** (server ignores `p_building_type` once `level > 0`, `schema.sql:490-497`).
- **Fix:** treat refresh as best effort after a successful mutation: close the modal and fire the notice first, then `void onRefresh().catch(() => onNotice?.('Saved, but failed to refresh. Pull to refresh.'))`.

### C5 — Streak day (UTC) ≠ "Today" day (local) · **P1**
- **Where:** `supabase/schema.sql:404` (`v_today := (now() at time zone 'utc')::date`) vs `src/lib/dailyProgress.ts:16-26` (local calendar).
- **Failure:** a US-Pacific user studies at 3 pm (23:00 UTC) and again at 5 pm (01:00 UTC the next day). The streak goes +2 in one local day. Asia users get a rollover mid-morning.
- **Fix:** add `p_tz text default 'UTC'` to `complete_study_session`, and pass `Intl.DateTimeFormat().resolvedOptions().timeZone`: `v_today := (now() at time zone p_tz)::date` (validate against `pg_timezone_names`). Alternatively, store `profiles.timezone` once.

### C6 — `schema.sql` is not re-runnable; the Phase 4 backfill refunds fish · **P1**
- **Where:** `supabase/schema.sql:379-380` (`update public.profiles set fish = greatest(fish, total_xp)`). Also `:5-44` `create table` / `:77-98` `create policy` / `:131` `create trigger` with no `if not exists`. The first `complete_study_session` (`:260-323`) is dead, superseded at `:394-457`.
- **Failure:** anyone re-applying the Phase 4 block to prod (common when "syncing schema") resets every spent balance back up to lifetime XP.
- **Fix:** delete lines 378-380 now that the migration has run, or guard them with a one-shot migration table. Move to `supabase/migrations/NNNN_*.sql` files before beta.

### C7 — Clock-sync measurement is skewed and never refreshed · **P1**
- **Where:** `src/components/Dashboard.tsx:179-187` (`computeClockOffsetMs(serverTimeResult.data)` uses `Date.now()` after `Promise.all` waits for `refreshWorld()` too), `src/lib/focusSession.ts:75-88` (no RTT midpoint); stuck state at `FocusSessionView.tsx:205-214` (`completedAttemptedRef` stays `true`, so no auto-retry).
- **Failure:** (a) the offset is biased by the slowest query's latency, often 0.5–3s on mobile. That is harmless (the client fires late) but makes the timer visibly lag. (b) The offset is sampled once. If the device clock jumps forward mid-session (manual change, NTP correction), the client fires early, the server raises `Session has not reached target duration yet`, and the user stays stuck on an error at "00:00" until they press Retry at the right moment.
- **Fix:** time `get_server_time` alone: `t0=Date.now(); rpc; t1=Date.now(); offset = server - (t0+t1)/2`. Re-sync on `visibilitychange → visible`. In the catch, if the message contains `not reached target`, reset `completedAttemptedRef.current = false` so the tick retries automatically.

### C8 — Displayed streak never decays · **P1**
- **Where:** `src/components/Dashboard.tsx:124, 211-213` (does not select `last_study_date`), `:439` displays raw `streak_count`; the server only recomputes it on completion (`schema.sql:439-443`).
- **Fix:** add `last_study_date` to both profile selects and render `streak = last_study_date >= yesterday ? streak_count : 0` (using the same day basis as C5).

### C9 — Strict failure then same-day completion leaves the streak at 0 · **P2**
- **Where:** `schema.sql:361` sets `streak_count = 0` but leaves `last_study_date = today`. Then `:440` `when v_last_date = v_today then streak_count` keeps it at 0.
- **Fix:** `when v_last_date = v_today then greatest(streak_count, 1)`.

### C10 — `start_study_session` does not validate deadline ownership · **P2**
- **Where:** `schema.sql:194-199` inserts `p_deadline_id` unchecked. The FK accepts any user's deadline UUID (an existence oracle, and a foreign `on delete set null` coupling). The bonus is correctly denied at `:424-429`.
- **Fix:** `if p_deadline_id is not null and not exists (select 1 from public.deadlines where id = p_deadline_id and user_id = v_user_id and completed = false) then raise exception 'Invalid deadline'; end if;`

### C11 — Boss Quest +20% is farmable · **P2**
- **Where:** RLS `schema.sql:94-98` gives full CRUD on deadlines, so users can create throwaway deadlines or toggle `completed` back to false (`DeadlinesPanel.tsx:77-80`). Every session gets 1.2×.
- **Fix (post-V1):** require `due_date > now()` and `created_at < session.started_at - interval '1 hour'` in the bonus check, or cap bonus sessions per deadline.

### C12 — No max session lifetime; tab-leave rules are client-honour only · **P2**
- **Where:** `schema.sql:414-419` has a lower bound only. Closing or reloading the tab in Strict mode stops all enforcement (the recovered session at `Dashboard.tsx:101-112` resumes cleanly), and `complete` can run days later and credit *that* day's streak.
- **Fix:** add an upper bound (`v_elapsed_seconds > target*60 + 6*3600` → abandon with no penalty). For Strict, add a `last_seen_at` heartbeat RPC every 60s and reject completion if any gap exceeds 30s.

### C13 — Pause expiry UX and penalty mismatch · **P2**
- **Where:** `schema.sql:244-246` (expired resume calls `abandon`, which applies the Balanced **−25%**), but `Dashboard.tsx:352-359` says only "Pause Limit Expired" with no penalty mentioned. `FocusSessionView.tsx:572-582` shows no remaining pause budget. `FocusSessionView.tsx:311` checks `status === 'expired'`, which the schema's CHECK (`schema.sql:52-53`) makes impossible.
- **Fix:** have `resume_study_session` return `jsonb_build_object('status','expired','xp_penalty', public.abandon_study_session(...))` and show it. Render `15:00 − (total_paused_seconds + now − paused_at)` in the paused overlay.

### C14 — Unhandled rejection / white-screen paths · **P2**
- `src/App.tsx:15-19`: `getSession().then(...)` has no `.catch`. A rejection leaves the app stuck on "Checking session..." forever. Fix: `.catch(() => setCheckingSession(false))`.
- `src/lib/supabase.ts:6-12`: throwing at module load on missing env produces a blank page in prod. Fix: acceptable for dev, but verify the Vercel/hosting env vars are set at build time (Vite inlines them).
- No React error boundary anywhere (`src/main.tsx:6-10`), so any render throw blanks the app. Fix: wrap `<App/>` in a 15-line class boundary with a "Reload" button.
- `Dashboard.tsx:377`: Cozy abandon renders "Cozy mode: 0 XP penalty. (-0 XP)". Fix: `lost ? … : penaltyNote`.

### C15 — RPC execute grants · **P2**
- **Where:** every `security definer` function (`schema.sql:140-620`) is executable by `PUBLIC` (including the `anon` key role) by default. All of them currently no-op or raise when `auth.uid()` is null, so this is not exploitable today, but it is fragile.
- **Fix:** `revoke execute on all functions in schema public from public, anon; grant execute on all functions in schema public to authenticated;`

### C16 — `getBuildingMeta` prototype-key bug (and the untracked test that catches it) · **P2**
- **Where:** `src/lib/village.ts:171` uses `buildingType in BUILDING_META`, so `'constructor'`/`'toString'` return a function instead of the meta object. `src/lib/stress.test.ts:386` (untracked, not run) asserts against this and will fail. `village_plots.building_type` has no CHECK constraint (`schema.sql:20`).
- **Fix:** `Object.hasOwn(BUILDING_META, buildingType)`. Add `check (building_type in ('empty','starter_hut','library','bakery','garden','observatory','fish_pond'))`.

---

## 2. Guest Mode Readiness (Supabase Anonymous Sign-Ins)

**Bottom line:** the DB side will not crash. The UI and account lifecycle will lose user data.

| ID | Sev | Finding | Location | Smallest fix |
|----|-----|---------|----------|--------------|
| G0 | ✅ | `handle_new_user()` **survives** `email = NULL`: `split_part(NULL,'@',1)` → `NULL`, and `profiles.username` is nullable (`schema.sql:7`). Cat and 6 plots insert normally. RLS policies target `authenticated`, which anonymous users hold, so all reads and RPCs work. | `schema.sql:103-129` | Make it explicit so a future `NOT NULL` on `username` doesn't break every guest signup: `coalesce(nullif(split_part(new.email,'@',1),''), 'Villager')`. |
| G1 | **P0** | **Sign Out = permanent data loss** for an anonymous user (no credentials to sign back in). | `Dashboard.tsx:507-519`, `:383-393` | If `session.user.is_anonymous`, replace the button with **"Save my village"** (email + password form → `supabase.auth.updateUser({ email, password })`), and gate sign-out behind a destructive confirm. |
| G2 | **P0** | No guest upgrade path: `AuthScreen` "Sign Up" calls `signUp()`, which creates a **new** `auth.users` row and orphans the guest's village. | `AuthScreen.tsx:35-38` | The upgrade must use `updateUser` (same `user.id`, so `Dashboard key={session.user.id}` at `App.tsx:47` does not remount). AuthScreen is only for fresh visitors. |
| G3 | P1 | No entry point: AuthScreen has only Sign In / Sign Up. | `AuthScreen.tsx:72-97` | Add "Continue as guest" → `supabase.auth.signInAnonymously({ options: { captchaToken } })`. |
| G4 | P1 | Abuse and bloat: every guest = 8 rows (1 profile + 1 cat + 6 plots). Bots can mint unlimited accounts. | trigger `schema.sql:108-126` | Enable Supabase Auth CAPTCHA (Turnstile/hCaptcha) for anonymous sign-ins, keep the default IP rate limit, and add a cron job: `delete from auth.users where is_anonymous and last_sign_in_at < now() - interval '30 days'` (cascades). |
| G5 | P1 | iOS storage split: Safari and the home-screen PWA have **separate** localStorage, so a guest who installs the PWA gets a *second* empty account. Safari ITP also evicts script storage after 7 days of no visits, which loses the guest session. | `supabase.ts:14` (default localStorage persistence) | Prompt "Save my village" (G1) right after the first completed session and before showing install instructions. |
| G6 | P2 | Header identity: `displayUsername` falls back correctly to `'Villager'` (`Dashboard.tsx:437-438`), but after a guest links an email the profile `username` stays `NULL` forever (the trigger is INSERT-only, and profiles have no UPDATE policy). | `schema.sql:131-133` | Add `after update of email on auth.users` trigger: `update public.profiles set username = coalesce(username, split_part(new.email,'@',1)) where id = new.id`. |
| G7 | P2 | No visual "Guest" indicator. | `Dashboard.tsx:454-456` | Show a "Guest · unsaved" chip when `session.user.is_anonymous`. |

---

## 3. Mobile & Safari Friction

### M1 — Screen Wake Lock gaps make Strict/Balanced hostile on iPhone · **P1**
- **Where:** `src/components/FocusSessionView.tsx:143-163` (failures swallowed silently), `:367-380`, `:424-447` (`visibilitychange` → hidden → 10s grace → fail/pause).
- **Failure modes:**
  1. Wake Lock is missing on iOS < 16.4 and non-functional in **home-screen PWAs before iOS 18.4**. With the default 30s Auto-Lock, the screen locks, the page goes hidden, and 10s later Strict abandons (−50% + streak reset) and Balanced pauses.
  2. Low Power Mode forces auto-lock regardless.
  3. When the OS revokes the lock, `sentinel.released` becomes true, but there is no `'release'` listener, so the lock isn't re-requested until the next visibility change.
- **Fix:**
  - (a) When `requestWakeLock` can't acquire a lock (no API or rejected), set a `wakeLockUnavailable` state and show a one-line warning on the timer: "Your screen may auto-lock. Keep it awake or use Cozy."
  - (b) `sentinel.addEventListener('release', () => { wakeLockRef.current = null })`.
  - (c) Optionally block Strict on devices without Wake Lock.

### M1b — Web Audio chime fails silently on iOS · **P2**
- **Where:** `src/lib/sound.ts:41, 88` (resumes only when `state === 'suspended'`), `Dashboard.tsx:296-300` (chime played from a non-gesture async callback).
- **Failure modes:**
  1. iOS puts the context in the non-standard **`'interrupted'`** state after a lock, call, or backgrounding. The code never resumes it, so the chime is silent.
  2. `resume()` outside a user gesture is often rejected on iOS.
  3. After a reload into a recovered session (`Dashboard.tsx:188`), the context was never unlocked by a gesture.
  4. The hardware silent switch mutes Web Audio by default.
- **Fix:**
  - `if (ctx.state !== 'running') void ctx.resume()`.
  - Call `unlockAudioContext()` from a one-time `pointerdown` listener in `FocusSessionView` (users tap to wake the screen).
  - On iOS 17+, set `(navigator as any).audioSession && (navigator.audioSession.type = 'playback')`.

### M2 — iOS auto-zoom on every form field (font-size < 16px) · **P1**
- **Where:** `AuthScreen.tsx:113, 134`; `Dashboard.tsx:624, 667, 709`; `DeadlinesPanel.tsx:143, 156` (`text-xs` = 12px); `VillageGrid.tsx:616`.
- **Fix:** swap `text-sm`/`text-xs` → `text-base sm:text-sm` on these 8 controls. One global rule also works: `@media (max-width:640px){input,select,textarea{font-size:16px}}` in `src/index.css`.

### M3 — Touch targets under 44×44px · **P1**
Approximate rendered heights (padding + line-height + 2px borders):

| Element | Location | ≈ Size |
|---------|----------|--------|
| Deadline "Reopen" checkbox | `DeadlinesPanel.tsx:275` | **16px** |
| Completed-deadline delete | `DeadlinesPanel.tsx:287` | **18px** |
| Deadline complete checkbox | `DeadlinesPanel.tsx:204` | **20px** |
| "Set Boss" chip | `DeadlinesPanel.tsx:232` | ~20px |
| Active-deadline delete | `DeadlinesPanel.tsx:249` | ~22px |
| Banner dismiss (X) | `Dashboard.tsx:542` | ~24px |
| "Move Here" | `VillageGrid.tsx:516` | ~26px |
| Duration presets | `Dashboard.tsx:636` | ~28px |
| Adopt button / modal close | `VillageGrid.tsx:205, 336, 568` | ~28px |
| Difficulty mode buttons | `Dashboard.tsx:742` | ~30px |
| Sign Out | `Dashboard.tsx:511` | ~30px |
| Retry Complete | `FocusSessionView.tsx:540` | ~30px |
| Sound toggle / Refresh | `Dashboard.tsx:486, 500` | ~32px |
| Auth Sign In/Up tabs | `AuthScreen.tsx:77, 89` | ~32px |
| Escape-modal buttons | `FocusSessionView.tsx:611, 645, 653` | ~34px |

- **Fix:** add Tailwind v4 `min-h-11 min-w-11` (44px) to icon buttons, and `min-h-11` to text buttons. For the tiny checkboxes, keep the visual 20px box but wrap it in a 44px hit area (`p-3 -m-3`).

### M4 — Countdown horizontal overflow · **P1**
- **Where:** `src/components/FocusSessionView.tsx:513` (`text-7xl` = 72px mono, ≈41px/char) inside `p-6` main (`:489`) + `p-8` card (`:490`).
- **Math:** at 360px the content box is ≈244px, but "120:00" needs ≈248px. At 320px (iPhone SE 1st gen) even "25:00" (≈207px) overflows the 204px box. This creates a page-level horizontal scroll.
- **Fix:** `text-[clamp(3rem,17vw,6rem)]` (replace `text-7xl sm:text-8xl`), or drop the card to `p-5` on mobile.

### M5 — Village grid blow-out from long cat names · **P1**
- **Where:** `src/components/VillageGrid.tsx:219` (`grid-cols-2`), `:231` (grid item lacks `min-w-0`), `:270-282` (name badge has no truncation). Names can be 24 unbroken chars (`schema.sql:578`).
- **Fix:** add `min-w-0` to the plot `<button>` className at `:231`, and `max-w-full truncate` to the badge `<span>` at `:272` (wrap the name text in `<span className="truncate">`).

### M6 — PWA manifest and icon gaps · **P1**
- `index.html:13`: `apple-touch-icon` → `/icon.svg`. **iOS does not support SVG touch icons**, so the home screen gets a blurry page screenshot. Fix: add `public/apple-touch-icon.png` (180×180, opaque background) and point the link at it.
- `public/manifest.json:9-16`: SVG-only icon. Add PNG `192x192` and `512x512` (`purpose: "any"`) plus a `512x512` `purpose: "maskable"` with safe-zone padding. Android launchers and the install sheet still rely on raster icons.
- `manifest.json`: add `"id": "/"`, `"scope": "/"`, `"orientation": "portrait"` (stable install identity; avoids rotated timer layouts).
- **P2:** there is no service worker, so the installed app shows the browser's offline error page. Add a minimal app-shell SW, or `vite-plugin-pwa` (already the standard for Vite) post-V1.

### M7 — Viewport and safe-area · **P2**
- `index.html:5` sets `viewport-fit=cover`, but **no** `env(safe-area-inset-*)` is used anywhere in `src/` (grep-verified). In landscape on notched iPhones, content sits under the notch. In standalone, the fixed cat (`FocusSessionView.tsx:560`, `bottom-6 right-6`) can collide with the home indicator.
- `min-h-screen` (100vh) on `App.tsx:36`, `Dashboard.tsx:398, 442`, `FocusSessionView.tsx:489`, `AuthScreen.tsx:58`: on iOS Safari, 100vh includes the hidden toolbar area, so the timer is off-center and pages scroll slightly. The modals' `max-h-[90vh]` (`VillageGrid.tsx:314, 548`) hide their bottom buttons behind the toolbar.
- **Fix:** `min-h-dvh` and `max-h-[90dvh]`. Add `pb-[max(1.5rem,env(safe-area-inset-bottom))]` to the fixed cat wrapper and `px-[max(1rem,env(safe-area-inset-left))]` to root `<main>`s.

---

## 4. Dead Code & Performance

### Timer tick re-render scope — **mostly fine**
- The 1-second display is driven by a **250ms** `setInterval` (`FocusSessionView.tsx:411`) whose state (`nowMs`, `:73`) is local to `FocusSessionView`. While a session is active, `Dashboard` returns early (`Dashboard.tsx:405-427`), so **no full-tree re-render occurs**. ✅

| ID | Sev | Finding | Location | Smallest fix |
|----|-----|---------|----------|--------------|
| P1 | P2 | 4 renders/sec where 1 is needed; the whole card plus the `CatSprite` SVG (~40 `<rect>`s) re-render each tick. `aria-live="polite"` on a per-second countdown spams screen readers. | `FocusSessionView.tsx:399, 512` | `setNowMs(prev => Math.ceil(...remaining/1000) === Math.ceil(prevRemaining/1000) ? prev : syncedNow)`, or wrap `CatSprite` in `memo`. Change to `aria-live="off"` with an `aria-label` that updates each minute. |
| P2 | P2 | Dashboard has **no** ticking clock: `syncedNowMs` (`:436`) freezes at the last render, so the Deadlines "Overdue" flags and Daily Progress "Today" go stale across midnight. Its `useMemo` (`DailyProgressCard.tsx:68-71`) is also defeated because `nowMs` is a new `Date.now()` on every render. | `Dashboard.tsx:436, 789, 799` | One `useState` + 60s `setInterval` in Dashboard for `nowMs`. |
| P3 | P2 | Duplicate query on every load: `refreshWorld` already fetches the last 20 sessions (`:143-148`), and `fetchActiveStudySession` (`:101-112`) queries the same table again in parallel (`:182`). | `Dashboard.tsx:179-183` | Derive `recovered = nextSessions.find(s => s.status === 'active' \|\| s.status === 'paused') ?? null` (at most one can exist once C3's index lands). |
| P4 | P2 | Every mutation triggers the full 5-query `refreshWorld`. Deadline toggles refetch profile, cats, plots, and sessions. `upgrade_village_plot`/`adopt_cat` already return `remaining_fish` and the new row (`schema.sql:512-518, 610-617`), but the client discards them. | `DeadlinesPanel.tsx:64, 85, 105`, `VillageGrid.tsx:106, 128, 149, 170` | Pass a scoped refresher (`refreshDeadlines`, `refreshVillage`), or patch state from the RPC payload. |
| P5 | P2 | Guaranteed-wasted round trips: `normalizeStudySession()` is called on RPC results that are never rows. `start` returns a uuid, `pause` returns void, `resume` returns text, so each always falls through to an extra `select`. | `Dashboard.tsx:256-268`, `FocusSessionView.tsx:239-249, 306-309` | Make `start`/`pause`/`resume` `returns public.study_sessions` (return the updated row) and use it directly. Or skip normalize and fetch once. |
| P6 | P2 | `handleDifficultyChange` refetches the profile after a void RPC. | `Dashboard.tsx:211-217` | `setProfile(p => p && { ...p, difficulty_mode: mode })`. |
| P7 | P2 | New inline `onRefresh`/`onNotice` closures every Dashboard render, so `VillageGrid`/`DeadlinesPanel` always re-render (no `memo` today, so this is low impact). | `Dashboard.tsx:563-572, 791-793` | Pass `refreshWorld` directly (its return value is ignored), and wrap the notice in `useCallback`. |
| D1 | P2 | Speculative key-probing for RPC payload shapes that the schema never returns: `XP_AWARD_KEYS`/`XP_PENALTY_KEYS` (RPCs return plain `integer`), `RESUME_STATUS_KEYS` (returns plain `text`), `difficulty_mode`/`difficulty` session fields (columns don't exist), the `status === 'expired'` branch (impossible per CHECK). | `FocusSessionView.tsx:45-61, 311`; `focusSession.ts:37-38, 160-166, 172-183, 224-226, 264-265` | Delete. Keep `typeof data === 'number'` / `=== 'expired'` checks. |
| D2 | P2 | Dead SQL: the first `complete_study_session` body is fully replaced by the Phase 4 version. | `schema.sql:259-323` | Delete (see C6). |
| D3 | P2 | Empty directory `src/types/` (the convention in AGENTS.md says the types live there; they actually live in `lib/`). | `src/types/` | Remove the directory, or move `Profile`/`StudySession`/`CatRow`/`VillagePlot` there. |
| D4 | P2 | Tests exist (`src/lib/*.test.ts`, using `node:test`) but `package.json` has no `test` script, so they never run in CI. `stress.test.ts` is untracked, and its line 386 assertion will fail against `village.ts:171` (C16). | `src/lib/*.test.ts` | Add `"test": "node --test --experimental-strip-types src/lib/*.test.ts"` and commit or fix `stress.test.ts`. |
| D5 | P2 | `SOUND_MUTED_STORAGE_KEY` and `isSameLocalDay` are exported but only used internally or in tests. | `sound.ts:1`, `dailyProgress.ts:16` | Harmless; leave. |

---

## 5. Skipped / Not Verified
- Did not run `npm run build`, `tsc`, or the tests (per instructions). C16/D4's failing-test claim comes from reading the code, not from running it.
- Did not read `tsconfig.json`, `vite.config.ts`, or `package.json` beyond the session snapshot. Did not inspect live Supabase grants, Auth settings (email confirmation, CAPTCHA, anonymous toggle), or whether prod matches `schema.sql`.
- Touch-target and overflow sizes are computed from Tailwind classes, not measured on devices. Confirm on a 360px Android and an iPhone SE before sign-off.
