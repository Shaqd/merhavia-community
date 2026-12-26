# Instructions for coding agents

Small web apps for one community: a sign-in hub and an Events app, on Cloudflare's free plan. One person owns
it, part-time, and merges every change.

## Read first
1. [docs/DESIGN.md](docs/DESIGN.md): what is being built and why, with every decision and its date. §13 is the
   order of work and §14 is what is still open.
2. [docs/SYSTEM.md](docs/SYSTEM.md): how the code works today, every table, API call and page, and where it still
   differs from the design.
3. [docs/DEPLOY.md](docs/DEPLOY.md): how it is deployed, set up and restored. [README.md](README.md): how to run it.

## Where the work stands (2026-12-27)
M0 and M1 are done. Of M2, steps 1 to 8 are done: event spaces, templates, the shared look, system admins, the
groundwork for the pages, events, Hebrew, and registration. **Next is step 9, payments** (DESIGN §13 and §6). Keep this section and
DESIGN §13 up to date in every PR that finishes a step.

## Commands
Node 24. Setup and the local sign-in are in the README.

```bash
npm run typecheck && npm run lint && npm run check:table-writes && npm test && npm run build
```

Run that before every PR: CI runs the same. The parts don't depend on each other, so they can run side by side.

## Rules that must hold
- **Each app writes only its own tables** (`hub_`, `events_`). Only the hub writes people and sessions. Every app may
  read `hub_` tables.
- **Never edit a migration that has been applied.** Add a new file. Migrations only add; a rename or a drop comes in a
  later PR, once no deployed code uses the old shape.
- **The four rules for new tables** in DESIGN §8.
- **Money is whole agorot** (₪70 = 7000). Moments are UTC text from `isoSeconds`. An event's day is a plain date in
  Israel.
- **The Worker decides who may do what,** on every request. Hiding something on the page is not enough, and something a
  person may not see answers as if it didn't exist.
- **Every write is a JSON request,** even an empty one (`{}`). That is what blocks forms on other sites.
- **Pages take colours and shared pieces from `packages/ui`,** and their words from the app's `src/shared/texts.ts`. Lint
  refuses a page's own. Layout uses start and end, never left and right, because the pages read from
  right to left.
- **Free plan:** 10 ms of CPU for each request, 50 database queries for each request, and no payment card on the
  account. Heavy work belongs in the browser.
- **No service, package or cost is added** without the owner's agreement.

## This repo is public
- Never commit a Paybox report, a database backup, a real person's name, phone number or email, or any key. Tests and
  examples use invented people.
- Don't describe a weakness that isn't fixed yet in the code, the docs or a PR.
- Secrets live only in Cloudflare and GitHub. Their names are in docs/DEPLOY.md. Never print or ask for a value.
- Everything here is personal. No employer's account, key, email or project is ever used.

## How the owner works
- **Commit and push only when asked.** Work on a branch, never on `main`. One commit for each PR, and small PRs.
- **Never merge a PR or turn on auto-merge.** Say it is ready. Merging to `main` deploys to the live site.
- **The owner does these themself:** buying anything, creating accounts, typing passwords and secrets.
- **Ask before** changing anything on the live site or database, and before starting many agents at once: say how many
  and roughly what they cost.
- **Don't reopen a decision in DESIGN.md quietly.** If one looks wrong, say why, say what would be lost, and let the
  owner choose. Then write the change into DESIGN.md with its date.
- **Write to the owner in plain English:** short, the outcome first, no jargon. Recommend one option.
- **The texts people see** are in Hebrew, with the words and rules of DESIGN §4. Show the owner every new one, with its
  English meaning.
- **Every bug fix or rule comes with a test that fails without it.** For access rules, test each role.
- **Check pages in a real browser** before calling them done: a phone size for members, a PC size for admins.
- **Simple, readable code** with explicit types. Comments say why, not what. Match the style around it, and don't
  reformat files with a tool the project doesn't use.
