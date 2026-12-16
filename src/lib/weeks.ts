/**
 * The weekly plan: each month is split into 4 weeks
 *   week 1 = days 1-7, week 2 = 8-14, week 3 = 15-21, week 4 = 22 to the end of the month.
 * Every week gets the same amount for each plan line (e.g. personal cash, car gas).
 * Spending counts towards a line when its category is in that line, whoever's card paid.
 */
import type { AppData, Cents, ID, ISODate, Transaction, WeeklyBucket } from './types'

export interface Week {
  index: number // 0-3
  start: ISODate
  end: ISODate
  days: number
}

export function monthWeeks(key: string): Week[] {
  const [y, m] = key.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const d = (n: number) => `${key}-${String(n).padStart(2, '0')}`
  const ranges: [number, number][] = [[1, 7], [8, 14], [15, 21], [22, last]]
  return ranges.map(([a, b], index) => ({ index, start: d(a), end: d(b), days: b - a + 1 }))
}

export function weekIndexOf(date: ISODate): number {
  const day = Number(date.slice(8, 10))
  return Math.min(3, Math.floor((day - 1) / 7))
}

export interface BucketWeek {
  bucket: WeeklyBucket
  spent: Cents
  left: Cents // negative = over
}

export interface WeekReport extends Week {
  lines: BucketWeek[]
  /** Spending in plan lines paid with someone else's card, by person. */
  byOthers: { holder: string; amount: Cents }[]
  transactions: Transaction[]
}

/** Which plan line each category belongs to (the first line wins if it is in two). */
export function bucketOfCategory(buckets: WeeklyBucket[]): Map<ID, ID> {
  const m = new Map<ID, ID>()
  for (const b of buckets) for (const c of b.categoryIds) if (!m.has(c)) m.set(c, b.id)
  return m
}

export function weeklyReport(data: AppData, key: string): WeekReport[] {
  const buckets = data.settings.weekly?.buckets ?? []
  const byCat = bucketOfCategory(buckets)
  const holders = new Map(data.accounts.filter((a) => a.holder).map((a) => [a.id, a.holder!]))
  const weeks = monthWeeks(key)
  const spent = weeks.map(() => new Map<ID, Cents>())
  const others = weeks.map(() => new Map<string, Cents>())
  const txs: Transaction[][] = weeks.map(() => [])

  for (const t of data.transactions) {
    if (t.type !== 'expense' || !t.date.startsWith(key) || !t.categoryId) continue
    const b = byCat.get(t.categoryId)
    if (!b) continue
    const w = weekIndexOf(t.date)
    spent[w].set(b, (spent[w].get(b) ?? 0) + t.amount)
    txs[w].push(t)
    const h = holders.get(t.accountId)
    if (h) others[w].set(h, (others[w].get(h) ?? 0) + t.amount)
  }

  return weeks.map((w, i) => ({
    ...w,
    lines: buckets.map((bucket) => {
      const s = spent[i].get(bucket.id) ?? 0
      return { bucket, spent: s, left: bucket.amount - s }
    }),
    byOthers: [...others[i]].map(([holder, amount]) => ({ holder, amount })),
    transactions: txs[i].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt)),
  }))
}
