# SentinelSOC

SentinelSOC is an alert triage console for a Security Operations Center (SOC). An analyst sees the queue of security alerts ranked by severity, opens one to read its entities and the KQL query behind it, assigns it to themselves, and contains it by revoking sessions and isolating the host. Header cards track the numbers a SOC lead watches: critical alerts nobody has picked up, mean time to triage (MTTT), and containment against SLA.

It's a front-end portfolio project with a small, real back end: the alerts are simulated, but they come from a Postgres-backed API, every visitor gets a private sandbox to work in, and new alerts arrive while the page is open.

**Live demo:** [sentinelsoc-three.vercel.app](https://sentinelsoc-three.vercel.app)

![The SentinelSOC triage console: three KPI cards above a queue of six alerts, each with a severity badge, alert ID, title, MITRE ATT&CK tactic, affected asset and age](docs/screenshot-queue.png)

| Investigation drawer | On a phone |
| --- | --- |
| ![The investigation drawer for a critical token-replay alert, showing the principal user, source IP and target host, the KQL telemetry query, an activity timeline, and buttons to revoke sessions and isolate the host or assign the alert](docs/screenshot-drawer.png) | ![The console at phone width: KPI cards stacked, and each alert shown as a card with its severity, ID and age on the first line, then the title, tactic and asset](docs/screenshot-mobile.png) |

## Features

- **Triage queue** sorted by severity, then age, with MITRE ATT&CK tactics and affected assets. Rows are a six-column table on wide screens and stacked cards on narrow ones.
- **Investigation drawer** with the alert's entities (user, source IP and ASN, target host), its Defender XDR KQL query, and a timeline of everything that's happened to it.
- **Assign and contain.** Changes show instantly and are saved through the API; if the server rejects one, it's undone and you're told why.
- **Live KPIs** calculated from the data: critical unassigned, MTTT against the 7-day average, and alerts contained in the last 24 hours with the share that met their SLA.
- **New alerts arrive** about every 90 seconds while you watch, drawn from ten realistic templates (ransomware, MFA fatigue, PsExec on a domain controller, inbox forwarding rules and more). Screen readers announce them.
- **Reset demo** puts your sandbox back to the starting queue.
- **Keyboard and screen reader support** throughout, checked against WCAG 2.2 AA (see [Accessibility](#accessibility)).

## How the demo data works

- **Each visitor gets a private sandbox.** On your first visit, the API gives your browser a random ID in an HttpOnly cookie and copies the starting queue for you. What you assign or contain stays that way when you reload, and nobody else sees it. Sandboxes last 24 hours; old ones are deleted when new ones are made.
- **Everyone starts from the same view.** Alert times are set relative to your arrival, so the newest alert always reads "2m ago".
- **New alerts follow a fixed sequence for each sandbox**, so they're varied but repeatable. They stop at 20 open alerts.
- **The KPIs include a background workload.** The queue is a slice of a busier SOC, so each KPI starts from fixed baseline figures (for example, 39 alerts already contained today) and your sandbox's alerts and actions are added to them. The starting figures match the original design: 14 critical unassigned, MTTT 4m 18s, 39 contained, 100% SLA met. See [`shared/kpis.ts`](shared/kpis.ts).
- **Nothing is real.** Users, hosts, IP addresses and queries are made up, and the buttons don't touch any system.

## Built with

- [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/) and [Vite](https://vite.dev/)
- [Tailwind CSS v4](https://tailwindcss.com/), themed entirely from the design tokens, with container queries for the responsive queue
- [Lucide](https://lucide.dev/) icons, and Inter and JetBrains Mono from [Fontsource](https://fontsource.org/)
- A [Vercel function](https://vercel.com/docs/functions) for the API, with [Neon](https://neon.com/) serverless Postgres
- [Vitest](https://vitest.dev/), [Testing Library](https://testing-library.com/) and [PGlite](https://pglite.dev/) (Postgres running in-process) for tests

## Getting started

You need [Node.js](https://nodejs.org/) 22.18 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

**No database needed.** Without one, the API keeps sandboxes in memory, so everything works locally. A small Vite plugin in [`vite.config.ts`](vite.config.ts) serves the same API handler Vercel runs, so you don't need any Vercel tools.

### Using Postgres locally (optional)

1. Create a free database at [neon.com](https://neon.com/), or use the one Vercel creates for you (below).
2. Copy `.env.example` to `.env.local` and paste the connection string:

   ```
   DATABASE_URL=postgresql://…
   ```

3. Restart `npm run dev`. The API creates its tables on first use. http://localhost:5173/api/health should now say `"store": "postgres"`.

## Deploying to Vercel

1. Sign in at [vercel.com](https://vercel.com) with GitHub and choose **Add New → Project**.
2. Import this repository. Vercel detects Vite; keep the default build settings.
3. Deploy. The site works straight away, with sandboxes kept in memory.
4. To keep sandboxes in Postgres, open the project's **Storage** tab, add **Neon** (it has a free plan), and connect it to the project. When it asks for a **Custom Prefix**, change the suggested `STORAGE` to `DATABASE`, so Vercel creates `DATABASE_URL`, the variable the app reads.
5. Redeploy, then open `https://your-project.vercel.app/api/health`. It should say `"store": "postgres"`.

Every push to `main` then redeploys automatically, and pull requests get preview deployments.

> **Without a database on Vercel,** each server instance keeps its own sandboxes in memory, so a visitor's changes may occasionally reset. Adding Neon fixes this.

> **If the API can't be reached at all,** for example on a static host, the page runs the same API code in the browser with in-memory data instead of showing an error.

## API

All routes are handled by [`server/router.ts`](server/router.ts); [`vercel.json`](vercel.json) sends every `/api/*` request to the one function in [`api/index.ts`](api/index.ts).

| Route | What it does |
| --- | --- |
| `GET /api/alerts` | Your queue and KPIs. Adds any new alerts that have become due. |
| `GET /api/alerts/:id` | One alert with its activity timeline. |
| `PATCH /api/alerts/:id` | Change an alert. Send JSON: `{ "action": "assign" \| "unassign" \| "contain" }`. |
| `POST /api/reset` | Start your sandbox again. |
| `GET /api/health` | Which store is in use: `postgres` or `memory`. |

Requests are checked before anything reaches the database: alert IDs must look like `ALT-1234`, changes must be JSON (which also stops cross-site form posts), bodies are capped at 1 KB, and only the three actions are accepted. Every query is parameterised and scoped to your sandbox. Responses are never cached.

The tables are in [`db/schema.sql`](db/schema.sql): `sessions`, `alerts` (with entities as `jsonb`), and `alert_events` for the timeline.

## Accessibility

The console targets [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Each state (queue, drawer open, a contained alert, phone width) scans clean with [axe](https://github.com/dequelabs/axe-core).

- **Pointer and keyboard:** everything clickable shows a pointer cursor and a hover state; placeholders show a not-allowed cursor. Every row is a button. The drawer is a modal dialog: focus moves into it, the page behind it is `inert`, Esc closes it, and focus returns to the row you opened it from. A cyan focus ring shows on every control.
- **Screen readers:** severity badges read as "Critical severity" rather than "CRIT". New alerts and confirmations are announced through live regions that are always in the page. Contained alerts say "Contained" in text, not only by turning grey.
- **Contrast:** the muted text colour was changed from `#64748b` (3.96:1) to `#7a889e` (at least 4.94:1 on every background), and critical badge text was lightened so it passes on selected rows.
- **Reflow:** no horizontal scrolling down to 320px wide. The queue switches to cards based on its own width (a container query), not the window's.
- **Motion:** the drawer slides in with its sections arriving one after another, and slides out when closed; only `transform` and `opacity` animate. For people who ask for reduced motion, the drawer simply fades and everything else is still. Durations and easings are design tokens in `tokens.css`.

## Design tokens

The colours, fonts, radii and motion from the Figma design system are in [`src/styles/tokens.css`](src/styles/tokens.css) as a Tailwind `@theme`. Tailwind's default palette is cleared, so only these tokens can be used, and each one is both a utility class (`bg-surface`, `text-fg-muted`, `border-line`) and a CSS variable (`var(--color-surface)`).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server, with the API |
| `npm run build` | Type-check, then build for production into `dist/` |
| `npm run preview` | Serve the production build locally, with the API |
| `npm test` | Run the tests in watch mode |
| `npm run test:run` | Run the tests once |
| `npm run typecheck` | Type-check the app, the API and the shared code |
| `npm run lint` | Check the code with ESLint |

The tests cover the API's rules against both the in-memory store and real Postgres (PGlite), the router's checks, and the console end to end: loading, the drawer's focus handling, assigning, containing, rollback on errors, reset, and new alerts arriving.

## Project structure

```
api/index.ts                Vercel function: hands every /api request to the router
server/
  router.ts                 Routes, input checks and the session cookie
  service.ts                The demo's rules: sandboxes, new alerts, assign and contain
  store/                    Storage: Postgres (Neon) and in-memory, behind one interface
shared/
  alert.ts                  Types used by both the browser and the API
  seed.ts                   The starting queue
  simulator.ts              Templates for alerts that arrive later
  kpis.ts                   KPI calculations and baseline figures
src/
  api/                      Fetch client, and the in-browser API for when /api is missing
  hooks/                    useAlerts (polling, optimistic updates) and useNow
  components/               Layout, triage queue, KPI cards, drawer, toast
  styles/tokens.css         Design tokens as the Tailwind theme
db/schema.sql               The database schema
docs/                       Screenshots
```

## Possible next steps

- Filtering and search in the queue
- The Threat Intelligence and Settings workspaces from the left rail
- Real-time updates with server-sent events instead of polling every 15 seconds

## License

[MIT](LICENSE) © 2026 Tunji Akanbi
