# Developer Guide — สแกนบิล จดค่าใช้จ่าย / Scan & Track Expenses

Developer handoff for the bilingual (TH/EN) expense + stock-purchase app for K‑Garden.
Everything here reflects the code as built. Last updated 2026‑06‑18.

---

## 1. Stack

| Layer | Choice |
|---|---|
| Framework | **Next.js 14** (App Router) + React 18 + TypeScript |
| Styling | Tailwind CSS (utility classes + a few `@layer`-style helpers in `globals.css`) |
| Database | **SQLite** via **Prisma 5** (`prisma/schema.prisma`, file DB at `prisma/dev.db`) |
| Auth | Custom: bcrypt password hashing + signed **JWT in an httpOnly cookie** (`jose`) |
| AI bill scan | **Claude vision** (`claude-sonnet-4-6`) via the Anthropic Messages REST API (direct `fetch`, no SDK) |
| Charts | Recharts |
| Dev port | **3200** (`npm run dev`) |

No server framework beyond Next.js route handlers. No external services except the Anthropic API (optional — only the scan feature needs it).

---

## 2. Quick start

```bash
npm install            # also runs `prisma generate` via postinstall
npm run db:push        # create/sync the SQLite schema
npm run db:seed        # optional: demo admin + sample data
npm run dev            # http://localhost:3200
```

Demo login (after seed): **demo@expense.app** / **demo1234** (role `admin`).

### Environment (`.env`)
```
DATABASE_URL="file:./dev.db"
AUTH_SECRET="<long random string>"     # signs the session JWT — REQUIRED, change in prod
ANTHROPIC_API_KEY=""                    # only needed for bill scanning
```
Scripts: `dev`, `build`, `start` (all on :3200), `db:push`, `db:seed` (runs `prisma/seed.ts` via tsx).

---

## 3. Folder map

```
prisma/
  schema.prisma            data models (source of truth)
  seed.ts                  demo user + rules + expenses + stock purchases
  seed-rules.json          70 vendor rules + extracted from the K-Garden xlsx
  seed-txns.json           642 sampled real transactions (พ.ศ. 2567–2569)
src/
  lib/                     server + shared logic (no React)
    prisma.ts              singleton PrismaClient
    auth.ts                hash/verify, session cookie, getCurrentUser, SessionUser
    i18n.ts                th/en dictionary + Dict type
    categories.ts          built-in category defaults (CATEGORIES) + label/emoji helpers
    categories-db.ts       per-user category seeding + lookups (ensureCategories, …)
    rules.ts               matchRule() — vendor → rule resolution (pure)
    money.ts               formatTHB, monthKey, vatFromInclusive
    csv.ts                 parseCSV / parseCSVObjects
  components/              client components + React context providers
    LanguageProvider.tsx   i18n context (useI18n) — persists locale to localStorage
    CategoryProvider.tsx   category context (useCategories) — fetches /api/categories
    AppShell.tsx           top nav + logout (authenticated chrome)
    LangToggle.tsx         TH/EN switch
    AuthForm.tsx           login/register form
    ExpenseModal.tsx       add/edit expense + AI scan + rule auto-categorize
    Charts.tsx             CategoryPie, MonthBar (Recharts)
  app/
    layout.tsx             root: fonts, LanguageProvider, html lang
    page.tsx               redirect → /dashboard or /login
    globals.css            Tailwind + .card/.input/.btn helpers
    login/ register/       auth pages (server components → AuthForm)
    (app)/                 authenticated route group
      layout.tsx           auth guard (redirect /login) + CategoryProvider + AppShell
      dashboard/           KPIs, charts, recent
      expenses/            list + filters + ExpenseModal
      stock/               Stock Purchases (month / year-pivot / year-summary)
      reports/             monthly × category pivot with %
      rules/               vendor rules CRUD + CSV import/export
      settings/            tabs: account / accounting / categories / admin
    api/                   route handlers (see §7)
```

---

## 4. Data model (`prisma/schema.prisma`)

All models are per-user (multi-tenant by `userId`, cascade delete from `User`).

