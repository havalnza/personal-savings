# Pocketwise: personal finance with envelopes

A responsive, offline-first finance tracker built around **pots (envelopes)**. When your
salary arrives, your allocation rules split it across your pots automatically.

**Stack:** React 19, TypeScript, Tailwind CSS v4, Recharts, Zustand, IndexedDB (via `idb-keyval`), Vite.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static build in dist/ (works from any path; uses hash routing)
```

The first launch seeds six months of realistic sample data. Use **Settings → Clear all data**
for a blank slate, or **Load sample data** to get it back.

## Features

| Area | What's there |
|---|---|
| **Home** | Total balance with a privacy toggle, available to spend, set aside, payday countdown, this month's income vs. spending, a budget ring, budget alerts, a scrollable row of pots, recent transactions, and a floating **+** button |
| **Payday** | Pick an income source and amount, then **preview** the split (donut and flow bar). Adjust any line (the remainder line absorbs the change) or add pots. You're warned when rules exceed the payment. Every payday is saved and can be viewed or deleted under *Payday history* |
| **Income & rules** | Multiple income sources, each with optional ordered rules: **fixed**, **percent** (of the full payment) and **remainder**. Live preview, a "main income" flag for the countdown, and optional **automatic** recording on pay day |
| **Pots** | Bills, Savings and Spending types; goals, target dates and "save $X/month to reach this by…". Move money between pots or from available money; see each pot's activity and balance history |
| **Transactions** | Expense, income or transfer, with category, pot, account, date, merchant, note, payment method, receipt photo (compressed) and repeat. Search, filters (date range, category, pot, amount, type), grouping by day, undo on edit and delete, CSV import with column mapping and duplicate detection, export to CSV and .xlsx |
| **Insights** | Spending by category, month-over-month changes ("23% more on Food & Dining"), income vs. spending trend (6 or 12 months), net worth, savings rate, top merchants |
| **Budgets & bills** | Monthly limit per category, warnings at 80% and 100%, upcoming bills for the next 30 days with a check that each pot can cover them (counting paydays that land before the bill), and recurring transaction management |
| **Settings** | Light, dark or system theme; currency and number format; accounts; custom categories; JSON backup and restore; clear all data |

## How the money model works

- **All money is integer cents** (`Cents = number`). Percent rules use basis points, and parsing
  never goes through floats (`src/lib/money.ts`).
- **Balances are derived, not stored.** Account balances come from opening balances plus
  transactions. Pot balances come from payday allocations, pot transfers and transactions
  tagged with a pot (`src/lib/ledger.ts`). Edits, deletes and undo always stay consistent.
- **Available to spend** = total balance − the positive balances of Bills and Savings pots.
  Spending pots (such as Free Spending or Groceries) count as spendable.
- **"Resets monthly":** a payday from an income source with *Start a fresh month* turned on first sweeps
  leftover Bills and Spending pot balances back to available, then refills them by the rules. The reset
  is recorded on the payday, so you can inspect and undo it.
- **Rule order:** fixed and percent rules run top to bottom. When money runs out, lower rules are
  capped (and you get a warning). Remainder rules always run last.

## Project layout

```
src/
  lib/          pure domain logic (no React)
    types.ts        data model
    money.ts        cents formatting and parsing
    distribution.ts salary-split engine
    ledger.ts       derived balances and report calculations
    ops.ts          pure state transitions (payday, recurring, auto-payday)
    importer.ts     CSV import, exporters.ts CSV/XLSX export
  data/seed.ts  sample data (generated relative to today)
  store/        Zustand store, actions, undo, toasts, persistence adapter
  components/   UI primitives, transaction form, charts, dialogs
  pages/        screens
```

## Adding a backend later (Supabase or Firebase)

Persistence goes through one interface in `src/store/storage.ts`:

```ts
interface StorageAdapter { load(): Promise<AppData | null>; save(d: AppData): Promise<void>; clear(): Promise<void> }
```

Every collection in `AppData` is an array of records with a stable string `id` and an
`updatedAt` timestamp, so each one maps directly onto a table or Firestore collection (use
`bigint` for cents). The suggested approach: keep IndexedDB as the local cache, add a `SupabaseAdapter`,
sync records changed since the last sync, and merge per record by `updatedAt`. Add auth in
front of the adapter. The domain logic in `src/lib` doesn't need to change.
