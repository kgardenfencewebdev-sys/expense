# สแกนบิล จดค่าใช้จ่าย · Scan & Track Expenses

A bilingual (ไทย/EN) web app for recording business expenses — inspired by FlowAccount's
**AutoKey**: snap a photo of a bill and AI fills in the details automatically.

## Stack
- **Next.js 14** (App Router) + TypeScript + Tailwind
- **Prisma + PostgreSQL** (Supabase)
- **Auth**: email/password, JWT session cookie (jose + bcryptjs), multi-user
- **AI bill scan**: Claude vision (`claude-sonnet-4-6`) via the Anthropic Messages API
- **Charts**: Recharts

## Features
- 📷 **Scan a bill** → AI extracts vendor, date, total, VAT, category → pre-fills the form
- ✍️ Manual add / edit / delete expenses, VAT 7% auto-calculated from the inclusive total
- 📊 Dashboard: this-month / this-year totals, by-category pie, 12-month trend, recent list
- 🔎 Expenses list with search + category filter
- ⬇️ CSV export (UTF-8 BOM so Thai opens cleanly in Excel)
- 🌐 Thai / English toggle, persisted per device

## Run it
```bash
npm install
npm run db:push      # create the database schema (Supabase / Postgres)
npm run db:seed      # optional: seed a demo account + sample data (local dev only)
npm run dev          # http://localhost:3200
```

Then register your own account at `/register`. (`npm run db:seed` creates a throwaway
demo account for local development — do not seed or expose it in production.)

## Enable bill scanning
Bill scanning needs an Anthropic API key. Paste it into `.env`:
```
ANTHROPIC_API_KEY="sk-ant-..."
```
Get one at https://console.anthropic.com. Everything else works without it.

## Project layout
```
prisma/schema.prisma          User, Expense models
src/lib/                      prisma, auth, i18n, categories, money helpers
src/app/api/                  auth, expenses, scan, summary, export routes
src/app/(app)/                authenticated dashboard + expenses pages
src/components/               AppShell, ExpenseModal (scan + form), Charts, Auth
```
"# expense" 
