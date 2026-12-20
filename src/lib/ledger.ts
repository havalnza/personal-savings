/**
 * Pure, derived calculations over AppData. Nothing here mutates state, so the same
 * functions will work unchanged once data comes from a backend.
 */
import { currentMonthKey, daysBetween, monthKey, monthKeyOffset, todayISO } from './dates'
import type { AppData, Cents, Category, ID, ISODate, Pot, Transaction } from './types'

export function accountBalances(data: AppData, upTo?: ISODate): Map<ID, Cents> {
  const m = new Map<ID, Cents>()
  for (const a of data.accounts) m.set(a.id, a.openingBalance)
  for (const t of data.transactions) {
    if (upTo && t.date > upTo) continue
    if (t.type === 'income') m.set(t.accountId, (m.get(t.accountId) ?? 0) + t.amount)
    else if (t.type === 'expense') m.set(t.accountId, (m.get(t.accountId) ?? 0) - t.amount)
    else if (t.type === 'transfer') {
      m.set(t.accountId, (m.get(t.accountId) ?? 0) - t.amount)
      if (t.toAccountId) m.set(t.toAccountId, (m.get(t.toAccountId) ?? 0) + t.amount)
    }
  }
  // Lending takes money out of an account, borrowing puts it in; repayments go the other way.
  // This is not spending or income, so it only changes balances.
  const add = (id: ID | undefined, v: Cents) => id && m.has(id) && m.set(id, (m.get(id) ?? 0) + v)
  for (const d of data.debts ?? []) {
    const sign = d.direction === 'lent' ? -1 : 1
    if (!(upTo && d.date > upTo)) add(d.accountId, sign * d.amount)
    for (const p of d.payments) if (!(upTo && p.date > upTo)) add(p.accountId, -sign * p.amount)
  }
  return m
}

/** Accounts that belong to someone else (family cards); not part of your money. */
export function othersAccountIds(data: AppData): Set<ID> {
  return new Set(data.accounts.filter((a) => a.holder).map((a) => a.id))
}

export function totalBalance(data: AppData, upTo?: ISODate): Cents {
  const others = othersAccountIds(data)
  let t = 0
  for (const [id, v] of accountBalances(data, upTo)) if (!others.has(id)) t += v
  return t
}

export function potBalances(data: AppData, upTo?: ISODate): Map<ID, Cents> {
  const m = new Map<ID, Cents>()
  for (const p of data.pots) m.set(p.id, 0)
  const add = (id: ID | null | undefined, v: Cents) => {
    if (!id || !m.has(id)) return
    m.set(id, (m.get(id) ?? 0) + v)
  }
  for (const pd of data.paydays) {
    if (upTo && pd.date > upTo) continue
    for (const r of pd.resets) add(r.potId, -r.amount)
    for (const a of pd.allocations) add(a.potId, a.amount)
  }
  for (const pt of data.potTransfers) {
    if (upTo && pt.date > upTo) continue
    add(pt.fromPotId, -pt.amount)
    add(pt.toPotId, pt.amount)
  }
  // Lending from a pot takes money out of it; borrowing into a pot adds to it; repayments reverse that
  for (const d of data.debts ?? []) {
    const sign = d.direction === 'lent' ? -1 : 1
    if (!(upTo && d.date > upTo)) add(d.potId, sign * d.amount)
    for (const p of d.payments) if (!(upTo && p.date > upTo)) add(p.potId, -sign * p.amount)
  }
  const others = othersAccountIds(data)
  for (const t of data.transactions) {
    if (!t.potId || (upTo && t.date > upTo) || others.has(t.accountId)) continue
    if (t.type === 'expense') add(t.potId, -t.amount)
    else if (t.type === 'income') add(t.potId, t.amount)
  }
  return m
}

/** Money set aside = positive balances in Bills and Savings pots. Spending pots count as spendable. */
export function setAsideTotal(data: AppData, balances = potBalances(data)): Cents {
  let t = 0
  for (const p of data.pots) {
    if (p.archived || p.type === 'spending') continue
    t += Math.max(0, balances.get(p.id) ?? 0)
  }
  return t
}

export function monthTransactions(data: AppData, key: string): Transaction[] {
  return data.transactions.filter((t) => monthKey(t.date) === key)
}

