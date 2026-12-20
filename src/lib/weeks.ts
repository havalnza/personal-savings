/**
 * The weekly plan. Your "month" runs from one salary to the next, split into 4 weeks:
 *   week 1 = salary day + 0..6, week 2 = +7..13, week 3 = +14..20, week 4 = +21 until the day before the next salary.
 * The salary day is the day the main income was actually recorded (Payday), or its usual pay day.
 * Without a main income with a pay day, the calendar month is used (1-7, 8-14, 15-21, 22-end).
 * Every week gets the same amount for each plan line (e.g. personal cash, car gas).
 * An expense counts towards the line it was taken from (whoever's card paid). Money taken from a pot
 * comes out of that pot only, not out of the week.
 */
import { addDays, nextPayDate, parseISO, prevPayDate, toISO } from './dates'
import type { AppData, Cents, ID, ISODate, Transaction, WeeklyBucket } from './types'

export interface Period {
  start: ISODate
  end: ISODate
  /** true when the period starts on a salary day; false for a calendar month */
  salary: boolean
}

export interface Week {
  index: number // 0-3
  start: ISODate
  end: ISODate
  days: number
}

const shift = (d: ISODate, n: number) => toISO(addDays(parseISO(d), n))

function mainSalary(data: AppData) {
  const src =
    data.incomeSources.find((s) => s.id === data.settings.primaryIncomeSourceId && s.payDay) ??
    data.incomeSources.find((s) => s.payDay)
  if (!src?.payDay) return null
  const recorded = data.paydays
    .filter((p) => p.incomeSourceId === src.id)
    .map((p) => p.date)
    .sort()
  return { payDay: src.payDay, recorded }
}

/** The salary-to-salary period that contains `date`. */
export function periodOf(data: AppData, date: ISODate): Period {
  const sal = mainSalary(data)
  if (!sal) {
    const key = date.slice(0, 7)
    const [y, m] = key.split('-').map(Number)
    return { start: `${key}-01`, end: `${key}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`, salary: false }
  }
  // Usual pay day on or before the date, or the actual salary if it came in up to 15 days early
  const scheduled = toISO(prevPayDate(sal.payDay, parseISO(date)))
  const lastRecorded = [...sal.recorded].reverse().find((d) => d <= date)
  const start = lastRecorded && lastRecorded >= shift(scheduled, -15) ? lastRecorded : scheduled
  // Ends the day before the next salary (recorded, or expected on the usual pay day)
  const nextRecorded = sal.recorded.find((d) => d > start)
  const nextScheduled = toISO(nextPayDate(sal.payDay, parseISO(shift(start, 10))))
  const next = nextRecorded && nextRecorded <= shift(nextScheduled, 6) ? nextRecorded : nextScheduled
  return { start, end: shift(next, -1), salary: true }
}

export function shiftPeriod(data: AppData, p: Period, dir: 1 | -1): Period {
  return periodOf(data, dir > 0 ? shift(p.end, 1) : shift(p.start, -1))
}

export function periodWeeks(p: Period): Week[] {
  return [0, 1, 2, 3].map((index) => {
    const start = shift(p.start, index * 7)
    const end = index === 3 ? p.end : shift(p.start, index * 7 + 6)
    const days = Math.round((parseISO(end).getTime() - parseISO(start).getTime()) / 86400000) + 1
    return { index, start, end: end < start ? start : end, days: Math.max(1, days) }
  })
}

export interface BucketWeek {
  bucket: WeeklyBucket
  spent: Cents
  left: Cents // negative = over
  /** This week's money for the line: the weekly amount plus or minus borrowing and carry-over. */
  amount: Cents
  /** Why the amount differs from the usual weekly amount. */
  changes: LineChange[]
}

export interface LineChange {
  /** Borrow record id; undefined for carry-over (which can't be undone by itself). */
  id?: ID
  kind: 'borrowed' | 'lent' | 'pot' | 'carry'
  amount: Cents // positive = more money this week
  /** Week number (1-4) on the other side, for borrowed/lent/carry. */
  otherWeek?: number
  potId?: ID
}

