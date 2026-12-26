# merhavia-community

Small web apps for the Merhavia community, on one address (`merhavia.tomoni.co.il`) with one sign-in:

- **Events** (`/events`), only BBQs so far: registration, bring list, purchases, inventory, budget,
  Paybox reconciliation, history.
- **Football predictions** (later): prediction tournaments for World Cups and Euros.

`tomoni.co.il` itself is a landing page that says what is coming.

Mobile-first for participants. The UI is in English while it is built and tested, and in Hebrew,
right-to-left, before launch. Hosted on Cloudflare's free plan.

Status: sign-in, people and backups are done (M1). The event features are being built (M2): event spaces with
their guest lists, event templates, and events, so far. See [docs/DESIGN.md](docs/DESIGN.md) for the design,
[docs/SYSTEM.md](docs/SYSTEM.md) for how the code works today and [docs/DEPLOY.md](docs/DEPLOY.md) for deploying.

This is a personal project. It uses no company accounts, keys or cloud projects.

## Development

You need Node 24. No Cloudflare account is needed to work locally.

```bash
npm install                 # also generates each app's Worker types
npm run db:migrate:local    # creates the local database: hub tables, then events tables
npm run db:seed:local       # adds invented people to sign in as (apps/hub/dev/seed.sql)
npm run dev:hub             # http://localhost:5173
npm run dev:events          # http://localhost:5173/events, in a second terminal
npm run dev:landing         # http://localhost:5175, the landing page
```

Both apps are on `localhost:5173`, as they share one address in production: the hub's dev server
passes `/events` on to the Events app's own, on port 5174. So `/events` needs both running.

To sign in locally, use a seeded number such as `050-000-0001`. No email is sent: the code is
printed in the terminal running `npm run dev:hub`, under `[dev email]`.

`050-000-0001` is a system admin, with every permission in every app. Add someone under **Manage people**
(`/admin`) and open their invite link to try an invite; its confirmation code goes to the same terminal.
`npm run admin:create` (docs/DEPLOY.md) prints a one-time sign-in link without any code.

The Events app uses the hub's sign-in: its **Sign in** button goes to the hub and back.
As `050-000-0001`, create an event space at `/events`, add people to its guest list, create an event in it, and edit the
common templates. For a community admin's view, set someone's Events access to Admin on the People page.
`050-000-0002` is an Events member, who sees a space's open events once they are on its guest list. Take away
someone's Events access on the People page to see the app turn them away. Two pages exist in development only:
`/events/dev/look` shows every shared piece, and `/events/dev/paybox` opens a Paybox export in the browser.

All apps share one local database in `.wrangler/state/`, as they share one database in production.
When running two apps at once, start the second only after the first is up. If both start at the
same moment, one can fail with `SQLITE_BUSY`.

Before opening a PR, run what CI runs:

```bash
npm run typecheck && npm run lint && npm run check:table-writes && npm test && npm run build
```

## Layout

```
apps/hub/        sign-in and people: Worker (Hono) + React, migrations/ for hub_* tables
apps/events/     the Events app: Worker (Hono) + React, migrations/ for events_* tables
apps/landing/    the page at tomoni.co.il: one static HTML file in Hebrew
packages/auth/   what every app's Worker shares: session check, cookies, reading a request, the rules for
                 names and phone numbers
packages/ui/     what every app's pages share: colours, styles, header, page frame, fields, messages, formats
packages/paybox/ opens Paybox exports in the browser: decrypts the file and reads its rows
scripts/         repo checks, e.g. that each app writes only its own tables, and what the apps' scripts share
docs/            the design, how the system works today, and deploy notes
AGENTS.md        instructions for coding agents
```
