# Merhavia community apps — design

Status: design agreed (2026-11-06), then reviewed as a whole and changed (2026-12-26). What is built and what
comes next: §13.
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
| Language | Hebrew, right-to-left, since step 7 of M2: members start using the pages at registration, and they are Hebrew speakers (owner's choice, 2026-12-26; it was "before launch"). The landing page is already in Hebrew. Each app's texts sit in one file (§4), and layout uses logical CSS properties (start/end), so the switch changes text, not layout. Data stays as entered: Hebrew names, and Paybox's Hebrew columns. Code identifiers in English |
| Devices | Participants on phones; admins mostly on a PC. The shopping list and the Paybox import work on a phone too |
| Data | Internal only, nothing sensitive: names, phone numbers, emails, amounts |
| Access | Everyone registered for an event is a known person with a phone number, on the space's guest list. No guests, no free-text names. An organizer can register someone who was added but never joined the site (2026-12-26). One registration can cover a couple or a family, as a number of people (§6) |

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
                        KV: nightly backups
```

- **Hosting: Cloudflare, free plan.** Workers run the code, D1 (SQLite) holds the data, and Workers KV
  holds the nightly backups, and receipt photos if they are added (§6).
  Nothing sleeps, so there are no cold-start delays after idle months.
- **Domain: `tomoni.co.il`** (bought 2026-12-22). Tomoni (共に) is Japanese for "together".
  Cloudflare doesn't sell .il names, so it comes from an Israeli registrar and its nameservers point
  at Cloudflare, which serves the DNS for free. The workers.dev addresses are off.
- **Addresses: `<community>.tomoni.co.il/<app>`** (decided 2026-12-22). The name is generic, so the
  community goes in the address: `merhavia.tomoni.co.il`. An event is `/events/12`, whatever its type.
  - The hub holds the community's address as a Workers custom domain. Every other app has a route for
    its path there, and the more specific route wins. The Events route also catches any address that
    starts with `/events`, so a later app's path must not begin with those letters.
  - **One community for now** (decided 2026-12-26). No table records a community, and nothing is built
    for a second one. If one becomes real, it gets its own address (`<name>.tomoni.co.il`) and shares the
    apps, the deploy and the database: each row then belongs to a community, the apps tell which from the
    address, and every query filters by it. Every table hangs off a space or a person (§8), so mainly
    people, access, sign-in and spaces would need one.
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
| Frontend | React + TypeScript + Vite + Tailwind, logical CSS properties, `dir="rtl"` |
| Texts | One file per app, no translation library. An English version isn't planned; one file leaves room for a library later (2026-12-26) |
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

**A baseline for the shared pieces** (decided 2026-12-26), done before the events part of M2 so that every later
page gets it:
- **Sizes:** controls 44 pixels high, a small button for actions inside lists, 16 pixel text on members' pages, and
  two page widths.
- **Fields** have a visible border, a background of their own, and room for a hint and an error.
- **Every control shows** when it is hovered, pressed or reached with the keyboard.
- **Asking and undoing:** one shared question for the few actions that can't be taken back (cancel, close or reopen an
  event, cancel a paid registration, remove an expense, start a new payment cycle), with buttons that say what they do.
  Everyday actions happen at once and show "Done. Undo".
- **One shared piece each** for loading, for a failure with "try again", and for an empty page that says what to do next.
- **One place writes money, dates and counts,** in Hebrew. The back arrow turns with the language.
- **A plus-and-minus control** for the numbers of adults and children.
- **Named colours** for danger, success and waiting, beside the seven.
- **One header on every page:** the way home, and the person's name with sign-out under it. The system admin's tools,
  such as the common templates, are there too. The browser tab's title follows the page.

Left for the graphic design: the colour values, the font, icons, logo, pictures and dark mode.

### The words people see (decided 2026-12-26)
The design and the code keep their own names. The pages say:

| In the design | Shown as | In English |
|---|---|---|
| Space | קבוצה | group |
| Space admin | מארגן/ת | organizer |
| Community admin | מארגן/ת של כל הקבוצות | organizer of all groups |
| System admin | מנהל/ת מערכת | system admin |
| Guest list of a space | חברי הקבוצה | the group's members |
| Guest list of an event | מי מגיע | who's coming |
| Hidden template | בארכיון | archived |
| Common templates | תבניות בסיס | starter templates |
| Closed event | סוכם | wrapped up |
| The hub | קהילת מרחביה on its header, החשבון שלי for its main page | Merhavia Community, my account |
| The Events app | אירועים | events |
| An app, in general | אזור | area |
| A fixed price for each registration | מחיר קבוע למשפחה | fixed price per family |

Three rules for every other text:
- Write to "you" in the plural (נרשמתם, מגיעים).
- One word for one thing, on every page.
- Members never see a word that names a part of the system, such as hub, space or template.

## 5. Identity and sign-in (hub)

- **People live in the hub.**
  - `hub_users`: Hebrew display name, phone number (unique), email, status.
  - Phone numbers are Israeli mobile numbers only: `05X` and exactly 7 more digits, stored as
    `+9725XXXXXXXX`. A missing or extra digit is refused, since that person couldn't sign in and
    their Paybox payments wouldn't match. So are landlines and foreign numbers.
  - `hub_app_memberships`: one row per app per person, with a role (`member` | `admin`). A person
    registers once, and admins grant access app by app. New people start with access to Events (2026-12-26).
  - **Many people can be added at once:** names and phone numbers, one on each line (2026-12-26).
- **Sign-in is phone number → 6-digit code by email.**
  - **The page never says whether a number is registered** (decided 2026-12-26; it used to show a masked email
    address). Every valid number gets the same answer, "If this number is registered, we sent a code to its email",
    and just as fast, because the page doesn't wait for the email to go out. It shows the number that was typed, and
    says to check it, check the spam folder, or ask whoever invited you.
  - **A wrong code has one answer too:** wrong or expired, without the tries left. Too many codes for one number gets
    the usual answer and no email. A number that isn't a valid Israeli mobile number is still refused as such.
  - The code is typed into the page. No magic links: on phones, a link opens inside the mail app's
    own browser, so the session would land in the wrong place.
  - Codes are stored as HMAC hashes keyed by the `AUTH_SECRET` secret. A code expires after
    10 minutes and allows 5 guesses; only the newest code a person was sent counts.
  - Codes go only to known people: sign-in codes to a user's confirmed email, and email-confirmation
    codes only through a valid invite link. Limits: 5 codes per person per hour, and 90 a day for
    the whole app, below Resend's free 100. So the form can't be used to spam people.
  - **Two more limits before launch** (2026-12-26): a daily one for each person, and a generous daily one for each
    network address, counted for unknown numbers too. Cloudflare's free bot check stays in reserve.
- **Sessions last 1 year per device.**
  - The cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, with no `Domain`. So it belongs to
    `merhavia.tomoni.co.il` alone: every app there shares it, since each is a path on that address,
    and no other address under `tomoni.co.il` receives it. Before launch it gets a neutral name with the
    `__Host-` prefix, which makes browsers enforce this (2026-12-26). That signs everyone out once.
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
- **With nowhere to go back to, a person with one app goes straight to it** (2026-12-26). The hub's home page stays as
  "my account".
- **Onboarding works through admin invite links.**
  1. A system admin adds the person (name, phone and app access) on the hub's People page (`/admin`).
  2. The admin sends the invite link on WhatsApp: the page opens a message to the person's number.
  3. The person enters their email, confirms it with a code, and is signed in.

  An invite lasts 7 days, and a new one replaces the old. The People page has a search, and marks invites that have
  run out. An invite can carry a destination, like `next`, so a person invited for an event lands on it after joining,
  and the message says what the invite is for (2026-12-26). With 90 codes a day for everyone, inviting the whole
  community takes a few days.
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
- **Email comes from `signin@tomoni.co.il`,** through Resend. When Resend refuses or doesn't answer, the
  unsent code stops working and the reason goes to the hub's logs. On an invite, the person is told email isn't
  working and to ask an admin for a sign-in link. The sign-in page has already answered by then, so it says so only
  when that is known beforehand and true for every number, e.g. when the day's codes are used up. Nothing receives mail
  at the domain, so replies bounce. The emails are in Hebrew, but the sender's name stays "Merhavia Community": Resend
  refuses some names, which would stop every sign-in, so try a Hebrew one before switching.
- **Deliverability.** SPF, DKIM and DMARC are set up on the domain (docs/DEPLOY.md), and the code
  screen says "check your spam folder".
- **No passwords,** so no password hashing and no CPU-limit concern.
- **"Change my email"** on the account page, confirmed by a code sent to the new address and counted in the same limits
  (2026-12-26). Someone locked out of their email first gets a one-time sign-in link.
- **Dead ends name someone to ask,** with a WhatsApp button, on pages a signed-in person sees (2026-12-26). The public
  sign-in page names nobody and shows no number.

### Privacy and protection (decided 2026-12-26, finished before real people are invited)
- **Browser protections.** Only the site's own files may load, the site can't be shown inside another site, and search
  engines are told not to index it. Set in a `_headers` file for the pages, and in the code for its own answers.
- **Removing a person who asks: blanked, not deleted.** The name becomes "Removed", the email is cleared, a marker
  takes the phone number's place, and the date is kept. They are signed out, and their app access, places in spaces,
  codes and links are deleted. Their registrations and money entries stay and show "a removed person", so every total
  still adds up. The number is then free to be invited again, as a new person.
- **A system admin does this with a script** at first. A button comes only if requests stop being rare. Showing people
  what is kept about them, and correcting it, is by hand too.
- **A short privacy notice,** linked where people give their email and from every page: what is kept, why, who can see
  it, that it is stored with companies abroad, who to ask to see, correct or remove it, and that a removal is complete
  within 90 days, when the last backup holding it expires.
- **A one-page description of what is stored,** in `docs/`, without personal data, read again once a year. It names what
  is kept abroad (the database in Western Europe, email through Resend, the encrypted copy at GitHub, later Claude) and
  the two places a name can sit outside the people table (§8). A removal doesn't search free-text notes.
- **Not legal advice.** Nobody has checked what Israeli privacy law asks of a project this small.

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
| Shopping list and meat budget | Yes | No |

- **A type is a short definition in the code:** which parts of the app its events use, and which details
  of its own it has. An event's pages show only the parts its type uses. A new type made of existing
  parts needs no database change.
- **One registration per household, for every type** (decided 2026-12-22). One person registers for
  themselves, a couple or a family, and enters how many adults and children are coming. The others need
  no account, and their names aren't collected.
- **Only what every event has is a column:** space, type, title, day, location and status, and since
  2026-12-26 also an optional start time, an optional "register by" date and a short "about" text. No
  column exists for one type only.
- **Everything else that describes the event goes in a JSON column, `events_events.details`:** its price,
  and what only its type has, e.g. how many grills the organizers supply at a bring-your-own BBQ. The
  Worker checks the fields against the event's type before saving them. To use them, the code
  loads the event and reads them.
- **What people add to an event gets its own tables:** registrations, payments, items and expenses.
  An event has many of each, and people save them at the same time. Inside the event's JSON, two
  families registering at the same moment could overwrite each other.
- **No separate NoSQL database.** It would be one more service to run and back up, while people and
  payments stayed in D1, so the two could drift apart. Workers KV can't answer queries such as "who
  registered but hasn't paid", and its changes can take a minute or so to show everywhere.

The features below are described for the shared BBQ, which uses all of them.

### Days and statuses (decided 2026-12-26)
- **An event's day is a plain date in Israel, with an optional time.** An event can have a day and no time
  yet. "Register by" is a date too, and registration closes at the end of that day in Israel.
- **Past and "registration closed" are worked out, never saved,** by comparing those dates with today's
  date in Israel. One function in the code answers "what day is it in Israel".
- **Statuses are checked by the app** and not fixed inside the table: draft, open, closed and cancelled.
  A new one then needs no table rebuild.

### Price (decided 2026-12-22)
Each event sets its own price in its `details`, and it is one of two kinds:

| Kind | What a registration owes | Example | 2 adults + 3 children owe |
|---|---|---|---|
| Fixed | One amount, however many people come | ₪200 | ₪200 |
| Per person | Adults × adult price + children × child price | ₪70 per adult, ₪30 per child | ₪230 |

- **The child price can be zero,** so a family pays the same however many children come.
- **Registering:** the person enters how many adults and children are coming and sees the total before
  confirming. The numbers are needed at a fixed price too, for the meat estimate.
- **The amount owed is saved with the registration, and so is the price it was made at.** Changing the
  event's price later changes neither. Someone who then changes their numbers still pays the prices they
  first registered at (2026-12-26).
- **An event without a price is free.**

### Event spaces (decided 2026-12-22, changed 2026-12-26)
An event space is where one group's events live, e.g. "Adults BBQ" or "Independence Day". Spaces differ in
price, location, guest list and items to bring, so each keeps its own. They keep events apart and hold the
settings above a single event. Members care only about the events, so a space is an organizer's tool.

- **Everything about its events stays inside it:** the events, guest list, templates, list of items,
  payments, inventory and history. Meat per person, leftovers, costs and the AI recommendations are taken
  only from its own events.
- **The app's main page, `/events`, lists upcoming events,** from all of a person's spaces, soonest first
  (2026-12-26; it was to list the spaces). Each shows its space as a small label, where the person stands
  ("You're coming (2 + 3) · Not paid") and one action. A link leads to the past events.
- **Organizers also see "Your spaces"** below the events. A space's address is `/events/spaces/3`.
- **Links shared on WhatsApp point to the event itself,** `/events/12`. Someone who has to sign in, or to
  accept an invite first, lands on it afterwards (§5).
- **A space's page shows the upcoming events, and a Past section** with the previous ones, each with its
  summary. Its admins see all of them; a member sees the past ones they registered for.
- **A space's settings page** is where its admins change its payment setting and Paybox link, and start a
  new payment cycle.
- **Only community admins create and rename spaces.**
- **A space is not a type.** The type says how an event works; the space says whose event it is. Two
  spaces can share a type.
- **Every event belongs to a space that already exists.** Temporary spaces, made for a single event, are
  put off (§13).

### Past events (decided 2026-12-22)
Past events have a place of their own, for the whole app and for each space, so the main lists show only
what is still ahead.

- **An event is past** once it is closed or cancelled, or from the day after its date (Israel time),
  whichever comes first.
- **It moves there by itself.** The app works this out from the date and status each time it shows a
  list, so nothing is stored and no scheduled job is needed. An open event moved to a later date comes back.
- **Members can no longer register or sign up for items** once an event is past. They can still pay
  what they owe, unless it was cancelled.
- **Admins finish the event from there.** Until they close it, they can still record payments, expenses
  and the inventory count. The Past section marks the events that still need closing.

### Who can see and do what (decided 2026-12-22, changed 2026-12-26)
Everyone is a signed-in member of the community, and sees only the spaces they belong to. There are four
levels for now. A temporary admin for a single event is put off (§13).

| Role | Covers | Can |
|---|---|---|
| System admin (§5) | Every app | Manage people and their access, edit the common templates, and everything below. Only the owner, for now |
| Community admin | Every space | Create and rename spaces, choose a new space's payment setting, appoint space admins, and everything below |
| Space admin | One space | Run its events, guest list, templates, list of items, payments, Paybox import and inventory; register, change or cancel for anyone on the guest list; change its payment setting and Paybox link; see its history, its log and its people's phone numbers |
| Member | One space | See its open events and who's coming, register, choose what to bring, and see their own payment status |

- **Whoever registered for an event can always see it,** for as long as we have its record: after it is
  over, closed or cancelled, and even if they have left the space.
- **Members see who's coming:** names, and the number of adults and children, unless an organizer hides it.
  **The money stays hidden** unless an organizer shows it: total payments and expenses. So each event has
  two switches, and the common templates start with who's coming shown and the money hidden (2026-12-26;
  there were three, all hidden). A person's own registration and payment are always visible to them. The
  Worker leaves hidden details out of its answer, rather than the page hiding them.
- **The hub decides who can open the Events app; the Events app decides the rest.** A community admin is
  the hub's `admin` role for Events. They can't manage people. Space admins are in the app's own
  tables. An earlier app admin role, only for the common templates, became part of the system admin.
- **Space admins build the guest list from people who already have access to the Events app.** Adding a
  new person to the community stays with system admins. A list can be filled quickly: "Add all", or "start
  with the people of another space", which offers only spaces the person manages (any, for a community
  admin).
- **Space admins see the phone numbers of the people in their own space** (2026-12-26), since they are the
  ones who call and remind them. People not in the space yet are listed by name only, plus the last 4
  digits of the phone when two share a name.
- **Space admins can't change who the space's admins are,** themselves included. Only a community admin
  appoints or removes them.
- **Someone who loses access to the Events app stays on their guest lists,** marked as having no access, so
  nothing has to be rebuilt if they get it back.
- **The Worker checks the role on every request.** An event someone may not see answers as if it didn't
  exist. One place in the code answers "may this person manage this event", and one test table lists every
  role against every action. That a system admin can do everything is written in `packages/auth` and again as SQL here,
  so a test compares the two.

### Templates (decided 2026-12-22, changed 2026-12-26)
A template is a full set of event settings. All three levels have the same settings, so a common template
can be used as it is, with nothing left to fill in but the date.

| Level | Edited by | Starts as |
|---|---|---|
| Common | System admins | Written for everyone, in several variations per type |
| Space | The space's admins | A copy of a common template, or of another one in the space. A space can have several and doesn't have to use them all |
| Event | The space's admins | A copy of a template, or of the space's last event. These are the event's own settings |

- **Every copy is detached.** Changing a template never changes the copies made from it, and changing a
  copy never changes the template it came from.
- **A space's template remembers its origin:** which template it came from, and an unchanged snapshot of
  that template at that moment. "Reset to defaults" goes back to the snapshot, so a later change to the
  original doesn't slip in.
- **"Reset to defaults" only fills in the form.** Nothing changes until it is saved, so it can be checked
  or dropped first.
- **An event remembers only what it started from.** It keeps no snapshot and has no "Reset to defaults"
  (2026-12-26).
- **Templates are hidden, never deleted,** so an origin can always be looked up. A hidden common template
  can't be copied anymore.
- **A template has a name of its own,** apart from the event title it sets, to tell variations apart. Its
  type is chosen once and never changes.
- **Only those who manage a space see its templates,** at `/events/spaces/3/templates`. The common ones are
  at `/events/templates`, for system admins, reached from the menu under their name.
- **Settings only ever gain fields.** One function fills in what an older template lacks: who's coming
  shown, the money hidden, no "about" text, no items.

| Setting | Examples |
|---|---|
| Type | Shared BBQ, bring-your-own BBQ |
| Title, location and "about" text | |
| Price | Free, fixed or per person, with the amounts |
| Items | What to buy and what to bring, with quantities |
| Type-specific details | The number of grills |
| What members see | Who's coming; the money |

The date, status, guest list, registrations and admins aren't in a template: they belong to one event or
to the space. The first common templates: a shared BBQ with a price per person, a shared BBQ with a fixed
price, and a bring-your-own BBQ. A migration adds them, with the amounts from the table above (§6, Price)
as examples to change.

### Creating an event (decided 2026-12-22, changed 2026-12-26)
- **An admin opens "New event" in a space and picks what to start from:** the space's last event, one of its
  templates, or a common template. Every setting is filled in and can be changed for this event.
- **"The last event"** is the space's most recent one that wasn't cancelled. It is the first choice once
  there is one. Its settings and items are copied, not its date, registrations or money.
- **Picking a common template copies it into the space** in the same step, so the space's admins can adapt
  it for next time.
- **The price is set on the same form, for every type:** free, fixed or per person, with the amounts.
  A bring-your-own BBQ starts as free. A free event shows no Paybox button or payment status.
- **Every event is created by hand.** The app never creates one by itself.

### Registration (decided 2026-12-26)
- **One registration for each person and event.** It is cancelled, never deleted, and registering again
  reopens it.
- **Until the "register by" date** a member can register, change their numbers and cancel. Without that
  date, until the end of the event's day. After it, only the space's admins can, and the page
  says registration closed and who to ask. The bring list stays open until the event.
- **An organizer can register anyone on the guest list,** including someone who was added but never joined
  the site. The registration shows who made it ("added by Noa"). If the person joins later, it is theirs
  like any other.
- **Someone who never joined** owes what any registration owes. They don't see the bring list, but an admin
  can put their name on an item.
- **No limit on places and no waiting list.** A single registration takes up to 30 adults and 30 children, against
  typing mistakes.
- **Whoever comes back after cancelling pays the price they first registered at** (2026-12-27), since it is the same
  registration, reopened.
- **Someone who left the space** can still change or cancel the registration they have, but not register again
  (2026-12-27).
- **A published event can't go back to a draft once someone registered** (2026-12-27): they would lose sight of it. It can
  be cancelled.

### Payments (decided 2026-12-26)
Paybox stays the way money moves (§7). The app keeps its own list of **money entries**, so cash works too,
and an event can run before the Paybox import exists.

**Where the money goes**
- **A pool is one Paybox group with its own link and its own money.** A space has one shared pool for all
  its events (the default), or a pool for each event. With a shared pool, a single event can still have its
  own.
- **A community admin chooses this when creating the space,** and the space's admins can change it later.
  The change applies to events created after it: an event remembers which pool it uses. A corrected Paybox
  link applies at once to every event that uses that pool.
- **The shared pool runs in cycles.** "Start a new cycle" makes the totals count from that moment. Earlier
  cycles stay in the history, and nothing is erased.
- **A space's total counts every entry in the space,** whichever pool it came through.

**What a person has paid**
- **"Paid" has one meaning:** the payments for a registration, less what was returned, are at least the
  amount owed. It is worked out from the entries and never saved. So there are three states (not paid, part
  paid, paid), and someone who paid too much is shown with the amount over. The budget uses the same meaning.
- **Paying someone back for an expense is another kind of entry,** and doesn't count here. Otherwise the
  person who bought the meat would show as "not paid".
- **After a part payment the member sees what is left:** "Paid ₪200 of ₪230. ₪30 to go."
- **A member can mark "I've paid".** It is a claim, not a payment: a date on the registration, with "Undo".
  An organizer confirms it, and that records the payment.
- **Money a person has in the space for no event** counts toward their registration by itself when exactly
  one fits, and the member sees it: "To pay ₪70 · Paid ₪30 (left from before)". Otherwise an organizer picks. The app
  never chooses between two events.
- **When that money is more than the event costs,** the event takes what it owes and the rest stays theirs. It also
  stays theirs when a new cycle starts, until it is used or returned.

**What organizers do**
- **Record a payment in one tap:** "Paid in cash" or "I saw it in Paybox".
- **Fix anything:** the admins of a space, and community admins, can add, cancel or change a payment, and move
  it to another person or event. On the page it is an edit. Underneath, the old entry stays, marked as
  replaced. A cancelled one stays in the organizer's list, shown as cancelled.
- **Change what someone owes,** with a note ("organizer, doesn't pay", "cancelled late, owes half"). If the person
  then changes their numbers, the amount set by hand stays, and the organizer sees that the numbers changed.
- **Return money after a cancellation.** The registration stays with its money and shows "paid ₪230, to
  return". The organizer returns it in Paybox by hand and records that as an entry of its own. Whether a
  late cancellation gets its money back is their call.
- **When a whole event is cancelled, nobody owes anything for it.** What people paid shows as "to return", and an
  organizer returns it or moves it to another event.
- **Everything is in a log that is never changed:** who, when, what, the value before and after, and an
  optional note. What the app did by itself is there too, marked as such.

**The pages in the first version**
- **A person's row in the organizer's list opens that person for that event:** their numbers, what they owe,
  and each payment with Change, Cancel and Move.
- **A log page for each space,** newest first, narrowed to one event or one person. Read only.
- **A "Money" box on the space's page,** for its admins: the total in this cycle, and the people holding money
  for no event.
- **A full money page waits for the Paybox import:** every balance, the cycles side by side, and a comparison
  with Paybox's own total.

### Sharing and reminders (decided 2026-12-26)
- **The app sends nothing by itself.** It writes a WhatsApp message, and an organizer sends it.
- **"Share"** posts the event's link to a chat.
- **"Remind"** opens WhatsApp to one person who hasn't registered or hasn't paid, or who was registered by
  an organizer. The message has the event's link only if the person can use it: they have joined, and registration is
  open. Otherwise it asks them to write back.
- **"Add to my calendar"** on the event page. An event has no end time, so it takes three hours there, or the whole day
  while it has no time.

### Participants (phone-first)
- See the upcoming events of all their spaces, register for themselves, a couple or a family, and see their
  payment status.
- See an event's day and time, its "about" text, who's coming, and until when they can change their numbers.
- Look back at the events they registered for, in the Past section.
- Pay through a "Pay in Paybox" button that links to the event's pool, and mark "I've paid".
- Bring list: assign **only themselves** to items (e.g. one of 4 tables), and remove themselves.

### Admins (mostly on a PC)
- System admins: manage people and app access (the hub's People page), and edit the common templates.
- Community admins: create spaces and appoint their admins.
- Run events: create, open, close, cancel.
- Set the event's price and the budget, and manage the space's guest list, templates and list of items.
- Register, change or cancel for someone, with a "Not registered" filter that has "Register" beside each name.
- Record and fix payments, and send reminders.
- Assign anyone to bring-list items.
- Use the shopping list and record expenses.
- Run the Paybox import and the review list (section 7).
- Count inventory at the end of the event.
- Read and write notes, and generate the AI recommendations report.

### Items (decided 2026-12-22, changed 2026-12-26)
- **Each space keeps one list of items,** which its admins edit. An item has a permanent number, so renaming
  it doesn't split its history, and a name that is unique in the space. It is retired, never deleted.
- **Lifetime:** `consumable` (used up at this event, mainly meat) or `durable` (carries over: unopened
  drinks, disposables, oil, spices, garbage bags, cleaning supplies).
- **Durables also have** a target stock level and an estimated unit price.
- **Templates and events point to an item and add their own part:** whether it is bought or brought this
  time (`buy` or `bring`), and the quantity, fixed or per person (e.g. grams of meat per person).
- **A common template belongs to no space, so its items go by name.** When it is copied into a space, each is
  matched by name to the space's list, or added to it.
- **The last place on a bring-list item is taken in one database statement** that counts as it saves, so two
  phones can't both get it.

### Shopping list and expenses (decided 2026-12-26)
- **The shopping list is a checklist,** made to be used on a phone in the shop: item, quantity, bought or not.
- **Expenses are a separate list, one line for each receipt:** who paid, how much, what for, the date, and
  whether they were paid back. The page shows the total spent against the money collected.
- **Which receipt paid for which item** waits for the inventory (M4). Until then the app shows the total
  spent, not what each item cost.
- **No receipt photos in the first version.** When they are added, they go to Workers KV, in a store of their
  own (no card needed), shrunk in the browser to a few hundred KB. Only people allowed to see the expense
  can open one, and it is deleted 12 months after its event closes. The expense then notes that its photo was
  removed.

### Inventory and budget engine
1. Budget = Σ over paid registrations of what each one owes.
2. Restocking cost = Σ over durables of max(0, target − on hand) × unit price.
3. Meat budget = budget − restocking cost − other consumables.
4. Suggested meat in kg = headcount (people in all registrations that weren't cancelled) × kg per person in
   the space's past events, checked against the meat budget.
5. Inventory changes are recorded as movements: purchase (+), used (−), end-of-event count (correction).

### History and learning
- **Events are closed, never wiped.** Kg per person, leftovers, shortages, cost per head and notes
  accumulate across the events of a space.
- **Notes** can be written during or after an event.
- **AI recommendations after an event.** One Claude API call over this event and the past events of
  its space, roughly $0.30 per run.
- **AI receipt reading,** once there are receipt photos. A photo becomes expense lines (item, quantity,
  price, payer), a few cents each.

## 7. Paybox integration

Paybox (Israel, Discount Bank) has no public API. `docs.paybox.sh` is an unrelated product.
Paybox stays the way money moves; the app reconciles its own money entries (§6) with the group's exported report.

### The export file (verified on a real export, 2026-11-06)
- **Format:** `.xlsx` with Office Agile encryption: AES-256, SHA-512, 100,000 spin rounds.
  Decrypted **in the admin's browser**, so the password and raw file never reach the server.
  Fallback: the admin saves it as CSV and uploads that.
- **Decryption cost (M0 spike, 2026-12-21):** about 0.1 s in a desktop browser on a Mac, almost
  all of it the 100,000 hash rounds. Not measured on a phone yet, and the import has to
  work there too. The file's HMAC is checked as well, so a damaged or altered file is reported. A real export's HMAC checks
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

### What the import does (decided 2026-12-26)
The first real event runs before the import exists, with payments recorded by hand (§6). The import is built
after it, and does two things: it brings a space's history in once, and after that it adds only what is new.

- **An import belongs to one pool** (§6): the space's shared one, or an event's own. It is started from the
  space or from the event, and each stored row remembers which. One export can cover several events.
- **Two layers, kept apart.** What Paybox says: the file's rows, stored as exported and never converted. What
  was decided: the money entries, each saying who it is for and which event.
- **Every import shows a preview before anything is saved:** new rows, rows already held, and rows missing from
  the file.
- **Its pages work on a phone too,** because the export starts in the Paybox app.

### The first import: a space's history
It is offered when a space is created, and once for a space created before the import existed.

- **The history is a record only.** It counts toward nobody's balance and toward no event, and every person
  starts at zero. Past events are not rebuilt from it.
- **The pool's first cycle starts with Paybox's balance,** worked out from the file. The admin compares it with
  Paybox before saving.
- **For a space already in use, the history ends on the day the space was created in the app.** The admin can
  move that date in the preview. Rows after it are new payments.
- **An admin can point a recent payment at an event by hand.**
- **People.** The import proposes the people it finds, with their Paybox names and phones, and who pays for
  whom. A system admin adds them in the hub, with the Hebrew names: only the hub writes people (§3).
- **Payers who never join.** Thirty days after a space's first import, history rows whose payer wasn't linked to
  anyone lose the name and the phone. The amounts and dates stay.
- **The file** is opened in the admin's browser and isn't kept. **It is never committed.**

### After that: adding only what is new
The file is always the whole report, so the app compares it with the rows it holds for that pool.

- **New rows** become money entries or go to the review list. Rows it already has are left alone, with every fix
  made since.
- **Alike rows are counted, never merged.** Each row is stored with a fingerprint of its fields and of its place
  among alike rows (first, second, third), and the table refuses a fingerprint it already has. So importing the
  same file twice changes nothing, and a second identical payment is not lost. The fingerprint is made with a
  secret that isn't in the database, so a row's name and phone can be blanked without it coming back as new.
- **A payment already recorded by hand as seen in Paybox is paired with its row,** not counted twice.
- **A check after every import:** Paybox's total for the pool against ours, and the rows behind any difference.
  Rows missing from the file are shown, not removed.
- **A file that shares no row with what is held is stopped with a question:** wrong group, or was Paybox reset?
  "Reset" starts a new cycle. What a reset does to Paybox's report is unverified; the import works either way.
- **Not built for now** (owner's choice): "start over from the file", and undoing a whole import (§14).

### Matching
1. **Identify the payer** of each money-in row: by phone alias, then by Paybox-name alias.
2. **Decide whose registration it covers** (we can always tell who paid for whom):
   - **No note, or a note naming the payer:** it covers the payer's. A note can be the payer's own name in Hebrew.
   - **The payer has a payer link** (a non-user who always pays for one user, e.g. a spouse):
     it covers that user's.
   - **A note naming someone else:** it goes to review, with a suggestion from names and nicknames.
3. **Decide which event it is for.** Only in a shared pool; a transfer into an event's own pool is for that event.
   The first of these that fits decides:
   - **The payment option in the file,** when an admin linked it to an event.
   - **The member's own "I've paid" mark,** when exactly one of their registrations has it and isn't covered yet.
   - **The only event it can be:** the person has exactly one unpaid registration in the space, or exactly one that
     owes this amount.
   - **Otherwise it goes to review** with a suggestion. The import never chooses between two events by itself.
   - Money from someone with nothing unpaid stays theirs in the space, for no event (§6).
4. **Saving answers:**
   - Phone and name aliases are saved only when the admin confirms the payer *is* the person.
   - Payer links are saved only when the payer is not an app user.
   - Nicknames from notes (e.g. "צ'אקי") are saved for the person they cover.
   - A user paying for others never gets an alias for those people.
   - A payment option's name is saved with the event it was linked to.
5. **Payouts.** The recipient's name finds the user. The amount is compared with the expenses they haven't been paid
   back for, and with money due back to them after a cancellation.
6. **Balance.** The group balance is shown as of the last import.

### Review list (admin decides; decisions are saved)
Flagged rows:
- A phone or name not linked to any user
- A note naming someone other than the payer
- An amount different from what the registration owes (§6)
- A second payment for the same registration, e.g. when each half of a couple paid
- A transfer that fits more than one event
- A payout that doesn't match the recipient's expenses, or money due back to them

An admin can split one transfer between events or people; the parts must add up to it. When the payer isn't in the
community yet, the list shows the proposed person and leads to the hub's People page, where a system admin adds them.

### Paybox group setup tip
The export carries a payment option and an admin question with the member's answer. If set up in
the group, they help the import: e.g. a payment option for each event,
or the question "for whom are you paying?". Whether an open Paybox group can gain a payment option for each new event
is unverified; without it, the other ways of finding the event still work.

## 8. Data model (first cut)

**Four rules for every new table (2026-12-26):**
1. Nothing that money or history points to is ever deleted. The one exception is receipt photos, once there are any
   (§6).
2. Events, registrations, expenses and money entries record who made them, and who last changed them and when. Spaces
   and templates record who made them.
3. Every table hangs off a space or a person, so a second community could be added later (§3). The one exception
   is the common templates.
4. A person's name, phone and email live in the people table only, and other tables point to the person. Two
   exceptions: imported Paybox rows, and free-text notes.

Money is always in agorot (₪70 = 7000). When something happened is stored in UTC; an event's day and "register by"
are dates in Israel (§6).

Hub:
- `hub_users`, `hub_app_memberships`, `hub_sessions`, `hub_login_codes`, `hub_one_time_links`
  (invite and sign-in links). `hub_users` gains the date a person was removed (§5)

Events. The names of tables that don't exist yet may still change:
- **Spaces and roles:** `events_spaces` (name, payment setting), `events_space_members` (person and role in a space:
  `member` | `admin`)
- **Templates:** `events_templates` (its space, or none for a common one; name, type and whether it is
  hidden; the settings as JSON; the template it came from and that template's snapshot)
- **Events:** `events_events` (its space and pool; a `type`; day, optional time and "register by" date; "about" text;
  status, checked by the app; a JSON `details` column; what it started from, §6)
- **Items:** `events_items` (each space's list), `events_event_items` (an event's items, one row each, since people sign
  up for them and the shopping list marks them as bought), `events_bring_assignments`
- **Registrations:** `events_registrations` (person and event, numbers of adults and children, the price it was made
  at, the amount owed and when it was worked out, an amount set by hand with its note, the "I've paid" date, whether it
  was cancelled)
- **Money:**
  - `events_pools` (a space's shared one, or an event's own; its Paybox link)
  - `events_pool_cycles` (when each started, who started it, the balance it opened with)
  - `events_money_entries` (space, person, pool, and the event if it is for one; the amount, plus for money received
    and minus for money paid out; the kind: Paybox, cash, other, money returned, or an expense paid back; an optional note; the Paybox row behind it, if any). A wrong entry is marked
    cancelled or replaced, never edited. One Paybox row can stand behind several entries
  - `events_expenses` (who paid, how much, what for, the date), and later a receipt photo's key
- **Log of admin actions:** `events_log` (who or the app itself, when, the space, event and person, what was done, the
  value before and after, an optional note). It covers money entries, what someone owes, their numbers, a cancelled
  registration, a new cycle, and a change of the payment setting or link. Rows are never changed or deleted
- **Inventory, per space:** `events_inventory`, `events_inventory_movements`, both pointing to `events_items`
- **Paybox:** `events_paybox_imports`, `events_paybox_transactions` (rows as exported, each with its pool, its
  fingerprint and its status), `events_payer_aliases` (kind `phone` | `name` | `nickname`, relation
  `self` | `pays_for`), and the payment options linked to an event
- **Learning:** `events_notes`, `events_ai_reports`

## 9. Repo layout

```
apps/hub/        Worker + React, migrations/ (hub_ tables)
apps/events/     Worker + React, migrations/ (events_ tables)
apps/landing/    the page at tomoni.co.il: static HTML, no code and no tables
packages/auth/   what every app's Worker shares: session check, cookies, reading a request, the rules for
                 names and phone numbers
packages/ui/     what every app's pages share: colours, styles, header, page frame, fields, messages, formats
packages/paybox/ opens Paybox exports in the browser: decrypts the file and reads its rows
scripts/         repo checks, e.g. the cross-app table-write check, and what the apps' own scripts share
docs/            this file, SYSTEM.md (how the code works today), DEPLOY.md
AGENTS.md        instructions for coding agents; CLAUDE.md points to it
.github/workflows/
```

The repo uses npm workspaces. The football app joins later as `apps/football/`.

## 10. CI/CD (GitHub Actions)

- **On every PR:** type check, lint, tests, the cross-app table-write check, and a build. The repo is
  public, so GitHub can require green checks before a merge for free; that is switched on before launch
  (2026-12-26). The deploy re-runs the checks too, so a red `main` never deploys.
- **On merge to `main`:**
  1. The checks run again.
  2. D1 migrations are applied, the hub's first.
  3. Only apps whose files changed are deployed. A change outside `apps/` deploys every app.
- **Manual deploy button:** `workflow_dispatch`.
- **Optional:** a preview URL per PR.
- **Secrets:** a Cloudflare API token, scoped to Workers and D1, stored as a GitHub secret.
  App secrets (Resend, Anthropic) are Cloudflare secrets. Before launch, only `main` may use the token (a
  GitHub environment), and only the deploy steps see it, not the step that installs packages (2026-12-26).
- **The public status addresses** (`/api/health`) answer "ok" only, without counts, before launch (2026-12-26).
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
     under 25 MiB, and 90 of them under 1 GB. Past those, see the end of this section.
3. **A daily encrypted copy outside Cloudflare,** in case the account itself is lost (decided 2026-12-26).
   - A small private GitHub repo runs one job a day. It fetches the newest backup with a Cloudflare key that can only
     read KV, encrypts it to a public key, and keeps the file as a job attachment for 90 days.
   - The private key never goes online: the owner keeps it in their password manager and on paper.
   - **The same job is the alarm.** It fails, and GitHub emails the owner, when the newest backup is more than two days
     old or the site doesn't answer.
   - **Accepted:** if the job itself stops running, nothing says so. The nightly backup goes on without it.
4. **One real restore on Cloudflare** before people are invited, into a scratch database, including opening an outside
   copy. Its date goes into docs/DEPLOY.md, with how to open a copy and how to go back to the previous version after a
   bad deploy.
5. **A nightly tidy-up** in the same cron: sign-in codes and sessions that expired more than 30 days ago, and used or
   expired links except each person's newest, which the People page reads.

Receipt photos, once there are any, are not in the outside copy.

Points 3 to 5 must be in place before real people are invited. When the nightly backup outgrows the free plan's CPU
limit, it moves into the outside job for free, or to the $5 a month plan.

## 12. Costs

| Item | Per year |
|---|---|
| Cloudflare Workers, D1, KV (free plan) | $0 |
| Domain (`tomoni.co.il`, Israeli registrar: ₪92 with VAT at LiveDNS, 2026-12-22) | ~$25–30 |
| Resend (free plan) | $0 |
| Claude API for app features (post-event report, receipts) | ~$5 |
| GitHub Actions (free for this public repo; the small private one for the outside backup copy fits the free minutes) | $0 |
| AI review on PRs | open; ~$10–25 if we add a Claude review step |
| **Total** | **~$30–35**, above the target because .co.il costs more than .com (+ PR review if chosen) |

Accounts the owner creates, all personal and never the employer's:
- An Israeli registrar: the domain
- Cloudflare: DNS, Workers, D1 and KV. Nothing planned needs a payment card there
- Resend
- Anthropic API, for the AI features
- GitHub, under `Shaqd`: this repo, and a small private one for the outside backup copy (§11)

## 13. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | Foundations | Skeleton monorepo; CI and deploy to `*.workers.dev`; local dev works. Spike proves in-browser Paybox decryption, sends one email code (needs the domain and Resend), and runs two apps' migrations on one shared database |
| M1 | Hub + backups | Users, memberships, invites, email-code sign-in, sessions, the People page; nightly backup running |
| M2 | Events core | Event spaces with their roles and guest lists, templates, events of both BBQ types, the pages in Hebrew, registrations, payments recorded by hand, the bring list, the shopping list and expenses |
| Launch | Real people | Getting people in is smooth, the safety list is finished, and the first real event has run |
| M3 | Paybox | Browser import of a space's history and then of what is new, matching, review list, payouts, the full money page |
| M4 | Inventory and budget | Durable stock, movements, budget engine, meat suggestion, event history views |
| M5 | AI | Post-event recommendations; receipt photo → expense lines |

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

**M2, in this order** (planned 2026-12-23, changed 2026-12-26 after a product and a technical review of the whole
design). Each step builds on the ones before it, and is one PR unless it says otherwise:
1. **Event spaces, done:** creating and renaming spaces, their guest lists, and space admins.
2. **Templates, done:** common ones and each space's copies, with prices and "Reset to defaults".
3. **The shared look, done:** the colours in one file and the pages' shared pieces (§4).
4. **System admins, done:** every permission in every app (§5).
5. **Groundwork for the pages, done:** the shared pieces' baseline, one header on every page, and every text in one file
   per app (§4). A development page, `/events/dev/look`, shows every shared piece.
6. **Events, done:** the main page of upcoming events, "New event" with "Start from", the day, time, "register by" date
   and "about" text, then opening, closing and cancelling, and the Past sections. Links that lead back to an event after
   sign-in or an invite. Dropped `events_app_admins`.
7. **Hebrew, done:** every text and email, dates and money, and the page direction (§4). The owner approved the texts
   (2026-12-27).
8. **Registration, done:** a household's adults and children and what it owes, organizers registering others, who's
   coming, phone numbers, Share, Remind and the calendar link. The two switches for what members see; the one for the
   money has nothing to show until step 9.
9. **Payments,** in two PRs: first entries by hand, "I've paid", fixes and the log; then a space's payment setting and
   settings page, cycles, money for no event, and the "Money" box.
10. **Items and the bring list:** the page for a space's list of items, and self-assign.
11. **The shopping list and expenses.** Can follow the first real event if time presses.

A column or table arrives with the PR that first uses it, so §8 runs ahead of the database until then.

**Launch,** after M2:
1. **Getting people in:** new people start with Events access, adding many people at once, filling a guest list
   quickly, an invite that says what it is for, someone to ask at dead ends, "Change my email", and on the People
   page a search and a mark on invites that ran out (§5, §6). Also try on real phones whether an iPhone offers to fill in
   the emailed code, and how WhatsApp previews the links.
2. **Safety, in the code:** the cookie's name, limits on code requests, the sign-in page's one answer, browser
   protections, the deploy key, status addresses without counts (§5, §10); the nightly tidy-up (§11); the script that
   removes a person, with its steps in docs/DEPLOY.md, the privacy notice and the description of what is stored (§5).
3. **Safety, set up by the owner:**
   - The private repo for the outside copy, with its two keys, and one real restore (§11).
   - Two-step sign-in with saved recovery codes at Cloudflare, GitHub, the domain registrar and Resend, and
     automatic renewal of the domain.
   - GitHub's free security alerts for packages, and a run of the packages' own security check.
   - A sealed note, held by one trusted person, listing the accounts and where the recovery codes are.
4. **The first real event,** with payments recorded by hand.

**Later, put off and not dropped** (2026-12-26). Either of the first two can come back without touching stored data:
- **Temporary spaces:** an event created without a space gets one of its own, named after it. Until then a one-off
  event takes two steps, a space and then the event.
- **A temporary admin for a single event,** whose access ends with it. Until then that person is made an admin of the
  space, and a community admin removes them afterwards.
- **Receipt photos** (§6).

**Upkeep:** one full update of the packages twice a year. The Paybox trial page goes when the real import is built.
One command that starts both development servers would be nice to have.

## 14. Open decisions

- **AI review on PRs:** a Claude review step, a public repo with free tools, or none. Parked.
- **"Start over from the file" and undoing a whole Paybox import.** Parked by the owner (2026-12-26): both erase
  things, so they would need a double approval, and what that means is open too (two admins, or one confirming twice).
- **The graphic design:** logo, icons and pictures. Later (owner's choice, 2026-12-23); §4 keeps it easy to add.
- **If a second community becomes real:** whether a person is one record for all of them, who stands above the
  communities, and how to restore one of them alone.

## 15. Football predictions app (later, not now)

The 2026 World Cup app (Java/Spring Boot + H2 + React, on a GCP VM) moves here for Euro 2028 and
becomes tournament-agnostic:

- **Moves onto the shared base.** Path `/football` on the community's address, tables `football_*`, hub sign-in
  with personal accounts, and predictions entered in the app instead of Excel. Whether it is a program of its own or a
  folder in an existing one is decided when it starts.
- **Its tables hang off a person,** or off something that would carry a community (§3). Kick-off times stay exact UTC
  moments.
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
