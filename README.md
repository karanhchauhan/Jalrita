# Jalrita — Waterlogging Reporting

A civic-tech academic prototype for Mira-Bhayandar. Citizens can report waterlogging with location, severity and photos, and municipal staff can triage reports through a separate administrator interface.

## Preview

### Citizen reporting

![Jalrita citizen reporting interface](docs/screenshots/citizen.jpg)

### Administration

![Jalrita administrator sign-in](docs/screenshots/admin.jpg)

Screenshots from development builds of the citizen and administration interfaces.

## Project work

- Developed a citizen-facing reporting flow for waterlogging incidents with severity, location and photos.
- Built an administrative workflow for reviewing incident reports and tracking responses.
- Integrated a backend database layer with local SQLite and an optional hosted PostgreSQL configuration.
- Created an Android client and provided configuration for authentication and private photo storage.
- Added automated backend and application logic tests.

## Tech stack

| Layer | Tools |
| --- | --- |
| Web UI | React, TypeScript, Vite, Tailwind tooling |
| Maps | Leaflet |
| Backend | Node.js |
| Data | SQLite, PostgreSQL |
| Authentication | Google OAuth / Google Auth Library |
| Mobile | Android (Java) |
| Testing | Node.js test runner |
## Features

- Citizen and administrator views
- Map and GPS-assisted incident reporting
- Photo upload and incident tracking
- Role-based access and response history
- Local SQLite support and optional hosted PostgreSQL/private photo storage
- Android client source for a configured HTTPS backend

## Run locally

Requires Node.js 24+ and npm.

```powershell
Copy-Item .env.example .env
npm ci
npm run dev
```

Open the local server address. Add your own Google OAuth configuration and authorized staff email settings to `.env` for real sign-in. See the environment template for optional hosted database/storage setup. To verify the project, use `npm run build` and `npm test`.

## Structure

- `src/`: React/TypeScript client
- `server/`: Node server, database and photo/auth logic
- `android/`: Android client
- `tests/`: automated tests
- `vendor/`: bundled stylesheet and license notice

The code creates the local database schema at runtime. No saved incidents, personal photos, deployment secrets, Android signing files or APKs are included. Hosting/Android release require additional configuration and testing; this is not presented as an official municipal service.

