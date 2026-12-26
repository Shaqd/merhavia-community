# Merhavia community apps — design

Status: design agreed (2026-11-06). M0 foundations in progress (2026-11-07); see §13.
Owner: Eldad Dahan (personal project, GitHub `Shaqd`). No employer accounts, keys, cloud projects
or budgets are used anywhere in this repo.

## 1. Why

A barbecue gathering runs every ~3 months for 50–70 men out of a pool of under 100 people.
Today it is managed in Google Sheets and paid through Paybox:

- **Manual and error-prone.** The sheet is cleared before every event, and anyone can type any name into it.
- **No inventory.** Leftover drinks, disposables, oil, spices and cleaning supplies carry over, but
  nobody knows how much of the next budget goes to restocking, so the meat budget is a guess.
- **No history.** Meat per person, what ran out and what was left over are lost each time, so nothing is learned.
- **Paybox is awkward to work with.** It is mobile-only, has no API, and shows payers, not participants.

This repo hosts a small **sign-in hub** plus community apps on one address: the **Events app** first,
starting with two kinds of BBQ, then a **football predictions app** (major national-team
tournaments) later.

## 2. Constraints

| Constraint | Decision |
|---|---|
| Cost | Target ~$15–20/year; acceptable ceiling $100–200/year if something is clearly worth it |
| Upkeep | Volunteer project: no servers to patch, no databases that pause |
| Usage | Dozens of requests in the busy week before an event, near zero otherwise |
| Language | English UI while it is built and tested; Hebrew, right-to-left, before launch, since the people using it are Hebrew speakers (owner's choice, 2026-12-21). The landing page is already in Hebrew. Layout uses logical CSS properties (start/end), so the switch changes text, not layout. Data stays as entered: Hebrew names, and Paybox's Hebrew columns. Code identifiers in English |
| Devices | Participants on phones; admins mostly on a PC |
| Data | Internal only, nothing sensitive: names, phone numbers, emails, amounts |
| Access | Everyone who registers has a personal account. No guests, no free-text names. One account can register a couple or a family, as a number of people (§6) |

## 3. Architecture

```
 tomoni.co.il          merhavia.tomoni.co.il
      │               /           /events        /football (later)
      │               │              │               │
 ┌────▼─────┐   ┌─────▼────┐   ┌─────▼────┐    ┌─────▼────┐
 │ landing  │   │ hub      │   │ events   │    │ football │   separate Workers:
 │ (static  │   │ (sign-in,│   │          │    │          │   own code, own deploy,
 │  page)   │   │  people) │   │          │    │          │   own path
 └──────────┘   └─────┬────┘   └─────┬────┘    └─────┬────┘
                      └──────────────┼───────────────┘
                              ┌──────▼──────┐
                              │ one D1 DB   │   hub_*   events_*   football_*
                              └─────────────┘
                        KV: nightly backups · R2: receipt photos (later)
```

- **Hosting: Cloudflare, free plan.** Workers run the code, D1 (SQLite) holds the data, Workers KV
  holds the nightly backups, and R2 will hold files.
  Nothing sleeps, so there are no cold-start delays after idle months.
- **Domain: `tomoni.co.il`** (bought 2026-12-22). Tomoni (共に) is Japanese for "together".
  Cloudflare doesn't sell .il names, so it comes from an Israeli registrar and its nameservers point
  at Cloudflare, which serves the DNS for free. The workers.dev addresses are off.
- **Addresses: `<community>.tomoni.co.il/<app>`** (decided 2026-12-22). The name is generic, so the
  community goes in the address: `merhavia.tomoni.co.il`. An event is `/events/12`, whatever its type.
  - The hub holds the community's address as a Workers custom domain. Every other app has a route for
    its path there, and the more specific route wins.
  - **One community for now.** People, events and sessions don't record which community they belong
    to, so a second one can't simply share this database (§14).
- **Landing page: `tomoni.co.il`** (`apps/landing`). One static Hebrew page that says what is coming.
  It is temporary: at launch it should lead members to their community's address.
- **Runtime separation.** Each app is its own Worker on its own path. Deploying or breaking one
  app never touches another.
- **Data separation inside one database.**
  - Table prefixes (`hub_`, `events_`, `football_`) replace schemas, which SQLite doesn't have.
  - Each app has its own migrations folder and its own migrations-tracking table, via wrangler's
    per-binding `migrations_dir` / `migrations_table` settings. Both keys are documented. Cloudflare's
    docs don't cover two Workers sharing one database this way, so M0 proved it, locally and then
    on Cloudflare (2026-12-21).
  - Apps read `hub_` tables but write only their own. Only the hub writes people and sessions.
    A CI check enforces this.
  - An app's tables can be moved into their own database later if ever needed.
- **One deployable per app.** The Worker serves both the app's API and its built React files,
  the same pattern as a Spring JAR serving a React build.

### Alternatives considered (2026-11-06)

| Option | Cost per year | Why not |
|---|---|---|
| Vercel Hobby + Neon | $0 | Scheduled jobs run only once a day, so no live football polling. The database sleeps, slowing the first visit. Two vendors. |
| Railway | $60+ | Usage billing on top of the fee. Java's memory footprint makes several apps expensive. |
| Hetzner VPS | ~€70 | Upkeep: OS updates, HTTPS, backups and monitoring become our job |
| Free VM (Oracle, GCP e2-micro) | $0–36 | Same upkeep. Oracle can reclaim idle VMs. GCP charges for the IPv4. |
| Supabase free | $0 | Pauses after a week of inactivity. Pro is $25/month. |
| Render free | $0 | Services sleep, and the free database expires |

### Free-plan limits that shape the code (checked 2026-11-06)

- **Workers: 100,000 requests/day and 10 ms CPU per request.** Anything CPU-heavy runs in the
  browser instead: Paybox file decryption, football win-chance simulations.
- **Scheduled triggers: 5 per account, shared by all apps.** The hub's nightly backup uses one.
  GitHub Actions schedules suit other maintenance jobs, but in a public repo GitHub turns them off
  after 60 days without activity, so a job that must keep running belongs on a Worker cron.
- **Workers KV: 1 GB in all, 25 MiB per value, 1,000 writes a day.** No payment method needed,
  unlike R2.
- **D1: 500 MB per database, 10 databases, 7-day Time Travel (point-in-time restore).**
  Since 2026-09-01, queries fail for the rest of the day once the daily row read or write limit is
  hit. Use indexes; our volume is a tiny fraction of the limit.

## 4. Stack

| Layer | Choice |
|---|---|
| Frontend | React + TypeScript + Vite + Tailwind, logical CSS properties; `dir="ltr"` for now, `dir="rtl"` with Hebrew |
| Backend | TypeScript on Cloudflare Workers (not Node.js: request-scoped functions, `nodejs_compat` for common Node APIs) |
| Routing | Hono |
| Data access | Plain SQL in repository modules + schema validation of inputs. No heavy ORM |
| Layering | controller → service → repository, explicit types, nothing clever |
| Tests | Vitest running inside the Workers runtime (`@cloudflare/vitest-plugin`) |
| Local dev | Vite with Cloudflare's Vite plugin, which runs each Worker in the real Workers runtime. All apps share one local D1 copy. No cloud account needed |
| Language version | TypeScript 6.0. typescript-eslint does not support TypeScript 7 yet (checked 2026-11-07) |
| Paybox file reading | In the browser, `packages/paybox`: our own small readers for the Office container and the sheet XML, with audited `@noble/hashes` and `@noble/ciphers` for the crypto and `fflate` to unzip. Not SheetJS: its last npm release, 0.18.5, has two high-severity advisories and no fix on npm (checked 2026-12-21) |
| Email | Resend free plan: 3,000 emails/month, 100/day, 3 domains (checked 2026-12-22). One HTTP call, so no SDK |
| AI | Claude API on a personal Anthropic account. The key is a Cloudflare secret, never in the repo |

### How the pages look (decided 2026-12-23)
The graphic design comes later (§14). Until then, the pages are built so that it can change in one place,
`packages/ui`, without touching each page:

- **Colours have names for what they are for,** such as `panel`, `soft` and `ember`, in `theme.css`. Changing
  the seven values recolours every app. For now they are the landing page's colours.
- **Shared pieces carry the rest of the style:** titles, buttons, links, fields, boxes, labels and messages.
  A page adds only its own layout to them.
- **Lint refuses a page that uses a colour of its own,** so this stays true as pages are added.

## 5. Identity and sign-in (hub)

- **People live in the hub.**
  - `hub_users`: Hebrew display name, phone number (unique), email, status.
  - Phone numbers are Israeli mobile numbers only: `05X` and exactly 7 more digits, stored as
    `+9725XXXXXXXX`. A missing or extra digit is refused, since that person couldn't sign in and
    their Paybox payments wouldn't match. So are landlines and foreign numbers.
  - `hub_app_memberships`: one row per app per person, with a role (`member` | `admin`). A person
    registers once, and admins grant access app by app.
- **Sign-in is phone number → 6-digit code by email.**
  - The page shows a masked address: "we sent a code to el•••@gmail.com".
  - The code is typed into the page. No magic links: on phones, a link opens inside the mail app's
    own browser, so the session would land in the wrong place.
  - Codes are stored as HMAC hashes keyed by the `AUTH_SECRET` secret. A code expires after
    10 minutes and allows 5 guesses; only the newest code a person was sent counts.
  - Codes go only to known people: sign-in codes to a user's confirmed email, and email-confirmation
    codes only through a valid invite link. Limits: 5 codes per person per hour, and 90 a day for
    the whole app, below Resend's free 100. So the form can't be used to spam people.
- **Sessions last 1 year per device.**
  - The cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, with no `Domain`. So it belongs to
    `merhavia.tomoni.co.il` alone: every app there shares it, since each is a path on that address,
    and no other address under `tomoni.co.il` receives it.
  - Each app checks sessions directly in `hub_sessions`, with no call to the hub, through
    `packages/auth`. The cookie holds a random token; the table stores only its SHA-256.
  - Apps on one address can act as the signed-in person in each other's APIs, so only trusted apps
    are hosted there.
- **Apps send people to the hub to sign in.** An app's API refuses anyone signed out (401) or
  without access to that app (403), except its `/api/health`. A signed-out page shows a Sign in
  button to `/?next=<the app page's path>`, and the hub sends the person back once they are signed
  in. A button rather than an automatic redirect, so a cookie that fails to arrive can't cause a
  loop. The hub follows `next` only to a path of one of the apps in `packages/auth`'s list, on its own
  address, so it can't be used to send people to another site.
- **Onboarding works through admin invite links.**
  1. A system admin adds the person (name, phone and app access) on the hub's People page (`/admin`).
  2. The admin sends the invite link on WhatsApp: the page opens a message to the person's number.
  3. The person enters their email, confirms it with a code, and is signed in.

  An invite lasts 7 days, and a new one replaces the old.
- **Fallback.** An admin can create a one-time sign-in link when email fails. It works once,
  within 24 hours, and needs neither email nor `AUTH_SECRET`.
- **Links look like `/link#<token>`.** The token sits in the URL fragment, which browsers never
  send to the server, so it stays out of logs and link previews can't use it up. The page posts
  it. As with sessions, `hub_one_time_links` stores only the token's SHA-256, and only a person's
  newest link of each kind works.
- **System admins have every permission in every app** (decided 2026-12-23). They manage people and app
  access, and count as admins of each app, including later ones, without being given access to it. In the
  database that is the `admin` role in the hub, and `packages/auth` decides it for every app. Only the
  owner, for now.
- **The first system admin** comes from `npm run admin:create` (docs/DEPLOY.md), which also prints a
  sign-in link. It needs Cloudflare access, so the web can't reach it, and it is also the way back in if
  every system admin is locked out.
- **There is always a system admin.** They can't disable themselves or drop their own role. Disabling
  someone signs them out everywhere.
- **Email comes from `signin@tomoni.co.il`,** through Resend. When Resend refuses or doesn't answer,
  the person is told email isn't working and to ask an admin for a sign-in link, the unsent code
  stops working, and the reason goes to the hub's logs. Nothing receives mail at the domain, so
  replies bounce.
- **Deliverability.** SPF, DKIM and DMARC are set up on the domain (docs/DEPLOY.md), and the code
  screen says "check your spam folder".
- **No passwords,** so no password hashing and no CPU-limit concern.

## 6. Events app

An event has a type. The first two are both BBQs, and they work differently. Another kind of gathering
would be a new type here, not a new app. Football predictions work so differently that they are an app
of their own (§15).

### Event types (decided 2026-12-22)

| | Shared BBQ (`shared_bbq`) | Bring-your-own BBQ (`byo_bbq`), e.g. Independence Day |
|---|---|---|
| Food | The organizers buy it for the whole group | Each family brings its own |
| Organizers supply | Everything | The cooking tools |
| Payment, set for each event | Usually fixed or per person | Usually free |
| Food buy list and meat budget | Yes | No |

- **A type is a short definition in the code:** which parts of the app its events use, and which details
  of its own it has. An event's pages show only the parts its type uses. A new type made of existing
  parts needs no database change.
- **One registration per household, for every type** (decided 2026-12-22). One person registers for
  themselves, a couple or a family, and enters how many adults and children are coming. The others need
  no account, and their names aren't collected.
- **Only what every event has is a column:** space, type, title, date, location and status. No column
  exists for one type only.
- **Everything else that describes the event goes in a JSON column, `events_events.details`:** its price,
  and what only its type has, e.g. how many grills the organizers supply at a bring-your-own BBQ. The
  Worker checks the fields against the event's type before saving them. To use them, the code
  loads the event and reads them.
- **What people add to an event gets its own tables:** registrations, payments, items and purchases.
  An event has many of each, and people save them at the same time. Inside the event's JSON, two
  families registering at the same moment could overwrite each other.
- **No separate NoSQL database.** It would be one more service to run and back up, while people and
  payments stayed in D1, so the two could drift apart. Workers KV can't answer queries such as "who
  registered but hasn't paid", and its changes can take a minute or so to show everywhere.

The features below are described for the shared BBQ, which uses all of them.

### Price (decided 2026-12-22)
Each event sets its own price in its `details`, and it is one of two kinds:

| Kind | What a registration owes | Example | 2 adults + 3 children owe |
|---|---|---|---|
| Fixed | One amount, however many people come | ₪200 | ₪200 |
| Per person | Adults × adult price + children × child price | ₪70 per adult, ₪30 per child | ₪230 |

- **The child price can be zero,** so a family pays the same however many children come.
- **Registering:** the person enters how many adults and children are coming and sees the total before
  confirming. The numbers are needed at a fixed price too, for the meat estimate.
- **The amount owed is saved with the registration,** so changing the event's price later doesn't change
  it.
- **An event without a price is free.**

### Event spaces (decided 2026-12-22)
An event space is where one group's events live, e.g. "Adults BBQ" or "Independence Day". Spaces differ in
price, location, guest list and items to bring, so each keeps its own.

- **Everything about its events stays inside it:** the events, guest list, templates, Paybox group,
  inventory and history. Meat per person, leftovers, costs and the AI recommendations are taken only
  from its own events.
- **Its address is `/events/spaces/3`.** The app's main page, `/events`, lists the spaces a person can
  see. Only community admins create and rename spaces.
- **Its page shows the upcoming events, and a Past section** with the previous ones, each with its
  summary. Its admins see all of them; a member sees the past ones they registered for.
- **A space is not a type.** The type says how an event works; the space says whose event it is. Two
  spaces can share a type.
- **Every event belongs to a space.** A community admin can also create an event without picking one,
  and the app then creates a temporary space for it.
- **A temporary space works like any other,** with its own guest list, admins and templates. It is named
  after the event's title and date, e.g. "Farewell BBQ, 2027-06-10", and the pages show it as a single
  event.
- **It becomes a regular space** when a community admin renames it or a second event is added to it.
  Otherwise it moves to Past together with its event. It is never deleted, so the people who registered
  can still see the event.

### Past events (decided 2026-12-22)
The app's main page and each space's page have a Past section, so the main lists show only what is still
ahead.

- **An event is past** once it is closed or cancelled, or from the day after its date (Israel time),
  whichever comes first.
- **It moves there by itself.** The app works this out from the date and status each time it shows a
  list, so nothing is stored and no scheduled job is needed. An open event moved to a later date comes back.
- **Members can no longer register or sign up for items** once an event is past. They can still pay
  what they owe, unless it was cancelled.
- **Admins finish the event from there.** Until they close it, they can still record payments, purchases
  and the inventory count. The Past section marks the events that still need closing.
- **A regular space stays in the main list,** even when all its events are past.

### Who can see and do what (decided 2026-12-22)
Everyone is a signed-in member of the community, and sees only the spaces they belong to.

| Role | Covers | Can |
|---|---|---|
| System admin (§5) | Every app | Manage people and their access, edit the common templates, and everything below. Only the owner, for now |
| Community admin | Every space | Create and rename spaces, create an event without a space, appoint space admins, and everything below |
| Space admin | One space | Run its events, guest list, templates, Paybox import and inventory, see its history, and appoint event admins |
| Event admin, temporary | One event | Run that event: its settings, registrations, who has paid, items and purchases. Not the space's other events, history, templates or guest list |
| Member | One space | See its open events, register, choose what to bring, and see their own payment status |

- **Whoever registered for an event can always see it,** for as long as we have its record: after it is
  over, closed or cancelled, and even if they have left the space.
- **Each event sets what regular members can't see,** such as the total payments, the guest list, and
  purchases and costs. The common templates start with these hidden. A person's own registration and
  payment are always visible to them. The Worker leaves hidden details out of its answer, rather than
  the page hiding them.
- **The hub decides who can open the Events app; the Events app decides the rest.** A community admin is
  the hub's `admin` role for Events. They can't manage people. Space and event admins are in the app's own
  tables. An earlier app admin role, only for the common templates, became part of the system admin.
- **An event admin's access ends when the event is closed or cancelled.** They can't run the Paybox
  import, because the export covers the whole group's payments and not one event's.
- **Space admins build the guest list from people who already have access to the Events app.** Adding a
  new person to the community, and giving them that access, stays with system admins. The list shows
  names only, plus the last 4 digits of the phone when two people share a name.
- **Space admins can't change who the space's admins are,** themselves included. Only a community admin
  appoints or removes them.
- **Someone who loses access to the Events app stays on their guest lists,** marked as having no access, so
  nothing has to be rebuilt if they get it back.
- **The Worker checks the role on every request.** An event someone may not see answers as if it didn't
  exist.

### Templates (decided 2026-12-22)
A template is a full set of event settings. All three levels have the same settings, so a common template
can be used as it is, with nothing left to fill in but the date.

| Level | Edited by | Starts as |
|---|---|---|
| Common | System admins | Written for everyone, in several variations per type |
| Space | The space's admins | A copy of a common template, or of another one in the space. A space can have several and doesn't have to use them all |
| Event | The space's admins and the event's admin | A copy of one of its space's templates. These are the event's own settings |

- **Every copy is detached.** Changing a template never changes the copies made from it, and changing a
  copy never changes the template it came from.
- **Every copy remembers its origin:** which template it came from, and an unchanged snapshot of that
  template at that moment. "Reset to defaults" goes back to the snapshot, so a later change to the
  original doesn't slip in.
- **"Reset to defaults" only fills in the form.** Nothing changes until it is saved, so it can be checked
  or dropped first.
- **Templates are hidden, never deleted,** so an origin can always be looked up. A hidden common template
  can't be copied anymore.
- **A template has a name of its own,** apart from the event title it sets, to tell variations apart. Its
  type is chosen once and never changes.
- **Only those who manage a space see its templates,** at `/events/spaces/3/templates`. The common ones are
  at `/events/templates`, for system admins.
- **To use a common template the space doesn't have yet,** its admins copy it into the space first.

| Setting | Examples |
|---|---|
| Type | Shared BBQ, bring-your-own BBQ |
| Title and location | |
| Payment | Free, fixed or per person, with the amounts |
| Items | What to buy and what to bring, with quantities |
| Type-specific details | The number of grills |
| Hidden from members | Total payments, guest list, purchases and costs |

The date, status, guest list, registrations and admins aren't in a template: they belong to one event or
to the space. The first common templates: a shared BBQ with a price per person, a shared BBQ with a fixed
price, and a bring-your-own BBQ. A migration adds them, with the amounts from the table above (§6, Price)
as examples to change.

### Creating an event (decided 2026-12-22)
- **An admin picks the space, one of its templates, and the date.** Every other setting is filled in and
  can be changed for this event.
- **A community admin can leave the space empty.** They then pick a common template, and it is copied
  into the temporary space created for the event.
- **The payment is set on the same form, for every type:** free, fixed or per person, with the amounts.
  A bring-your-own BBQ starts as free. A free event shows no Paybox button or payment status.
- **Every event is created by hand.** The app never creates one by itself.

### Participants (phone-first)
- See their spaces' upcoming events, register for themselves, a couple or a family, and see their payment status.
- Look back at the events they registered for, in the Past section.
- Pay through a "Pay in Paybox" button that links to the group.
- Bring list: assign **only themselves** to items (e.g. one of 4 tables), and remove themselves.

### Admins (desktop-first)
- System admins: manage people and app access (the hub's People page), and edit the common templates.
- Community admins: create spaces and one-time events.
- Run events: create, open, close, cancel.
- Set the event's price and the budget, and manage the space's guest list and templates.
- Edit the default item catalog, and override items per event.
- Use the internal buy list: what's still needed, what was bought, cost against budget.
  Assign anyone to bring-list items.
- Record purchases with receipt photos, then track reimbursement.
- Run the Paybox import and the review list (section 7).
- Count inventory at the end of the event.
- Read and write notes, and generate the AI recommendations report.

### Items
- **Kind:** `buy` (admins purchase) or `bring` (participants sign up).
- **Lifetime:** `consumable` (used up at this event, mainly meat) or `durable` (carries over: unopened
  drinks, disposables, oil, spices, garbage bags, cleaning supplies).
- **Quantity:** fixed, or per person (e.g. grams of meat per person).
- **Durables also have** a target stock level and an estimated unit price.

### Inventory and budget engine
1. Budget = Σ over paid registrations of what each one owes.
2. Restocking cost = Σ over durables of max(0, target − on hand) × unit price.
3. Meat budget = budget − restocking cost − other consumables.
4. Suggested meat in kg = headcount (people in all registrations) × kg per person in the space's past
   events, checked against the meat budget.
5. Inventory changes are recorded as movements: purchase (+), used (−), end-of-event count (correction).

### History and learning
- **Events are closed, never wiped.** Kg per person, leftovers, shortages, cost per head and notes
  accumulate across the events of a space.
- **Notes** can be written during or after an event.
- **AI recommendations after an event.** One Claude API call over this event and the past events of
  its space, roughly $0.30 per run.
- **AI receipt reading.** A receipt photo becomes purchase lines (item, quantity, price, payer),
  a few cents each.

## 7. Paybox integration

Paybox (Israel, Discount Bank) has no public API. `docs.paybox.sh` is an unrelated product.
Paybox stays the way money moves; the app reconciles from the group's exported report.

### The export file (verified on a real export, 2026-11-06)
- **Format:** `.xlsx` with Office Agile encryption: AES-256, SHA-512, 100,000 spin rounds.
  Decrypted **in the admin's browser**, so the password and raw file never reach the server.
  Fallback: the admin saves it as CSV and uploads that.
- **Decryption cost (M0 spike, 2026-12-21):** about 0.1 s in a desktop browser on a Mac, almost
  all of it the 100,000 hash rounds. Not measured on a phone; admins import on a desktop. The file's
  HMAC is checked as well, so a damaged or altered file is reported. A real export's HMAC checks
  out (2026-12-21), so the importer can refuse a file whose HMAC doesn't.
- **Columns:** `שם`, `פלאפון`, `סוג`, `סכום`, `תאריך`, `הערות`, `שם אפשרות התשלום`,
  `שם תיאור אפשרות התשלום`, `שאלת מנהל`, `תשובת חבר`.
- **Row types:** `העברה לקבוצה` (money in) and `תשלום מהקבוצה` (money out). The app's own
  screen calls money-out "משיכה מהקבוצה", but the export uses `תשלום מהקבוצה`.

Quirks the importer must handle:
- **Amounts:** money in is text (`"650.00"`); money out is a negative integer.
- **Dates:** text, `YYYY-MM-DD HH:MM:SS`, exactly **1 hour later** than the Paybox app shows.
  All 8 winter rows compared matched this; summer rows are unverified.
- **Phones:** `972-5XXXXXXXX`.
- **Money-out rows:** the name is the recipient, but the phone is always the **group manager's**.
- **No transaction ID.**
- **Names are Paybox profile names** (often English) and are stable. The app's member list shows
  the viewer's phone-contact names instead, so screenshots of it are unreliable.

### Matching
1. **Identify the payer** of each money-in row: by phone alias, then by Paybox-name alias.
2. **Decide whose registration it covers** (we can always tell who paid for whom):
   - **No note, or a note naming the payer:** it covers the payer's. A note can be the payer's own name in Hebrew.
   - **The payer has a payer link** (a non-user who always pays for one user, e.g. a spouse):
     it covers that user's.
   - **A note naming someone else:** it goes to review, with a suggestion from names and nicknames.
3. **Saving answers:**
   - Phone and name aliases are saved only when the admin confirms the payer *is* the person.
   - Payer links are saved only when the payer is not an app user.
   - Nicknames from notes (e.g. "צ'אקי") are saved for the person they cover.
   - A user paying for others never gets an alias for those people.
4. **Re-imports.** The export is cumulative, so rows are matched to earlier imports by type, name,
   phone, amount and time within ±1 hour. The tolerance is in case Paybox fixes the offset.
5. **Payouts.** The recipient's name finds the user, and the amount is compared with that user's
   recorded purchases for the event, giving "reimbursed" or the difference.
6. **Balance.** The group balance is shown as of the last import.

### Review list (admin decides; decisions are saved)
Flagged rows:
- A phone or name not linked to any user
- A note naming someone other than the payer
- An amount different from what the registration owes (§6)
- A second payment for the same registration, e.g. when each half of a couple paid
- A payout that doesn't match the recipient's recorded purchases

From a flagged row, the admin can **create a user from the payment**. The form is prefilled with the
Paybox name and phone. When the payment was made on someone else's behalf, the admin types the
newcomer's phone instead.

### Onboarding from history
The current group admin exports the full report. The import then proposes one user per distinct
paying phone. The admin goes through the list once:
- writes Hebrew names,
- links non-participant payers to the person they pay for,
- confirms.

The same report can optionally fill in past events with approximate headcount and spend per head.
The report is imported, then deleted. **It is never committed.**

### Paybox group setup tip
The export carries a payment option and an admin question with the member's answer. If set up in
the group, they help the import: e.g. payment options that match the event's price,
or the question "for whom are you paying?".

## 8. Data model (first cut)

Hub:
- `hub_users`, `hub_app_memberships`, `hub_sessions`, `hub_login_codes`, `hub_one_time_links`
  (invite and sign-in links)

Events:
- **Spaces and roles:** `events_spaces` (name, Paybox group, whether it is temporary),
  `events_space_members` (person and role in a space: `member` | `admin`),
  `events_event_admins` (person and event). `events_app_admins` is no longer used; M2's third PR drops it
- **Templates:** `events_templates` (its space, or none for a common one; name, type and whether it is
  hidden; the settings as JSON; the template it came from and that template's snapshot)
- **Events and items:** `events_events` (with its space, a `type`, a JSON `details` column, and its
  template's id and snapshot, §6), `events_catalog_items`, `events_event_items` (copied from the
  template, one row each, since people sign up for them), `events_bring_assignments`. M1's
  `events_events` has no space, location, template or `cancelled` status; M2 adds them while it is
  still empty
- **Participation and money:** `events_registrations` (number of adults and children, and the
  amount owed; money is always in agorot: ₪70 = 7000),
  `events_purchases` (with an R2 receipt key)
- **Inventory, per space:** `events_inventory`, `events_inventory_movements`
- **Paybox:** `events_paybox_imports`, `events_paybox_transactions` (raw rows plus status),
  `events_payment_allocations` (transaction → user and event, decided by whom and when),
  `events_payer_aliases` (kind `phone` | `name` | `nickname`, relation `self` | `pays_for`)
- **Learning:** `events_notes`, `events_ai_reports`

## 9. Repo layout

```
apps/hub/        Worker + React, migrations/ (hub_ tables)
apps/events/     Worker + React, migrations/ (events_ tables)
apps/landing/    the page at tomoni.co.il: static HTML, no code and no tables
packages/auth/   what every app's Worker shares: session check, cookies, reading a request, the rules for
                 names and phone numbers
packages/ui/     what every app's pages share: colours, styles, header, links, calls to the app's API
packages/paybox/ opens Paybox exports in the browser: decrypts the file and reads its rows
scripts/         repo checks, e.g. the cross-app table-write check, and what the apps' own scripts share
docs/            this file, DEPLOY.md
.github/workflows/
```

The repo uses npm workspaces. The football app joins later as `apps/football/`.

## 10. CI/CD (GitHub Actions)

- **On every PR:** type check, lint, tests, the cross-app table-write check, and a build.
  GitHub Free can't make a private repo require green checks before merging (branch protection
  needs Pro), so the deploy re-runs the checks and a red `main` never deploys.
- **On merge to `main`:**
  1. The checks run again.
  2. D1 migrations are applied, the hub's first.
  3. Only apps whose files changed are deployed. A change outside `apps/` deploys every app.
- **Manual deploy button:** `workflow_dispatch`.
- **Optional:** a preview URL per PR.
- **Secrets:** a Cloudflare API token, scoped to Workers and D1, stored as a GitHub secret.
  App secrets (Resend, Anthropic) are Cloudflare secrets.
- **Migration rule (expand/contract):** add first; rename or drop in a later PR, once nothing uses
  the old shape.
- **Merging:** the owner merges PRs. Agents never merge.

## 11. Backups

1. **D1 Time Travel** undoes any mistake from the last 7 days.
2. **A nightly backup** of the whole database, every app's tables, kept 90 days.
   - A cron on the hub Worker (01:30 UTC) writes a SQL dump to the Workers KV namespace
     `merhavia-backups`, one key per day (`d1/2026-12-22.sql`), set to expire after 90 days.
   - KV rather than R2, because R2 needs a payment method on the account (decided 2026-12-21).
     A Worker cron rather than GitHub Actions, which turns schedules off in quiet public repos.
   - The dump rebuilds the database into an empty one with `wrangler d1 execute --file`
     (docs/DEPLOY.md). Tests restore one and compare every row.
   - The People page shows when the last backup ran, in red after two days, because a failed
     cron otherwise shows only in Cloudflare's logs.
   - **Limits.** The dump costs about 1 ms of CPU per 1,000 rows, and the free plan allows 10 ms
     per run, so it fits until the database reaches a few thousand rows. Each backup must stay
     under 25 MiB, and 90 of them under 1 GB. Past those, move to Workers Paid or to D1's own export.
3. **A periodic encrypted copy is kept outside Cloudflare,** in case the account itself is lost.
   Destination is still open.

Backups must be in place before any real people are imported.

## 12. Costs

| Item | Per year |
|---|---|
| Cloudflare Workers, D1, KV (free plan) | $0 |
| Domain (`tomoni.co.il`, Israeli registrar: ₪92 with VAT at LiveDNS, 2026-12-22) | ~$25–30 |
| Resend (free plan) | $0 |
| Claude API for app features (post-event report, receipts) | ~$5 |
| GitHub Actions (free minutes for private repos) | $0 |
| AI review on PRs | open; ~$10–25 if we add a Claude review step |
| **Total** | **~$30–35**, above the target because .co.il costs more than .com (+ PR review if chosen) |

Accounts the owner creates, all personal and never the employer's:
- An Israeli registrar: the domain
- Cloudflare: DNS, Workers, D1, KV, and R2 later
- Resend
- Anthropic API, for the AI features
- The GitHub repo under `Shaqd`

## 13. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | Foundations | Skeleton monorepo; CI and deploy to `*.workers.dev`; local dev works. Spike proves in-browser Paybox decryption, sends one email code (needs the domain and Resend), and runs two apps' migrations on one shared database |
| M1 | Hub + backups | Users, memberships, invites, email-code sign-in, sessions, the People page; nightly backup running |
| M2 | Events core | Event spaces with their roles and guest lists, templates at all three levels, events of both BBQ types, the Past section, catalog and event items, bring list with self-assign, registrations, buy list, purchases |
| M3 | Paybox | Browser import, matching, review list, create-user-from-payment, payouts vs purchases, onboarding from history |
| M4 | Inventory and budget | Durable stock, movements, budget engine, meat suggestion, event history views |
| M5 | AI | Post-event recommendations; receipt photo → purchase lines |

**M0 progress (2026-12-21):**
- **Done:** skeleton monorepo, CI, the deploy workflow and local dev.
- **First deploy (2026-12-21):** the hub and the BBQ app, since renamed Events, ran on
  `*.dahan-eldad.workers.dev`. M1 moves them to `merhavia.tomoni.co.il`.
- **Shared database, proven locally and on Cloudflare:** the hub's and the BBQ app's migrations landed
  in one database, each tracked in its own table. Both Workers saw the same rows: the deployed BBQ
  app's `/api/health` reported the hub's `hub_users` table and its own events table.
- **In-browser Paybox decryption, proven:** `packages/paybox` decrypts a file encrypted by an
  independent tool (msoffcrypto-tool) with Paybox's settings, byte for byte, in Node and in the
  browser. A real export opened on the dev-only page `/events/dev/paybox` (README.md), and its HMAC
  checked out.
- **One real email code, done:** on 2026-12-23 a code sent through Resend arrived and signed the
  first admin in on the deployed hub.

**M1, done on 2026-12-23,** in five PRs:
1. **Sign-in, done:** phone number → code by email → a session cookie, sign-out, and
   `packages/auth`. Locally the code is printed in the terminal.
2. **Invites and admin pages, done:** the People page (add, edit, disable, app access), invite
   links sent on WhatsApp, one-time sign-in links, and `npm run admin:create` for the first admin.
3. **The Events app requires sign-in, done:** its API checks the session and Events access through
   `packages/auth`, and its page sends signed-out people to the hub and back.
4. **Email and the domain, done:** codes go out through Resend, both apps moved to
   `merhavia.tomoni.co.il`, the BBQ app became the Events app, and `tomoni.co.il` has its landing page.
5. **The nightly backup, done:** to Workers KV rather than R2 (no payment method needed), with the
   last backup's time on the People page (§11).

**M2, planned as six PRs (2026-12-23).** Each builds on the one before:
1. **Event spaces, done:** creating and renaming spaces, their guest lists, and space admins.
2. **Templates, done:** common ones and each space's copies, with prices and "Reset to defaults". What is
   hidden from members joins the settings in PR 4, and items in PRs 5 and 6. Settings saved before that won't have the new fields, so from PR 4 on, reading them has
   to fill in the defaults. For what is hidden, the default is hidden.
3. **Events:** created from a template, with or without a space (temporary spaces), then opened, closed or
   cancelled. Event admins and the Past sections.
4. **Registration:** a household's adults and children, and what it owes. What each event hides from
   members.
5. **Items and the bring list,** with self-assign.
6. **The buy list and purchases.** Needs a decision on where receipt photos go (§14).

A column or table arrives with the PR that first uses it, so §8 runs ahead of the database until then.

## 14. Open decisions

- **AI review on PRs:** a Claude review step, a public repo with free tools, or none. Parked.
- **Off-Cloudflare backup destination.**
- **Whether to support more than one community.** Either every table gains a community, or each
  community gets its own copy of the Workers and the database, which needs no schema change. Event
  spaces make the first easier to add later: the Events app checks the space anyway, so mainly the
  spaces, people and roles would need a community.
- **Where receipt photos go,** before M2's sixth PR: R2 needs a payment method on the Cloudflare account
  (found 2026-12-21, when backups went to KV instead).
- **Whether to backfill past events** from the Paybox history report.
- **Cancellation rules** after paying (refunds through Paybox).
- **Hebrew names** for the hub and the apps.
- **The graphic design:** logo, icons and pictures. Later (owner's choice, 2026-12-23); §4 keeps it easy to add.
- **When and how the UI moves to Hebrew:** strings kept per app, or a translation library, which
  would suit an optional English version too. Until then, UI text is written in plain English in the components.

## 15. Football predictions app (later, not now)

The 2026 World Cup app (Java/Spring Boot + H2 + React, on a GCP VM) moves here for Euro 2028 and
becomes tournament-agnostic:

- **Moves onto the shared base.** Path `/football` on the community's address, tables `football_*`, hub sign-in
  with personal accounts, and predictions entered in the app instead of Excel.
- **Nations only.** National teams form a shared catalog keyed by FIFA code (Hebrew name, flag).
  Each tournament records which teams take part, their groups and their tiers.
- **Templates in three layers:**
  - **Format** (reusable): groups, stages, bracket slots, best-third tables, tiebreaker order.
  - **Scoring** (reusable, tweakable): tier matrix, exact-score multiplier, stage points.
  - **Edition** (per tournament): teams, players and fixtures, loaded from football-data.org.

  A new tournament is created by copying templates and then editing them.
- **Port to TypeScript, verified against Java.** The archived 2026 database must reproduce the final
  leaderboard exactly.
- **Free-plan workarounds.** The 50,000-run win-chance simulation moves to the browser, and the four
  polling jobs merge into one scheduled job (or use the $5/month plan during the tournament).
