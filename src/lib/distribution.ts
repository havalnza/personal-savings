import { percentOf } from './money'
import type { AllocationRule, Cents, ID, RuleKind } from './types'

export interface DistLine {
  ruleId?: ID
  potId: ID
  kind: RuleKind | 'manual'
  value: number
  requested: Cents
  amount: Cents
  capped: boolean
}

export interface DistResult {
  lines: DistLine[]
  /** What fixed + percent rules ask for (remainder excluded). */
  requested: Cents
  allocated: Cents
  unallocated: Cents
  /** How much the fixed + percent rules exceed the income by (0 if they fit). */
  overBy: Cents
}

/**
 * Split an income across pots.
 *
 * Rules run in the order given (priority). Fixed amounts and percentages (of the full
 * income) are taken first; if money runs out, lower-priority rules are capped. Any
 * "remainder" rules then share what's left equally (the last one absorbs rounding).
 */
export function computeDistribution(amount: Cents, rules: AllocationRule[]): DistResult {
  let remaining = Math.max(0, amount)
  const lines: DistLine[] = []
  let requested = 0
  for (const r of rules) {
    if (r.kind === 'remainder') continue
    const want = r.kind === 'fixed' ? r.value : percentOf(amount, r.value)
    requested += want
    const give = Math.min(want, remaining)
    remaining -= give
    lines.push({ ruleId: r.id, potId: r.potId, kind: r.kind, value: r.value, requested: want, amount: give, capped: give < want })
  }
  const rem = rules.filter((r) => r.kind === 'remainder')
  if (rem.length) {
    const share = Math.floor(remaining / rem.length)
    rem.forEach((r, i) => {
      const give = i === rem.length - 1 ? remaining - share * (rem.length - 1) : share
      lines.push({ ruleId: r.id, potId: r.potId, kind: 'remainder', value: 0, requested: give, amount: give, capped: false })
    })
    remaining = 0
  }
  const allocated = lines.reduce((t, l) => t + l.amount, 0)
  return { lines, requested, allocated, unallocated: amount - allocated, overBy: Math.max(0, requested - amount) }
}

/** Merge lines that target the same pot (two rules can feed one pot). */
export function mergeByPot(lines: { potId: ID; amount: Cents }[]): { potId: ID; amount: Cents }[] {
  const m = new Map<ID, Cents>()
  for (const l of lines) m.set(l.potId, (m.get(l.potId) ?? 0) + l.amount)
  return [...m.entries()].filter(([, a]) => a !== 0).map(([potId, amount]) => ({ potId, amount }))
}
