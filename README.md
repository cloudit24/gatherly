<p align="center">
  <a href="https://cloudit24.github.io/gatherly/"><img src="docs/img/banner.svg" width="900" alt="Gatherly: an envelope opens and a card reads Gatherly, invitations you host yourself."></a>
</p>

<p align="center">
  Invitations and RSVPs you host yourself: weddings, birthdays, dinners, meetings, workshops, any gathering.<br>
  <a href="https://cloudit24.github.io/gatherly/"><b>Take the tour</b></a> &nbsp;&nbsp; <a href="#install">Install</a> &nbsp;&nbsp; <a href="#what-it-does">What it does</a>
</p>

Design an invitation card, add the date, the venue or a meeting link, send each guest a personal link, and see who is coming and how many people they bring. Gatherly runs in one Docker container on your own server. Guests, replies and settings stay in a database you control, and the app makes no outbound calls of its own.

## Install in one line

**Linux / macOS**
```bash
curl -fsSL https://raw.githubusercontent.com/cloudit24/gatherly/main/install.sh | bash
```

**Windows (PowerShell)**
```powershell
irm https://raw.githubusercontent.com/cloudit24/gatherly/main/install.ps1 | iex
```

The installer checks Docker, asks a few questions and starts Gatherly. Then open port 3000 and create the admin account. Prefer to do it by hand? See [Install](#install) below.

<img src="docs/shots/board.png" alt="A board meeting invitation as a guest sees it: the card, the details and the reply card.">

<table>
  <tr>
    <td width="50%"><img src="docs/shots/designer.png" alt="The card designer: the card in the middle, card designs on the right."></td>
    <td width="50%"><img src="docs/shots/guests.png" alt="The guest list with counts and a row per guest."></td>
  </tr>
</table>

<sub>Screenshots show placeholder invitations and guests.</sub>

Gatherly is built on [FormCraft](https://github.com/shatheitguy/formcraft) (MIT) and keeps everything FormCraft does: the drag-and-drop form builder, templates, the responses table and insights, PDF and Excel reports, users and roles, two-factor sign-in, email, Telegram and WhatsApp notifications, backups, multilingual forms and dedicated per-form ports. A form becomes an invitation when it has an event.

---

## What it does

### Invitations
- **Nineteen starting points:** wedding, engagement party, anniversary, birthday, baby shower, graduation, dinner (with a guest limit), housewarming, Eid or holiday gathering, online meeting, hybrid workshop and a blank invitation, plus seven for business: board meeting, client meeting, webinar, product launch, team away day, training session and networking event. Each has its own card design and page layout, and **Change template** in the Page layout tab gives an existing invitation another template's look without touching its wording, questions or replies. Plain forms (contact, feedback, registration and the rest of FormCraft's templates) are still there.
- **The event:** kind, date, start and end time or all day, time zone, in person / online / hybrid, venue name, address, a Google Maps location (paste the place's share link; without one, guests get a Google Maps search for the address, as a plain link, so nothing is sent to Google until they tap it) and directions, meeting link (Zoom, Teams, Meet, Webex and others are recognised) with dial-in details, host, dress code, a running order, a guest limit and a reply-by date.
- **Private meeting links:** a meeting link can stay hidden until a guest replies that they're coming. It is then shown on the thank-you screen and included in their calendar file.
- **The card designer:** eleven presets (Letterpress, Garden, Midnight, Confetti, Memo, Deco, Blossom, Sky, Laurel, Slate, Harbour) to start from, then your own paper, ink and accent colours, one of four typefaces (serif, script, sans, display), an ornament (rule, frame, corners or none), a card shape (fit, portrait, square or landscape), alignment, title and message size with bold, italic and underline, an opening line and a photo, and your own page background behind the card (a colour, or a photo you can soften). Colours you pick are checked for contrast, and the reply card darkens a light accent so buttons stay readable.
- **Opening and effects:** the guest page can open with a gentle reveal, a sealed envelope, curtains or doors in the card's colours that the guest opens, or the card itself can unfold, flip over or pop in; then it plays one effect: glitter, confetti, balloons, fireworks, flowers, falling leaves or lasers, or for business invitations a quiet shimmer, rising dots or accent lines. It's set in Card design, where clicking an opening or effect plays it on the card you're editing, and guests who turn motion off (or have no scripts) see the page straight away.
- **Page layouts, like a Bootstrap grid:** the Page layout tab arranges the guest page in rows of 1 to 4 columns on a 12-column grid. Each row sets its width (narrow, standard, wide or edge to edge), background (none, paper, white, accent or a picture) and spacing; a column can stay in view while the page scrolls. Fill columns with blocks: the card, the details (all of them or just when / where / how to join / programme), the reply form, headings, text, pictures, buttons, dividers and space. Start from six layouts (Classic, Side by side, Hero banner, Split screen, Magazine, Letter); each template opens with its own. Columns stack on phones, and the tab has a phone preview. Text is plain and links are limited to `https://`, `mailto:` and `tel:`, so a page can't carry scripts.
- **The guest page:** the card, a details card (when, where, how to join, programme, the time where the guest is when they're in another time zone) and a reply card. Guests add the event to Apple Calendar or any `.ics` app, Google Calendar or Outlook.
- **RSVP questions:** an attending / maybe / can't come question in your own words, the number of people coming (with a per-guest limit), and follow-up questions that only appear for certain answers (for example dinner choice only for guests who are coming). Every FormCraft question type is available.
- **Closing replies:** replies close after the reply-by date, and once the guest limit is reached new "coming" replies are refused with the number of places left.

### Guests
- **A guest list per invitation:** add guests one by one or paste a list from a spreadsheet (name, then email, phone, group or party size in any order).
- **Personal links:** each guest gets their own link. Their name, email and phone are filled in, the party size is limited to their allowance, and replying again updates their earlier reply instead of counting twice.
- **Status at a glance:** not opened yet, opened, coming, maybe, can't come, with when they were invited and replied.
- **Send links from your own server:** email (your SMTP) or WhatsApp (your linked number), or copy a link and mark it as sent. Make a new link when one was shared by mistake.
- **CSV export** of the list, with each guest's link.

### Headcount and reports
- **The dashboard** shows each invitation's date, people coming, maybe, can't come and still to reply, places left under a guest limit, and filters for upcoming and past events.
- **Insights** start with the headcount (each guest's latest reply counted once) and show every answer with the invitation's own wording.
- **PDF and Excel reports** include the headcount; replies can be filtered by RSVP answer and exported as CSV.

### Calendar
- **A month view** of every invitation at `/calendar`, with the month's events, headcounts and replies still to come.
- **A private calendar feed** you subscribe to once in Apple Calendar, Google Calendar or Outlook: every invitation you can see, with live headcounts in the notes. Only a hash of the feed link is stored; you can replace the link or turn the feed off.

### Your data stays with you
- One container, your database (embedded SQLite, a bundled PostgreSQL container or your own PostgreSQL server).
- **No outbound calls from the app.** The update check is off by default (`FC_UPDATE_CHECK=false`); Next.js telemetry is disabled in the image; fonts are bundled at build time. "Add to Google Calendar" and "Outlook" are plain links that open in the guest's own browser.
- Messages to guests go only through the SMTP server or WhatsApp number you configure.

---

## Install

The installer checks Docker, asks a few questions, writes `.env` and starts everything.

**Linux / macOS**
```bash
curl -fsSL https://raw.githubusercontent.com/cloudit24/gatherly/main/install.sh | bash
```

**Windows (PowerShell)**
```powershell
irm https://raw.githubusercontent.com/cloudit24/gatherly/main/install.ps1 | iex
```

Then open the dashboard on the port you chose (3000 by default) and create the admin account. All tables are created on first start.

### Without the installer

`docker compose up -d` starts a single container with embedded SQLite. To build from source, swap `image:` for the commented `build:` block in `docker-compose.yml`, or:

```bash
docker build -t gatherly:local .
docker run -d --name gatherly -p 3000:3000 -v gatherly-data:/app/data gatherly:local
```

Overlays, selected via `COMPOSE_FILE` in `.env` or with `-f`:

```bash
# bundled PostgreSQL (needs FC_DB_PROVIDER=postgresql, FC_DATABASE_URL and POSTGRES_PASSWORD in .env)
docker compose -f docker-compose.yml -f docker-compose.db.yml up -d
# dedicated per-form ports
docker compose -f docker-compose.yml -f docker-compose.ports.yml up -d
```

| Variable (`.env`) | Default | Description |
| --- | --- | --- |
| `FC_DB_PROVIDER` | `sqlite` | `sqlite` or `postgresql` (informational; the image picks the engine from `FC_DATABASE_URL`). |
| `FC_DATABASE_URL` | `file:/app/data/gatherly.db` | Connection string, e.g. `postgresql://user:pass@host:5432/gatherly?schema=public` |
| `FC_PORT` | `3000` | Dashboard port on the host |
| `FC_FORM_PORTS` | `4001-4050` | Per-form port pool (used by `docker-compose.ports.yml`) |
| `FC_SEED_DEMO` | `true` | Load the demo invitations into an empty database |
| `FC_UPDATE_CHECK` | `false` | `true` checks GitHub every 6 hours for a newer Gatherly and tells admins under the bell. Nothing else is sent. |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | `gatherly` / `gatherly` / required | Credentials for the bundled PostgreSQL container |
| `COOKIE_SECURE` | auto | `true` forces secure cookies; `false` disables them. By default this follows `X-Forwarded-Proto`. |

Set **Settings → Customization → Public URL** when Gatherly sits behind a reverse proxy, so guest links, emails and the calendar feed use your public address.

### Backups

**Settings → Database & Backup** makes a full backup (`.fcbackup`: every table, guests and their links included, plus uploads) and restores it. Automatic backups run daily at 02:00 and keep the newest 14, in `/app/data/backups/` on the `gatherly-data` volume. Copy them off the server regularly:

```bash
docker compose cp gatherly:/app/data/backups ./gatherly-backups
```

### Locked out?

```bash
docker exec -it gatherly reset-password <username-or-email> <new-password>
```

Add `--disable-2fa` if the authenticator and recovery codes are lost too.

---

## Architecture

```
Next.js 14 (App Router, React 18, TypeScript), Prisma (SQLite or PostgreSQL)
├── app/
│   ├── page.tsx                       Dashboard
│   ├── calendar/                      Month view and feed link
│   ├── forms/[id]/edit                Builder (event, card design, RSVP questions)
│   ├── forms/[id]/guests              Guest list
│   ├── forms/[id]/submissions         Replies, insights, reports
│   ├── f/[id]                         Public invitation or form (?g=<token> for a guest)
│   └── api/
│       ├── forms/[id]/guests          List, add, paste, edit, remove, send links
│       ├── forms/[id]/ics             The invitation as .ics (public while published)
│       ├── forms/[id]/submissions     Replies (public POST)
│       ├── calendar/feed              Private feed (?token=)
│       └── calendar/feed-link         Make or revoke the feed link
├── lib/   calendar (time zones, ICS), rsvp (headcount), design (card presets),
│          guests, invitation-templates, calendar-feed, …
└── prisma/schema.prisma
```

- An invitation is a form whose JSON schema has an `event` (and an optional `settings.design`), so it uses FormCraft's builder, renderer, validation and reports.
- Event times are stored as the wall time plus an IANA time zone and converted with the built-in `Intl` API.
- On start, the container runs `prisma db push` to create or update tables (see [docs/DECISIONS.md](docs/DECISIONS.md)).

## Local development

Requires Node 18.18+ (the tests use Node's built-in TypeScript support, Node 22.6+).

```bash
npm install
cp .env.example .env
npx prisma db push
npm run dev
npm test               # unit tests: calendar, RSVP counting, card designs
npm run typecheck
```

## License

MIT. Gatherly is a fork of [FormCraft](https://github.com/shatheitguy/formcraft) by Sha The IT Guy; both copyright notices are in [LICENSE](LICENSE).
