/**
 * Pure state transitions: (AppData, input) → AppData. The store wraps these, and the
 * seed generator reuses them, so sample data goes through exactly the same logic.
 */
import { advance, nextPayDate, parseISO, prevPayDate, toISO } from './dates'
import { computeDistribution, mergeByPot } from './distribution'
import { uid } from './id'
import { potBalances } from './ledger'
import type { Allocation, AppData, Cents, ID, ISODate, Payday, Transaction } from './types'

const now = () => Date.now()

export function makeTransaction(t: Omit<Transaction, 'id' | 'updatedAt' | 'createdAt'> & { id?: ID }): Transaction {
  return { ...t, id: t.id ?? uid('tx'), updatedAt: now(), createdAt: now() }
}

/** Leftover balances to sweep from Bills & Spending pots before a new distribution. */
export function computeResets(data: AppData, asOf?: ISODate): Allocation[] {
  const bal = potBalances(data, asOf)
  return data.pots
    .filter((p) => !p.archived && (p.type === 'bills' || p.type === 'spending'))
    .map((p) => ({ potId: p.id, amount: bal.get(p.id) ?? 0 }))
    .filter((r) => r.amount !== 0)
}

export interface PaydayInput {
  incomeSourceId: ID
  amount: Cents
  date: ISODate
  allocations?: Allocation[] // if omitted, the source's rules are applied
  reset?: boolean // if omitted, the source's resetPots setting is used
  note?: string
  auto?: boolean
}

export function recordPayday(data: AppData, input: PaydayInput): { data: AppData; payday: Payday } {
  const src = data.incomeSources.find((s) => s.id === input.incomeSourceId)
  if (!src) throw new Error('Unknown income source')
  const doReset = input.reset ?? !!src.resetPots
  const resets = doReset ? computeResets(data, input.date) : []
  const allocations =
    input.allocations ??
    mergeByPot(computeDistribution(input.amount, src.rules).lines).map((l) => ({ potId: l.potId, amount: l.amount }))
  const paydayId = uid('pd')
  const tx = makeTransaction({
    type: 'income',
    amount: input.amount,
    date: input.date,
    categoryId: src.categoryId,
    accountId: src.accountId,
    merchant: src.name,
    note: input.note,
    paymentMethod: 'bank',
    paydayId,
  })
  const payday: Payday = {
    id: paydayId,
    updatedAt: now(),
    date: input.date,
    incomeSourceId: src.id,
    amount: input.amount,
    transactionId: tx.id,
    allocations: allocations.filter((a) => a.amount !== 0),
    resets,
    note: input.note,
    auto: input.auto,
  }
  return {
    data: { ...data, transactions: [...data.transactions, tx], paydays: [...data.paydays, payday] },
    payday,
  }
}

export function deletePayday(data: AppData, id: ID): AppData {
  const pd = data.paydays.find((p) => p.id === id)
  if (!pd) return data
  return {
    ...data,
    paydays: data.paydays.filter((p) => p.id !== id),
    transactions: data.transactions.filter((t) => t.id !== pd.transactionId),
  }
}

/** Create any recurring transactions that have come due (up to and including `today`). */
export function processRecurring(data: AppData, today: ISODate): { data: AppData; created: number } {
  let created = 0
  const newTx: Transaction[] = []
  const recurring = data.recurring.map((r) => {
    if (!r.active) return r
    let next = r.nextDate
    let guard = 0
    while (next <= today && (!r.endDate || next <= r.endDate) && guard++ < 400) {
      newTx.push(
        makeTransaction({
          type: r.type,
          amount: r.amount,
          date: next,
          categoryId: r.categoryId,
          potId: r.potId,
          accountId: r.accountId,
          merchant: r.merchant || r.name,
          paymentMethod: r.paymentMethod,
          recurringId: r.id,
        }),
      )
      created++
      next = advance(next, r.frequency)
    }
    return next === r.nextDate ? r : { ...r, nextDate: next, updatedAt: now() }
  })
  if (!created) return { data, created }
  return { data: { ...data, recurring, transactions: [...data.transactions, ...newTx] }, created }
}

/** Record scheduled paydays for sources with auto-deposit on (catches up the latest one only). */
export function processAutoPaydays(data: AppData, today: ISODate): { data: AppData; created: Payday[] } {
  let d = data
  const created: Payday[] = []
  for (const src of data.incomeSources) {
    if (!src.autoDeposit || !src.payDay || !src.expectedAmount) continue
    const due = toISO(prevPayDate(src.payDay, parseISO(today)))
    if (src.lastAutoDate && src.lastAutoDate >= due) continue
    // Skip if the user already recorded this source manually around that date
    const dueTime = parseISO(due).getTime()
    const already = d.paydays.some(
      (p) => p.incomeSourceId === src.id && Math.abs(parseISO(p.date).getTime() - dueTime) <= 6 * 86400000,
    )
    if (!already) {
      const res = recordPayday(d, { incomeSourceId: src.id, amount: src.expectedAmount, date: due, auto: true })
      d = res.data
      created.push(res.payday)
    }
    d = {
      ...d,
      incomeSources: d.incomeSources.map((s) => (s.id === src.id ? { ...s, lastAutoDate: due } : s)),
    }
  }
  return { data: d, created }
}

export function nextPaydayInfo(data: AppData, from = new Date()) {
  const src =
    data.incomeSources.find((s) => s.id === data.settings.primaryIncomeSourceId && s.payDay) ??
    data.incomeSources.find((s) => s.payDay)
  if (!src || !src.payDay) return null
  const date = nextPayDate(src.payDay, from)
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const days = Math.round((date.getTime() - start.getTime()) / 86400000)
  const prev = prevPayDate(src.payDay, new Date(date.getTime() - 86400000))
  const span = Math.max(1, Math.round((date.getTime() - prev.getTime()) / 86400000))
  return { source: src, date: toISO(date), days, progress: 1 - days / span }
}