### User
`id, email (unique), name?, password (bcrypt), locale ("th"|"en"), role ("user"|"admin"), createdAt`
Relations: `expenses[]`, `rules[]`, `categories[]`, `stockItems[]`, `settings?`

### Expense
`id, userId, date, vendor, category (key), amount (incl VAT), vatAmount, taxType ("none"|"vat7"|"wht3"), note?, currency ("THB"), receiptUrl?, source ("manual"|"scan"), createdAt, updatedAt`
Indexes: `[userId, date]`, `[userId, category]`

### VendorRule  — "ตั้ง rule ว่าแต่ละเจ้าลงบัญชีแบบไหน"
`id, userId, pattern, matchType ("exact"|"contains"), category (key), note?, priority (int), enabled (bool), createdAt, updatedAt`

### Category  — per-account chart of accounts (seeded from defaults)
`id, userId, key, th, en, emoji, group ("cogs"|"opex"|"asset"|"finance"), sort, enabled, builtin`
Unique: `[userId, key]`. Built-ins can be disabled but **not deleted**.

### Settings  — one row per account
`id, userId (unique), companyName?, taxId?, vatRate (7), whtRate (3), fiscalStartMonth (1–12), updatedAt`

### StockItem  — stock **purchase** record (direct cost / COGS only)
`id, userId, name, sku?, unit ("ชิ้น"), quantity, unitCost, note?, purchaseDate, createdAt, updatedAt`
Index: `[userId, purchaseDate]`

> `category` on Expense/VendorRule is a **string key** (e.g. `"cogs"`), not a FK — it references `Category.key` for the user. Validation is done at the API layer against the user's category keys.

---

## 5. Auth flow (`src/lib/auth.ts`)

1. Register/login verify credentials, then `createSession(userId)` signs a JWT (`{uid}`, 30‑day exp, HS256 with `AUTH_SECRET`) and sets it as the `session` httpOnly cookie.
2. **`getCurrentUser()`** reads + verifies the cookie and returns `SessionUser` (`{id,email,name,locale,role}`) or `null`. Call it in every route handler and protected server component.
3. The `(app)` route-group layout calls `getCurrentUser()` and `redirect('/login')` if absent — this guards every authenticated page.
4. Admin endpoints additionally check `user.role === 'admin'`.

There is **no `middleware.ts`**; protection is per-layout + per-route-handler. `logout` clears the cookie.

---

## 6. Cross-cutting subsystems

### Categories (DB-driven)
- Built-in defaults live in `categories.ts` (`CATEGORIES`).
- On first access, `ensureCategories(userId)` (in `categories-db.ts`) copies the defaults into the `Category` table for that user (`builtin: true`).
- The frontend reads them through **`CategoryProvider`** → `useCategories()` which exposes `{ categories (enabled), all, label(key,locale), emoji(key), reload() }`. Components never import the static list directly.
- To validate a category server-side: `userCategoryKeys(userId)` returns a `Set<string>`.

