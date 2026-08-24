# HOFMS (Ready-to-Test Setup)

## 1) Configure Environment

Create `.env.local` in the project root:

```env
# Optional:
# HOFMS_PASSWORD=change-this-now
# HOFMS_PORT=3000
# HOFMS_SHARED_FOLDER=D:\shared\hofms
# HOFMS_SESSION_TIMEOUT_MIN=60
```

## 2) Install Dependencies

```bash
pnpm install
pnpm -C mobile install
```

## 3) Start Web App

```bash
pnpm dev
```

Open `http://localhost:3000`.
No login is required by default.

## 4) Start Mobile App

In another terminal:

```bash
pnpm -C mobile start
```

Then in mobile app:
1. Go to `Settings`.
2. Set server URL (`http://10.0.2.2:3000/api` for Android emulator).
3. Tap `Connect and Continue`.
4. Check server status.

## 5) Quick Start (No Login Required)

1. Open web app at `http://localhost:3000` and start server from Dashboard if needed.
2. Open mobile app and keep default offline URL `http://127.0.0.1:3000/api` for on-device host mode.
3. For Android emulator reaching PC-hosted web backend, use `http://10.0.2.2:3000/api`.
4. Use built-in `Help` in web/mobile for first-run guidance.
5. Share host URL with clients and manage files.

## 6) What Is Persisted

Server logs and config persist to:

`./.data/hofms-store.json`

Shared files are stored in:

`./hofms-shared` (or `HOFMS_SHARED_FOLDER` if set)

## 7) Security Defaults Added

1. Public no-login mode by default (`public` token).
2. Login brute-force throttling (`429` with retry window).
3. Session validation required on protected endpoints.
4. Safer path containment checks for file operations.
