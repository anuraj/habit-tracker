# Daymark - Habit Tracker

A responsive, local-first daily habit tracker built with React, TypeScript, Vite,
and IndexedDB. No accounts, backend, analytics, or external runtime requests.

## Features

- Create, edit, and permanently delete habits with categories and colors.
  Deletion requires confirmation inside the app.
- Schedule habits daily, on specific weekdays, or for a target number of days
  per Monday–Sunday week.
- Track quantity goals with a target and unit (glasses, minutes, pages, etc.),
  incremental controls, and editable amounts for past days.
- Pause habits indefinitely or until a resume date; archive and restore habits
  without losing check-ins, quantities, or previous settings.
- Weekly insights with consistency scores, four-week trends, most active day,
  strongest habit, and per-habit goal breakdowns.
- Check in today, undo check-ins, or revisit past dates in history.
- Successful check-ins show a brief in-app confirmation and play a short sound
  when the browser permits audio. Undoing a check-in does not play a sound.
- Current and personal-best streaks computed from local calendar dates. A streak
  ending yesterday stays active until today is missed. Month/year boundaries,
  leap days, and daylight-saving changes do not use elapsed 24-hour arithmetic.
- A 35-day progress overview and seven-day check-in controls for each habit.
- Persistent device-local data and a precached offline app shell.
- Installable PWA, offline status, and an explicit prompt when an update is ready.
- A bottom-right floating **+** button for creating habits from any view.
- A five-step first-use walkthrough. Use **Guide** in the top bar to replay it
  anytime; skipping, closing, or finishing saves the preference on this device.
- Appearance follows the system by default, with a single light/dark toggle.
  Manual choices are saved on this device and applied before the app renders.
- Opt-in daily reminders at local times, **only while the app is open**.
- A Settings page with backup/restore, daily reminder controls, and a saved
  check-in sound switch.

## Backup and restore

Open **Settings > Backup and restore** and choose **Export backup** to download a
versioned Daymark JSON file. It includes all habits, check-ins, quantities, rule
history, and pause/archive history. Keep the file private: backups are not
encrypted and are never uploaded by the app.

To restore, choose a Daymark backup file (up to 10 MB), review the habit count,
then select **Replace all habits**. Restoring replaces all current habits and
history, not merges them. An empty backup removes all habits. Export your current
data first; replacement cannot be undone without another backup. Invalid files
are rejected before any data changes, and replacement uses one atomic IndexedDB
transaction.

Appearance, sound preferences, browser notification permission, reminder opt-in,
and reminder delivery history stay on the current device and are not restored.
Restoring does not resend reminders already claimed that day.

## Schedules, goals, and lifecycle

Existing saved habits remain daily check-in habits. No storage reset or database
recreation is needed. New fields are optional and old records are interpreted
with the original defaults.

Use the habit editor's **Schedule** and **Goal type** controls. A quantity goal
counts as complete only when its recorded amount reaches the target. The check
button can also fill the target directly; undoing it resets that day's amount to
zero. Plus/minus controls adjust by one unit, and **Save amount** supports decimal
amounts. A weekly target counts distinct completed days, not total quantity across
days. Extra completed days are recorded, but the weekly consistency contribution
is capped at the target.

**Schedule and goal edits apply from today**, with date-versioned settings
preserving earlier days. Editing a quantity target can change today's completion
status without discarding its amount. Switching a completed check-in to a quantity
goal retains that completion by recording the new target as today's amount.

Daily and weekday streaks count consecutive scheduled check-ins, skipping rest
and inactive days. A pending check-in today doesn't break yesterday's streak.
Weekly streaks count successful Monday–Sunday weeks; an unfinished current week
doesn't break the previous streak until the week ends. Changing between weekly
and check-in schedules starts a new streak sequence in the new unit, while earlier
history is retained. Weeks with no active obligations are neutral. Weekly targets
are capped by available active days for midweek creation, pauses, and rule changes.

**Manage habits** contains active, paused, and archived filters. Pausing starts
today and resumes on the chosen date (that date is active), or when you press
**Resume**. Archiving is reversible with **Restore**. Inactive habits are hidden
from Today and receive no reminders, but historical records remain accessible.
Lifecycle changes use local dates, not intraday timestamps.

