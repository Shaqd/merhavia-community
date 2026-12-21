# Deploying to Cloudflare

Merging to `main` runs [.github/workflows/deploy.yml](../.github/workflows/deploy.yml):

1. The PR checks run again.
2. Every app's D1 migrations are applied, the hub's first.
3. Apps whose files changed are built and deployed. A change outside `apps/` (shared packages,
   dependencies, workflows) deploys every app, and docs-only changes deploy nothing.

To deploy without a merge, open **Actions → Deploy → Run workflow** and pick an app or `all`.

Until the one-time setup below is done, the workflow runs the checks and then skips the deploy,
with a notice saying why.

## Where the apps run

First deployed on 2026-12-21:

| App | Address |
|---|---|
| Hub | https://merhavia-hub.dahan-eldad.workers.dev |
| BBQ | https://merhavia-bbq.dahan-eldad.workers.dev |

Each app's `/api/health` lists the tables it can see. These addresses change when the
workers.dev subdomain changes, and move to the community's own domain once it is bought. The
apps link to each other through the list in `packages/auth/src/apps.ts`, so update it then too.

## One-time setup

Done on 2026-12-21. Kept here in case the account or the repo is ever set up again.

Use the personal Cloudflare account. Never use an employer's.

1. **Create the database.** Run `npx wrangler login` from the repo root. Then run
   `npx wrangler whoami` and check that it shows the personal account. Create the database:

   ```bash
   npx wrangler d1 create merhavia-community
   ```

   Copy the `database_id` it prints into **every** `apps/*/wrangler.jsonc`, replacing
   `00000000-0000-0000-0000-000000000000`. All apps share this one database. The id is not a
   secret, so it is committed.

   Done on 2026-12-21: the database is in Western Europe, and its id is in every app's
   `wrangler.jsonc`. Don't create it again; a new app copies that id.

2. **Create an API token.** In the Cloudflare dashboard:
   1. Go to My Profile → API Tokens → Create Token, and start from the **Edit Cloudflare Workers** template.
   2. Add the permission **Account → D1 → Edit**.
   3. Under Account Resources, include only this account. If it asks for Zone Resources, pick all
      zones from this account.
   4. Copy the token straight into the GitHub secret below. Cloudflare shows it only once.

3. **Add two GitHub secrets.** In the repo, go to Settings → Secrets and variables → Actions → New
   repository secret, and add:
   - `CLOUDFLARE_API_TOKEN`: the token from step 2
   - `CLOUDFLARE_ACCOUNT_ID`: shown under Account details on the dashboard's Workers & Pages
     overview

4. **Open Workers & Pages in the dashboard once.** The account needs a workers.dev subdomain before
   anything can deploy. Without one, the deploy jobs fail with "You need to register a workers.dev
   subdomain", because CI can't answer wrangler's prompt to create one. On this account,
   `dahan-eldad.workers.dev` appeared under Account details the first time the Workers & Pages
   overview was opened. The pencil next to it changes the name, and every app moves to the new one.

5. **Merge the PR that sets the database id, after steps 3 and 4.** The deploy then runs, and each
   app answers at `https://merhavia-<app>.<subdomain>.workers.dev`. A merge before the secrets exist
   only skips the deploy: run it by hand from the Actions tab afterwards.

   Check `https://merhavia-bbq.<subdomain>.workers.dev/api/health`. It should report both
   `hub_users` and `bbq_events`, which proves that two Workers with separate migration tracking
   share one database.

## App secrets

Secrets the apps read at runtime are Cloudflare secrets, set once with wrangler while signed in
to the personal account. Their values never go in the repo or in GitHub.

| App | Secret | What it does |
|---|---|---|
| hub | `AUTH_SECRET` | Keys the HMAC that sign-in codes are stored as |

Generate the value on your own machine and pipe it straight in, so nobody ever sees it:

```bash
openssl rand -base64 32 | npx wrangler secret put AUTH_SECRET --name merhavia-hub
```

Until it is set, the deployed hub answers sign-in codes and invite confirmations with
`not-configured`. One-time sign-in links don't need it. Changing it later only invalidates codes
already sent; sessions and links stay valid.

## The first admin

Nobody can invite the first admin, so a script makes them one and prints a one-time sign-in link,
which needs no email. Run it on your own machine, with wrangler signed in to the personal account:

```bash
npm run admin:create -- --remote --name "Your name" --phone 050-123-4567 --email you@example.com
```

The link works once, within 24 hours. Open it yourself: anyone who has it can sign in as you.

The same command is the way back in if every admin is locked out. If someone already has that
phone number, they become an active hub admin with the given name and email, and keep their other
app access. Without `--remote`, it writes to the local database instead.

After that, **Manage people** in the hub adds everyone else and makes their invite links. Accepting
an invite needs email, so until Resend is set up (M1), invites can be made but not accepted.

## Backups

Every night at 01:30 UTC the hub Worker backs up the whole database into the Workers KV namespace
`merhavia-backups` (created on 2026-12-21; its id is in `apps/hub/wrangler.jsonc`). Each backup is
a SQL file named for its day, such as `d1/2026-12-22.sql`, and expires by itself after 90 days. The
People page (`/admin`) shows when the last one ran, in red when it's over two days old.

**If backups stop**, open Workers & Pages → `merhavia-hub` → Logs and look at the scheduled runs.
"Exceeded CPU" means the database has outgrown the free plan's 10 ms per run (docs/DESIGN.md §11).

**To restore within the last 7 days**, D1 Time Travel puts the database back as it was at a
moment, in place. The command prints the bookmark to return to if you change your mind:

```bash
npx wrangler d1 time-travel restore merhavia-community --timestamp 2026-12-21T10:00:00Z
```

**To restore from a backup**, rebuild it into a new database, check it, then point every app's
`wrangler.jsonc` at its id and merge. Run these in `apps/hub`, and keep the file out of the repo:
it holds people's phone numbers and emails.

```bash
npx wrangler kv key list --binding BACKUPS --remote
```

```bash
npx wrangler kv key get d1/2026-12-21.sql --binding BACKUPS --remote > ~/merhavia-backup.sql
```

```bash
npx wrangler d1 create merhavia-community-restored --location weur
```

```bash
npx wrangler d1 execute merhavia-community-restored --remote --file ~/merhavia-backup.sql
```

**To try it locally**, with `npm run dev:hub` running, run the backup against the local database:

```bash
curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=30+1+*+*+*"
```

Then `npx wrangler kv key list --binding BACKUPS --local --persist-to ../../.wrangler/state`
in `apps/hub` lists it.

## When a deploy fails

- **"Deploy skipped: the CLOUDFLARE_API_TOKEN secret is not set yet"** is a notice, not a failure.
  Add the secret, then run **Actions → Deploy → Run workflow**.
- **"You need to register a workers.dev subdomain"**: do step 4, then **Re-run failed jobs** on that
  run. The migrations already applied are not applied again.
- **Anything else in a deploy job**: the migrations ran before it, so the database may already have
  the new tables while the old code still runs. New migrations only add tables and columns, so the
  old code keeps working; fix the cause and re-run.

## Migrations

- Each app keeps its own `migrations/` folder and its own tracking table (`hub_migrations`,
  `bbq_migrations`), set in its `wrangler.jsonc`.
- New migrations only add tables or columns. Renames and drops come in a later PR, once no deployed
  code uses the old shape (docs/DESIGN.md §10).
- The first deploy applied the `0001_*` files on 2026-12-21. Never edit an applied migration;
  change the schema only by adding a new file.

Apply one app's migrations by hand with `npm run db:migrate:remote -w apps/<app>`.
