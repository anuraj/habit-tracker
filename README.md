# Daymark - Habit Tracker

A responsive, local-first daily habit tracker built with React, TypeScript, Vite,
and IndexedDB. No accounts, backend, analytics, or external runtime requests.

## Features

- Create, edit, and permanently delete daily habits with categories and colors.
- Check in today, undo check-ins, or revisit past dates in history.
- Current and personal-best streaks computed from local calendar dates. A streak
  ending yesterday stays active until today is missed. Month/year boundaries,
  leap days, and daylight-saving changes do not use elapsed 24-hour arithmetic.
- A 35-day progress overview and seven-day check-in controls for each habit.
- Persistent device-local data and a precached offline app shell.
- Installable PWA, offline status, and an explicit prompt when an update is ready.
- A locally generated QR code to open the GitHub Pages app on another device,
  hidden in the installed app and after installation is detected.
- Opt-in daily reminders at local times, **only while the app is open**.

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

The QR code always points to `https://anuraj.github.io/habit-tracker/`, including
in local previews, and works offline without a third-party QR service. It opens
the app, not a copy of your device's habits. It is hidden in standalone mode
(including iOS home-screen launches), immediately after an `appinstalled` event,
and when a supported browser's `getInstalledRelatedApps()` API reports Daymark.
Some browsers cannot detect an already-installed app from a regular browser tab;
in those tabs the QR may remain visible. No permanent installed flag is stored,
so uninstalling does not leave a stale flag. Update the QR URL in `src/App.tsx`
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

Choose a **Daily reminder** time in a habit editor, then click **Enable reminders**
on the dashboard. Permission is requested only after that click. Denied or
unsupported permissions are explained in the UI. If permission is blocked,
change the site's notification setting in the browser. Some browsers (especially
iOS) require installing the PWA before notifications are supported.

Reminders are checked when enabled and approximately every 30 seconds while
Daymark is running. A due, incomplete habit may send a reminder later the same
day if the app was opened after its scheduled time. At most one delivery attempt
per habit and local date is claimed transactionally in IndexedDB, including
across tabs and reloads. Changing its time does not resend that day's reminder.
If the operating system suppresses delivery or a notification fails, the attempt
is not retried that day to avoid duplicates.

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
cloud backup. Existing check-ins retain their recorded local date when you travel
between timezones. Storage failures are shown rather than reported as successful
saves. Uninstalling a PWA may or may not clear its data, depending on the browser.