### Vendor rule matching (`rules.ts`)
`matchRule(vendor, rules)` picks the best rule:
- `exact` (vendor == pattern, case-insensitive) beats `contains` (substring).
- Then higher `priority`, then longer pattern (more specific).
Used by `/api/rules/match` (live form auto-fill) and `/api/scan` (rule overrides the AI's category guess).

### i18n (`i18n.ts` + `LanguageProvider`)
- `dict.th` / `dict.en` hold every string; `Dict` is a string-valued mapped type so both languages must share keys and `next build` typechecks.
- `useI18n()` returns `{ locale, setLocale, t }`. Locale persists to `localStorage` and is also stored on the user (`locale` column) for SSR `<html lang>`.

---

## 7. REST API reference

All routes are under `/api`, return JSON `{ ok: boolean, ... }` (except CSV endpoints), and require a valid session unless noted. Errors: `{ ok:false, error }` with 400/401/403/404/5xx.

### Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/auth/register` | `{email,password,name?,locale?}` | password ≥6; sets session; 409 if email taken |
| POST | `/api/auth/login` | `{email,password}` | sets session; returns `{ok,locale}` |
| POST | `/api/auth/logout` | – | clears session |

### Account & settings
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/account` | – | `{ok, account:{id,email,name,locale,role}}` |
| PATCH | `/api/account` | `{name?,email?,locale?,currentPassword?,newPassword?}` | password change needs correct `currentPassword` |
| GET | `/api/settings` | – | auto-creates a row; `{ok, settings}` |
| PUT | `/api/settings` | `{companyName,taxId,vatRate,whtRate,fiscalStartMonth}` | upsert |

### Admin (require role `admin`)
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/admin/users` | – | list users + `_count.expenses` |
| POST | `/api/admin/users` | `{email,password,name?,role?}` | create user |
| PATCH | `/api/admin/users/[id]` | `{role?,newPassword?,name?}` | can't self-demote |
| DELETE | `/api/admin/users/[id]` | – | can't delete self |

### Expenses
| Method | Path | Query / Body | Notes |
|---|---|---|---|
| GET | `/api/expenses` | `?category=&month=YYYY-MM&q=` | up to 500, newest first |
| POST | `/api/expenses` | `{date,vendor,category,amount,vatAmount,taxType,note,receiptUrl,source}` | vendor + amount required |
| PATCH | `/api/expenses/[id]` | partial of above | owner-scoped |
| DELETE | `/api/expenses/[id]` | – | owner-scoped |

### Categories
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/categories` | – | seeds defaults on first call |
| POST | `/api/categories` | `{th,en,emoji?,group?,key?}` | key auto-slugged + uniqued |
| PATCH | `/api/categories/[id]` | `{th?,en?,emoji?,group?,enabled?,sort?}` | |
| DELETE | `/api/categories/[id]` | – | 400 if `builtin` |

### Vendor rules
| Method | Path | Query / Body | Notes |
|---|---|---|---|
| GET | `/api/rules` | – | sorted by priority desc |
| POST | `/api/rules` | `{pattern,matchType,category,note?,priority?}` | category validated |
| PATCH | `/api/rules/[id]` | partial | |
| DELETE | `/api/rules/[id]` | – | |
| GET | `/api/rules/match` | `?vendor=` | `{ok, match:{category,pattern,matchType}|null}` |
| GET | `/api/rules/export` | – | **text/csv** (UTF‑8 BOM) |
| POST | `/api/rules/import` | `{csv}` | dedupe by pattern+matchType → `{ok,created,updated,skipped,total}` |

CSV columns: `pattern,matchType,category,note,priority,enabled` (header row required; `vendor`/`ชื่อผู้ขาย`/`หมวด` aliases accepted).

### AI bill scan
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/scan` | `{imageBase64, mediaType}` | **503** if `ANTHROPIC_API_KEY` unset; calls Claude vision |

Response: `{ ok, result:{ vendor, date, amount, vatAmount, currency, category, note, appliedRule } }`. A matching vendor rule overrides the model's `category` and sets `appliedRule`.

### Reports & export
| Method | Path | Query | Returns |
|---|---|---|---|
| GET | `/api/summary` | – | `{totalMonth,totalYear,count,avg,byCategory[],byMonth[12],recent[6]}` |
| GET | `/api/reports/monthly` | `?year=` | pivot `{year,years[],months[12],categories[],matrix,catTotal,monthTotal,grand}` |
| GET | `/api/export` | – | **text/csv** of all expenses |

### Stock purchases
| Method | Path | Query / Body | Notes |
|---|---|---|---|
| GET | `/api/stock` | `?mode=month|year&period=YYYY-MM|YYYY` | `{ok, items, years[]}` (filtered by `purchaseDate`) |
| POST | `/api/stock` | `{name,sku?,unit?,quantity?,unitCost?,purchaseDate?,note?}` | direct cost only |
| PATCH | `/api/stock/[id]` | partial | |
| DELETE | `/api/stock/[id]` | – | |
| GET | `/api/stock/export` | – | **text/csv** incl. `purchaseDate,totalCost` |

---

## 8. Frontend map

| Route | File | What it does |
|---|---|---|
| `/login`, `/register` | `app/login`, `app/register` → `AuthForm` | credential auth |
| `/dashboard` | `app/(app)/dashboard` | KPI cards, category donut, 12‑month bar, recent list; `+ สแกนบิล` opens `ExpenseModal` |
| `/expenses` | `app/(app)/expenses` | search + category filter, table, add/edit/delete via `ExpenseModal` |
| `/stock` | `app/(app)/stock` | **Stock Purchases** — 3 modes: รายเดือน (by item %), รายปี (item × month 1‑12 pivot), รายปีสรุป (whole-year by item %); editable records list |
| `/reports` | `app/(app)/reports` | month × category pivot with `% of grand total`, Buddhist-year selector |
| `/rules` | `app/(app)/rules` | rules CRUD, inline category edit, enable toggle, CSV import/export |
| `/settings` | `app/(app)/settings` | tabs — Account (profile+password), Accounting (`Settings`), Manage categories, Administration (admin only) |

Key client components: `ExpenseModal` (scan + manual + rule auto-fill), `Charts` (Recharts), `CategoryProvider`/`LanguageProvider` (context), `AppShell` (nav/logout).

**Data-fetch pattern:** pages are client components that `fetch('/api/...')` in a `useCallback` + `useEffect(load)`; mutations call the API then re-`load()`. No SWR/React-Query.

---

## 9. How to extend

**Add a field to Expense** → edit `schema.prisma` → `npm run db:push` → `npx prisma generate` → handle it in `api/expenses/route.ts` (POST) + `[id]` (PATCH) → add to `ExpenseModal`.

**Add an API route** → create `src/app/api/<name>/route.ts`, start with `const user = await getCurrentUser(); if (!user) return 401`, scope all queries by `user.id`, `export const dynamic = 'force-dynamic'` for anything reading cookies/DB live.

**Add a page** → create `src/app/(app)/<name>/page.tsx` (`'use client'`), add a link in `AppShell.tsx` `nav`, add labels to `i18n.ts` (both `th` and `en`).

**Add an i18n string** → add the key to **both** `dict.th` and `dict.en` in `i18n.ts` (the `Dict` type enforces parity at build time). Use via `const { t } = useI18n()`.

**Add a category programmatically** → POST `/api/categories`; the provider exposes `reload()` to refresh the UI.

**Regenerate seed data from a new Excel** → re-run the extraction that produced `prisma/seed-rules.json` / `seed-txns.json`, then `npm run db:seed`.

---

## 10. Conventions & gotchas

- **Money:** amounts are VAT‑*inclusive* totals; `vatAmount` is the VAT portion. `vatFromInclusive(total, rate)` derives VAT from an inclusive total. Format with `formatTHB`.
- **Dates:** stored as UTC `DateTime`; UI shows Buddhist years in Thai (`+543`) and `th-TH`/`en-GB` locales. Reports/stock filter by JS month (`getMonth()`), local time.
- **CSV:** all exports prepend a UTF‑8 BOM (`﻿`) so Excel reads Thai correctly. Import uses the tolerant parser in `csv.ts`.
- **Prisma client cache:** after `prisma generate`, **restart `next dev`** — the running process caches the old client (new models/fields won't appear otherwise).
- **Type safety:** `npx tsc --noEmit` is part of the green bar; `next dev` uses SWC and will *not* surface type errors, but `next build` will.
- **Security to harden before prod:** set a strong `AUTH_SECRET`; add rate-limiting on auth/scan; consider CSRF protection on mutations; the bill image is sent to Anthropic (not stored) — confirm that's acceptable for the data.

---

## 11. Status / not-yet-built

- Stock is a **purchase log**, not live inventory (no on-hand balance / stock-out movements).
- No receipt-image storage (the scanned image is used transiently; `Expense.receiptUrl` exists but isn't populated by the UI yet).
- No automated tests yet.
- Single SQLite file — fine for one team; switch `datasource` to Postgres for concurrent multi-user production.
