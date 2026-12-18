# HelpDesk Pro

An IT help desk web app where staff report and track issues, IT agents work the tickets, and requesters can **still report a problem when the connection is down**.

[![CI](https://github.com/YOUR-USERNAME/helpdesk-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR-USERNAME/helpdesk-pro/actions/workflows/ci.yml)

**Live demo:** https://YOUR-LIVE-URL.onrender.com
The free server sleeps after 15 minutes without visitors, so the first load can take about a minute. The demo only holds fictional data and is reset every night.

| | |
|---|---|
| ![Sign in](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| ![Ticket](docs/screenshots/ticket-detail.png) | ![Offline](docs/screenshots/offline.png) |

## Demo accounts

All accounts use the password `HelpDeskDemo1`.

| Role | Email | What it can do |
|---|---|---|
| Admin | `alex.morgan@example.test` | Everything an agent can, plus override the status workflow |
| IT Agent | `priya.shah@example.test` | See all tickets, change status, write repair logs |
| Requester | `sara.lopez@example.test` | Create tickets, see only their own |

## Features

- **Roles and access control.** Requesters only ever see their own tickets and never see internal notes. This is enforced in the API, not just hidden in the UI.
- **Status workflow.** `Open -> In Progress -> Pending / Resolved -> Closed`, or `Cancelled`. Every change is written to the ticket history with who did it.
- **Works offline.** Installable PWA. Tickets written without a connection are stored on the device and sent automatically when it is back, without ever creating duplicates.
- **Attachments in Dropbox.** Screenshots and documents are stored in the owner's Dropbox app folder and served through the API after an access check.
- **Dashboard** with live counts, quiet background refresh and a sign-in lock with a countdown.

## How it works

```mermaid
flowchart LR
  subgraph Browser
    UI[React app] --> SW[Service worker<br/>app shell cache]
    UI --> Q[(IndexedDB<br/>offline queue)]
  end
  UI -- "HTTPS + session cookie" --> API[Express API<br/>serves the built web app too]
  API --> DB[(PostgreSQL)]
  API -- "OAuth refresh token" --> DBX[Dropbox app folder]
```

### Offline tickets

```mermaid
sequenceDiagram
  participant U as User
  participant A as App
  participant Q as IndexedDB queue
  participant S as Server
  U->>A: Submit ticket (no connection)
  A->>S: POST /api/tickets (client_request_id)
  S--xA: network error
  A->>Q: store ticket + files
  A-->>U: "Saved on this device"
  Note over A,S: connection returns
  A->>S: POST /api/tickets (same client_request_id)
  S-->>A: 201, or 200 with the same ticket if it was already created
  A->>S: upload files to the new ticket
  A->>Q: remove entry
```

The browser gives every ticket a random id. The server stores it with a unique index, so a retry (for example after a lost reply) returns the first ticket instead of creating a copy.

## Security

| Topic | What is done |
|---|---|
| Passwords | bcrypt hashes; unknown emails take the same time as wrong passwords |
| Sessions | Signed JWT in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie; the user is re-checked in the database on every request |
| Brute force | Failed sign-ins are limited per IP; the page shows a countdown while locked |
| CSRF | `SameSite` cookie plus an `Origin` check on every state-changing request |
| Authorization | Role checks in middleware; tickets, history and files are filtered per user on the server |
| Uploads | Allow-list of types, the real file content is checked (not just the extension), 5 MB limit, random storage names, always served as a download |
| Database | The website uses a role that cannot delete rows or change the schema |
| Secrets | Only in environment variables; nothing sensitive is committed |
| Headers | `helmet` |

## Tech stack

React, Vite, Tailwind CSS, Node.js, Express, PostgreSQL, Dropbox API, Service Worker + IndexedDB. Hosted on Render (web) and Neon (database). Tests with the built-in Node test runner, CI and demo reset with GitHub Actions.

## Project structure

```
backend/
  server.js            app setup: security middleware, routes, serves the built web app
  config/              database pool, auth settings
  middleware/          sign-in and role checks
  routes/              auth, tickets, attachments, departments
  services/dropbox.js  Dropbox client
  lib/                 workflow rules, upload checks, validation (unit tested)
  scripts/             Dropbox set-up helpers, demo reset
  test/                unit and API tests
frontend/
  public/              service worker, manifest, icons
  src/auth/            sign-in state
  src/offline/         offline queue and sync
  src/components/      screens and widgets
database/
  schema.sql, seed.sql, migrations/, demo-accounts.sql
```

## Run it locally

You need Node.js 22+ and PostgreSQL 17+.

```bash
# 1. Database (psql)
createdb helpdesk_pro
psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/schema.sql
psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/seed.sql
psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/migrations/001_auth.sql
psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/migrations/002_attachments.sql
psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/migrations/003_offline_idempotency.sql
psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/demo-accounts.sql

# 2. Backend (copy backend/.env.example to backend/.env and fill it in)
cd backend && npm install && npm run dev

# 3. Frontend (copy frontend/.env.example to frontend/.env)
cd frontend && npm install && npm run dev
```

Open http://localhost:5173. Dropbox is optional: without `DROPBOX_*` values the upload buttons are switched off.

## Tests

```bash
cd backend
npm run test:unit   # no database needed
npm run test:api    # needs a throw-away database whose name contains "test"
```

The API tests start the real server and check, among other things, that requesters cannot reach other people's tickets, that the workflow cannot be skipped, that retried tickets are not duplicated and that the sign-in lock works. They refuse to run unless `DB_NAME` contains `test`.

## Deploy

`render.yaml` describes the web service for Render. Create the database on Neon, run `database/neon-setup.ps1`, then create a Render Blueprint from this repository and set `DATABASE_URL`. A scheduled GitHub Action (`reset-demo.yml`) puts the demo data back every night.

## Decisions and trade-offs

- **One server for API and web app.** One URL, no CORS in production, simple hosting.
- **Server-side sessions checks over long-lived tokens.** A disabled account loses access at once.
- **No API data in the service worker cache.** The app opens offline, but private data is never stored on a shared computer.
- **Dropbox through the API, not public links.** Every download passes an access check.
- **Sync runs while the app is open.** Background Sync is not used because Safari does not support it.

## Known limitations

- Offline use needs one earlier sign-in on that device; the sign-in itself needs the server.
- Waiting tickets are sent the next time the app is opened if it was closed while offline.
- Attachments are limited to 5 MB and a fixed list of types.

## License

MIT, see [LICENSE](LICENSE).
