import type { AppData, Cents, Debt } from './types'

export const debtPaid = (d: Debt): Cents => d.payments.reduce((s, p) => s + p.amount, 0)
export const debtLeft = (d: Debt): Cents => Math.max(0, d.amount - debtPaid(d))
export const isSettled = (d: Debt) => debtLeft(d) === 0

/** What people still owe you, and what you still owe them. */
export function debtTotals(data: AppData) {
  let owedToMe = 0
  let iOwe = 0
  let open = 0
  for (const d of data.debts ?? []) {
    const left = debtLeft(d)
    if (!left) continue
    open++
    if (d.direction === 'lent') owedToMe += left
    else iOwe += left
  }
  return { owedToMe, iOwe, open }
}

/** Names used before, most recent first (for the "Who?" suggestions). */
export function debtPeople(data: AppData): string[] {
  const seen = new Set<string>()
  for (const d of [...(data.debts ?? [])].sort((a, b) => b.createdAt - a.createdAt)) seen.add(d.person)
  return [...seen]
}