export interface WeekReport extends Week {
  lines: BucketWeek[]
  /** All plan lines together for this week. */
  total: { amount: Cents; spent: Cents; left: Cents }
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

/** Pot id → weekly line id, for lines that have their own pot. */
export function weeklyPotMap(buckets: WeeklyBucket[]): Map<ID, ID> {
  return new Map(buckets.filter((b) => b.potId).map((b) => [b.potId!, b.id]))
}

/**
 * How much more each weekly line's pot needs to cover the rest of this salary period
 * (what is left in the current and coming weeks, minus what is already in the pot).
 */
export function weeklyFunding(data: AppData, balances: Map<ID, Cents>, today: ISODate) {
  const weeks = weeklyReport(data, periodOf(data, today))
  const buckets = (data.settings.weekly?.buckets ?? []).filter((b) => b.amount > 0 && b.potId)
  return buckets.map((b) => {
    const need = weeks
      .filter((w) => w.end >= today)
      .reduce((s, w) => s + Math.max(0, w.lines.find((l) => l.bucket.id === b.id)?.left ?? 0), 0)
    const inPot = balances.get(b.potId!) ?? 0
    return { bucket: b, potId: b.potId!, need, inPot, short: Math.max(0, need - inPot) }
  })
}

/** Which weekly plan line an expense counts towards, if any. Money taken from a pot is not weekly money. */
export function bucketOfTx(t: Transaction, byCat: Map<ID, ID>, bucketIds: Set<ID>, potToBucket?: Map<ID, ID>): ID | undefined {
  if (t.type !== 'expense') return undefined
  if (t.weeklyId !== undefined) return t.weeklyId && bucketIds.has(t.weeklyId) ? t.weeklyId : undefined
  // Taken from a weekly line's own pot
  if (t.potId && potToBucket?.has(t.potId)) return potToBucket.get(t.potId)
  // Older records: the "Free Spending" pot was the automatic default, so it still counts
  if (t.potId && t.potId !== 'pot_free') return undefined
  return t.categoryId ? byCat.get(t.categoryId) : undefined
}

export function weeklyReport(data: AppData, period: Period, today: ISODate = toISO(new Date())): WeekReport[] {
  const buckets = data.settings.weekly?.buckets ?? []
  const byCat = bucketOfCategory(buckets)
  const bucketIds = new Set(buckets.map((b) => b.id))
  const potToBucket = weeklyPotMap(buckets)
  const holders = new Map(data.accounts.filter((a) => a.holder).map((a) => [a.id, a.holder!]))
  const weeks = periodWeeks(period)
  const spent = weeks.map(() => new Map<ID, Cents>())
  const others = weeks.map(() => new Map<string, Cents>())
  const txs: Transaction[][] = weeks.map(() => [])

  for (const t of data.transactions) {
    if (t.type !== 'expense' || t.date < period.start || t.date > period.end) continue
    const b = bucketOfTx(t, byCat, bucketIds, potToBucket)
    if (!b) continue
    const w = weeks.findIndex((x) => t.date >= x.start && t.date <= x.end)
    if (w < 0) continue
    spent[w].set(b, (spent[w].get(b) ?? 0) + t.amount)
    txs[w].push(t)
    const h = holders.get(t.accountId)
    if (h) others[w].set(h, (others[w].get(h) ?? 0) + t.amount)
  }

  const weekOf = (d: ISODate) => weeks.findIndex((x) => d >= x.start && d <= x.end)
  const changes = weeks.map(() => new Map<ID, LineChange[]>())
  const addChange = (w: number, bucketId: ID, c: LineChange) => {
    const m = changes[w]
    m.set(bucketId, [...(m.get(bucketId) ?? []), c])
  }
  for (const br of data.weekBorrows ?? []) {
    if (!bucketIds.has(br.bucketId)) continue
    const to = weekOf(br.toWeek)
    if (to < 0) continue
    if (br.fromWeek) {
      const from = weekOf(br.fromWeek)
      if (from < 0) continue
      addChange(to, br.bucketId, { id: br.id, kind: 'borrowed', amount: br.amount, otherWeek: from + 1 })
      addChange(from, br.bucketId, { id: br.id, kind: 'lent', amount: -br.amount, otherWeek: to + 1 })
    } else addChange(to, br.bucketId, { id: br.id, kind: 'pot', amount: br.amount, potId: br.fromPotId })
  }

  const carry = !!data.settings.weekly?.carryOver
  const prevLeft = new Map<ID, Cents>()
  return weeks.map((w, i) => {
    const lines = buckets.map((bucket) => {
      const s = spent[i].get(bucket.id) ?? 0
      const ch = [...(changes[i].get(bucket.id) ?? [])]
      // Carry over what was left in last week, once that week has finished
      const pl = prevLeft.get(bucket.id) ?? 0
      if (carry && i > 0 && weeks[i - 1].end < today && pl > 0) ch.unshift({ kind: 'carry', amount: pl, otherWeek: i })
      const amount = bucket.amount + ch.reduce((x, c) => x + c.amount, 0)
      return { bucket, spent: s, left: amount - s, amount, changes: ch }
    })
    for (const l of lines) prevLeft.set(l.bucket.id, l.left)
    const amount = lines.reduce((s, l) => s + l.amount, 0)
    const sp = lines.reduce((s, l) => s + l.spent, 0)
    return {
      ...w,
      lines,
      total: { amount, spent: sp, left: amount - sp },
      byOthers: [...others[i]].map(([holder, amount]) => ({ holder, amount })),
      transactions: txs[i].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt)),
    }
  })
}

/** This week's report (the week that contains `date`). */
export function currentWeek(data: AppData, date: ISODate): WeekReport {
  const weeks = weeklyReport(data, periodOf(data, date))
  return weeks.find((w) => date >= w.start && date <= w.end) ?? weeks[0]
}