**Insights** shows a selectable calendar week. Daily/weekday schedules count only
elapsed scheduled days, including today; weekly goals use the planned target for
the full week. Current-week scores are progress, not a prediction of the final
result. Paused and archived days add no obligations. When a rule changes midweek,
the breakdown includes obligations from both old and new rules; weekly due status
and weekly streaks use the weekly rule's own quota. Empty weeks have no score.
The strongest habit ranks by completion percentage, then completed goals; most
active day counts recorded completed daily goals, including weekly habits.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite, including `/habit-tracker/`. Service workers are
generated for production, not the development server. To test the PWA:

```sh
npm test
npm run typecheck
npm run build
npm run preview
```

Open `http://127.0.0.1:4173/habit-tracker/`, wait for **Offline ready**, reload once
to ensure the service worker controls the page, then disconnect and reload.
The initial visit and installation require a connection. All assets, including
icons, are local. Browser support for installation differs; on iOS use Safari's
Share > Add to Home Screen.

Use the **sun or moon button** in the top bar to toggle light and dark mode.
Until you make a manual choice, appearance follows your system's theme changes.
Your choice is stored in localStorage and works offline; it is independent of
habit data.

Installation controls appear in the desktop sidebar or mobile footer, never in
the top bar. They are hidden in standalone mode (including iOS home-screen
launches), immediately after an `appinstalled` event, and when a supported
browser's `getInstalledRelatedApps()` API reports Daymark.
Some browsers cannot detect an already-installed app from a regular browser tab;
in those tabs installation controls may remain visible. No permanent installed
flag is stored, so uninstalling does not leave a stale flag. Update the site URL in `src/App.tsx`
and the related-app manifest entry in `vite.config.ts` if the hosting URL changes.

## GitHub Pages deployment

1. In this repository's **Settings > Pages**, select **GitHub Actions** as Source.
2. Put the app on `main`. The included workflow tests and builds it, then deploys
   the `dist` artifact. You can also manually run the workflow on `main`.
3. The expected site is <https://anuraj.github.io/habit-tracker/>.

Vite's base, the manifest start URL/scope, and service-worker registration are
configured for the `/habit-tracker/` project path. If you rename the repository
or use a custom domain, update `vite.config.ts` and the icon paths in `index.html`
consistently. This app uses no path-based client router.

## Reminders and browser limitations

Choose a **Reminder time** in a habit editor, then click **Enable reminders**
in **Settings > Notifications and sound**. Permission is requested only after that click. Denied or
unsupported permissions are explained in the UI. If permission is blocked,
change the site's notification setting in the browser. Some browsers (especially
iOS) require installing the PWA before notifications are supported.

Use **Check-in sound: On/Off** in Settings to control completion sounds.
The preference is saved on this device; visual confirmations remain enabled.

Reminders are checked when enabled and approximately every 30 seconds while
Daymark is running. Only scheduled, active, incomplete habits are due; met weekly
targets stop reminders, and partial quantity goals remain eligible. A due,
incomplete habit may send a reminder later the same
day if the app was opened after its scheduled time. At most one delivery attempt
per habit and local date is claimed transactionally in IndexedDB, including
across tabs and reloads. Changing its time does not resend that day's reminder.
If the operating system suppresses delivery or a notification fails, the attempt
is not retried that day to avoid duplicates.

Tap a reminder to open the corresponding habit and date. Where notification
actions are supported, **Dismiss** closes it and **Check in** opens Daymark and
marks the habit complete for today. Quantity goals are filled to their target,
just like the habit's check button. Already-completed habits stay complete;
expired reminders and habits that are no longer active or scheduled are not
checked in. Action buttons may be unavailable on some browsers or operating
systems; tapping the reminder still opens the app.

**There is no push server, background scheduling, or reliable delivery after
closing the app.** Browsers can suspend or throttle hidden tabs and mobile apps;
even open-app reminders are best-effort. A service worker displays notifications
where supported; it does not schedule them. Times follow the device's local clock
and timezone.

## Data and privacy

Habits and check-ins live in this browser's IndexedDB; reminder opt-in lives in
localStorage. Data is not sent anywhere and does not sync between devices,
browsers, or browser profiles. Clearing site data, private-browsing cleanup,
storage eviction, or deleting a habit can permanently remove data. There is no
cloud backup; use Settings to export a local backup. Existing check-ins retain their recorded local date when you travel
between timezones. Storage failures are shown rather than reported as successful
saves. Uninstalling a PWA may or may not clear its data, depending on the browser.
