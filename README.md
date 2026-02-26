# HOFMS (Ready-to-Test Setup)

## 1) Configure Environment

Create `.env.local` in the project root:

```env
HOFMS_PASSWORD=change-this-now
# Optional:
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

Open `http://localhost:3000`, then log in with `HOFMS_PASSWORD`.

## 4) Start Mobile App

In another terminal:

```bash
pnpm -C mobile start
```

Then in mobile app:
1. Go to `Settings`.
2. Set server URL (`http://10.0.2.2:3000/api` for Android emulator).
3. Enter password and tap `Login`.
4. Check server status.

## 5) What Is Persisted

Server logs and config persist to:

`./.data/hofms-store.json`

Shared files are stored in:

`./hofms-shared` (or `HOFMS_SHARED_FOLDER` if set)

## 6) Security Defaults Added

1. No default password fallback.
2. Login brute-force throttling (`429` with retry window).
3. Session validation required on protected endpoints.
4. Safer path containment checks for file operations.