export interface MonthTotals {
  income: Cents
  expense: Cents
  net: Cents
}

export function monthTotals(data: AppData, key: string, upToDay?: number): MonthTotals {
  let income = 0
  let expense = 0
  for (const t of data.transactions) {
    if (monthKey(t.date) !== key) continue
    if (upToDay && Number(t.date.slice(8, 10)) > upToDay) continue
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expense += t.amount
  }
  return { income, expense, net: income - expense }
}

export function spendingByCategory(data: AppData, key: string, upToDay?: number): Map<ID, Cents> {
  const m = new Map<ID, Cents>()
  for (const t of data.transactions) {
    if (t.type !== 'expense' || monthKey(t.date) !== key) continue
    if (upToDay && Number(t.date.slice(8, 10)) > upToDay) continue
    const k = t.categoryId ?? 'uncategorized'
    m.set(k, (m.get(k) ?? 0) + t.amount)
  }
  return m
}

export interface MonthPoint {
  key: string
  income: Cents
  expense: Cents
  net: Cents
  savingsRate: number | null // 0..1, null when no income
  netWorth: Cents
}

export function monthlySeries(data: AppData, months: number, endKey = currentMonthKey()): MonthPoint[] {
  const out: MonthPoint[] = []
  for (let i = months - 1; i >= 0; i--) {
    const key = monthKeyOffset(endKey, -i)
    const tot = monthTotals(data, key)
    const nextFirst = monthKeyOffset(key, 1) + '-01'
    // end-of-month balance (or today's, for the current month)
    const endDate = key === currentMonthKey() ? todayISO() : prevDay(nextFirst)
    out.push({
      key,
      income: tot.income,
      expense: tot.expense,
      net: tot.net,
      savingsRate: tot.income > 0 ? tot.net / tot.income : null,
      netWorth: totalBalance(data, endDate),
    })
  }
  return out
}

function prevDay(iso: ISODate): ISODate {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() - 1)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function topMerchants(data: AppData, fromKey: string, toKey: string, limit = 6) {
  const m = new Map<string, { name: string; total: Cents; count: number; categoryId?: ID }>()
  for (const t of data.transactions) {
    if (t.type !== 'expense') continue
    const k = monthKey(t.date)
    if (k < fromKey || k > toKey) continue
    const name = (t.merchant || '').trim()
    if (!name) continue
    const key = name.toLowerCase()
    const cur = m.get(key) ?? { name, total: 0, count: 0, categoryId: t.categoryId }
    cur.total += t.amount
    cur.count += 1
    m.set(key, cur)
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, limit)
}

/** How much per month is needed to reach a pot's goal by its target date. */
export function goalPlan(pot: Pot, balance: Cents, today = todayISO()) {
  if (!pot.goal || pot.goal <= 0) return null
  const left = Math.max(0, pot.goal - balance)
  if (left === 0) return { left: 0, perMonth: 0, months: 0, reached: true, overdue: false }
  if (!pot.targetDate) return { left, perMonth: null, months: null, reached: false, overdue: false }
  const days = daysBetween(today, pot.targetDate)
  if (days <= 0) return { left, perMonth: left, months: 0, reached: false, overdue: true }
  const months = Math.max(1, Math.ceil(days / 30.44))
  return { left, perMonth: Math.ceil(left / months), months, reached: false, overdue: false }
}

export interface BudgetStatus {
  category: Category
  spent: Cents
  limit: Cents
  ratio: number
  level: 'ok' | 'warn' | 'over'
}

export function budgetStatuses(data: AppData, key = currentMonthKey()): BudgetStatus[] {
  const spent = spendingByCategory(data, key)
  return data.categories
    .filter((c) => c.kind === 'expense' && c.monthlyLimit && c.monthlyLimit > 0)
    .map((c) => {
      const s = spent.get(c.id) ?? 0
      const limit = c.monthlyLimit!
      const ratio = s / limit
      return { category: c, spent: s, limit, ratio, level: ratio >= 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok' } as BudgetStatus
    })
    .sort((a, b) => b.ratio - a.ratio)
}

export function categoryMap(data: AppData): Map<ID, Category> {
  return new Map(data.categories.map((c) => [c.id, c]))
}
