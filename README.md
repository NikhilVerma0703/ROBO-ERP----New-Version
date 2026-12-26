# Robo ERP (standalone)

The Robo production-line module of Pacific ERP, extracted on 20 Nov 2026 from the
main ERP (`vmundra-pacific/Pacific-ERP`, `main`) into its own project for local
development and manual testing.

- **Same code, same screens.** At extraction, all 130 Robo module files were
  byte-for-byte the main ERP's. Only the login layer, sidebar shell, Prisma client
  and audit-log helper were replaced with small local versions (see
  `docs/EXTRACTION-REPORT.md`).
- **Changes since extraction** are recorded in `docs/change-requests/CR-*.md`.
  So far: CR-001 (re-import keeps the machine setup of Shift B/C slabs),
  CR-002 (a duplicate master-list name gets a clear message instead of an error),
  CR-003 (Robo Entry renamed Slab Entry, and the new Trial Slab Entry page),
  CR-004 (seven data fixes: import round trip, delay edits, setup dates, batch
  split, master lists), CR-005 (Trial Slab Entry works like Slab Entry, with
  Edit setup / Close Batch / New trial setup, and one S.No. sequence per batch for
  regular and trial slabs), CR-006 (Production Date, S.No. and Slab Number on both
  entry pages are kept on the server, so a refresh or signing in again keeps them),
  CR-007 (Robo2 body weight puts the decimal point in by itself, 1299 → 12.99,
  and moves on to Robo2 cycle time), CR-008 (Slab Records: the Latest 25 view is
  newest first, a search lists the register sequence 1, 2, 3 …), CR-009 (the
  Import section is removed completely: page, API, register importer and its
  log table), CR-010 (leave shows in Daily Attendance, and can be part of a day),
  CR-011 (the new Cleaning section: the after-production cleaning check sheet
  as a page), CR-012 (Cleaning: the points become a Master List, the incharge
  can edit and clear rows, operators finish one record before the next, and the
  check sheet downloads as Excel and PDF), CR-013 (Master Lists is hidden from
  the Robo Operator; Slab Records filters by Design Name and Trial Design Name),
  CR-014 (the Cleaning report's maintenance and production remarks each
  download on their own), CR-015 (Daily Activities, shared with Chromia:
  what each operator worked on, with times held to Attendance), CR-016 (its
  table redesigned, + Add Operator there too, and S.No. in Attendance) and
  CR-017 (it was checked again against its specification, and corrected),
  CR-018 (a Date field, earlier dates for the In-Charge, and Downloads there),
  CR-019 (a shift belongs to the date of its In-Time, and the table in neutral
  greys with larger names), CR-020 (every operator listed, last night's
  shift under the table for the hours after midnight, and Output /
  Productivity), CR-021 (Attendance in the look of the owner's picture:
  navy table heads, banded rows, Enter and Edit buttons), CR-022 (Cleaning:
  reference photos in the remarks downloads, a saved record's Date and Name
  editable, Saved records bold and highlighted, each download button busy on
  its own, and rows that save themselves), CR-023 (Attendance's operator
  names larger, its rows taller), CR-024 (Cleaning Scope Selection: a record
  covers only the sections ticked), CR-025 (the Downloads page in a cleaner
  layout, its four subsections in bordered panels; nothing it does changed),
  CR-026 (Attendance's three explanatory notes taken off, in Chromia too) and
  CR-027 (Master Lists in a cleaner look, its seven tabs in one bar; nothing
  it does changed).
  CR-005, CR-006, CR-009, CR-011, CR-012, CR-015 and CR-024 each add a
  migration: run `npx prisma migrate deploy`.
- **No sign-in.** Opening http://localhost:3000 goes straight to **Slab Entry**.
  Every request runs as one local admin user, so every control is visible.
- **No Docker.** You need Node.js and a local PostgreSQL.

## Sections (sidebar)

| Group | Section | Path |
|---|---|---|
| Production | Slab Entry | `/robo` |
| Production | Trial Slab Entry | `/robo/trial` |
| Production | Slab Records | `/robo/slabs` |
| Cleaning | Cleaning (Cleaning Check Records - After Production) | `/robo/cleaning` |
| Reports | Reports | `/robo/reports` |
| Reports | Downloads | `/robo/downloads` |
| Setup | Master Lists (Designs, Programs, Tools, Liquids, Powders, Delay Codes, Cleaning Inspection/Points); not for the Robo Operator | `/robo/masters` |
| Attendance | Attendance | `/robo/attendance` |
| Daily Activities | Daily Activities | `/robo/daily-activities` |

## Prerequisites (once)

1. **Node.js 22.13 or newer** (`node -v`).
2. **PostgreSQL 16+** installed natively on Windows (the EDB installer). You need the
   `postgres` user's password, which you chose during installation.

## First-time setup

```bash
npm install
```

Create the database (psql asks for the postgres password):

```bash
"C:\Program Files\PostgreSQL\16\bin\createdb.exe" -U postgres robo_erp
```

Copy `.env.example` to `.env` and put your password in `DATABASE_URL`:

```bash
copy .env.example .env
```

Create the tables, then load the master lists (machines, tools, liquids, powders,
designs/programs, delay codes) and the attendance roster:

```bash
npx prisma migrate deploy
```

```bash
npm run db:seed
```

Start the app, then open http://localhost:3000:

```bash
npm run dev
```

## Everyday commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app on http://localhost:3000 |
| `npm run build` / `npm start` | Production build / run it |
| `npm run typecheck` | TypeScript check |
| `npm test` | The Robo + attendance test suite (`node --test`, 889 tests) |
| `npm run test:activities` | The Daily Activities check through its API (68 checks, the same file as Chromia ERP's). It writes rows, so it refuses any database not named `*_test`: set `DATABASE_URL` to one first |
| `npm run db:migrate -- --name <change>` | After editing `prisma/schema.prisma`: create and apply a migration |
| `npx prisma migrate deploy` | Apply existing migrations to a fresh database |
| `npm run db:seed` | Seed masters + attendance roster (safe to re-run; upserts only) |
| `npm run db:studio` | Browse the database |

**The app runs on UTC.** `dev`, `build`, `start`, `test` and the seeds set `TZ=UTC`
through `cross-env`, as production does on Vercel. Screens still show plant time
(Asia/Kolkata). Start the app with these npm scripts rather than `next dev` directly.

## Data

The database starts empty apart from the seeds. Slabs are entered on Slab Entry
and Trial Slab Entry. There is no Import section (removed in CR-009), so a
register workbook cannot be loaded into the app.

## What does not work on its own

- **Plant data**: "Fill from the plant", the plant slab list, the "From the plant"
  card and Reports "made by the plant vs entered in Robo". These
  read tables that the Breton plant PC posts into the main ERP. The tables exist
  here but stay empty, so these screens show their built-in "no plant data" state.
- **QC Rejection Analysis** (Downloads) reads the main ERP's Polish QC table, so
  it shows no rejections.
- **Attendance** is Robo's own register here. In the main ERP it is shared with
  Chromia.
- **The 07:00 / 19:00 attendance email** is not included (it was a Vercel cron
  with SMTP).

Full details: `docs/EXTRACTION-REPORT.md`. Test results and known ERP issues: `docs/VERIFICATION-REPORT.md`. The audit and plan that preceded the
extraction: `ROBO-EXTRACTION-PLAN.md`. Change history: `docs/change-requests/`.
