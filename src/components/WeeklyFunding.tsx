import { CalendarDays, Check, Repeat, Send } from 'lucide-react'
import { useMemo } from 'react'
import { t, tr } from '../lib/i18n'
import { uid } from '../lib/id'
import { potBalances, totalBalance } from '../lib/ledger'
import type { ID, IncomeSource } from '../lib/types'
import { weeklyFunding } from '../lib/weeks'
import { useColor, useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { Button, Card, IconBadge, Money, cx } from './ui'
import { useToday } from './Countdown'

const WEEKS = 4

/** Weekly lines that have an amount and their own pot. */
function useWeeklyLines() {
  const data = useData()
  return (data.settings.weekly?.buckets ?? []).filter((b) => b.amount > 0 && b.potId)
}

/**
 * On the payday screen: offer to send the weekly plan's money (amount × 4 weeks) to the weekly pots,
 * just for this payday or on every payday.
 */
export function PaydayWeeklyCard({ source, potIdsInSplit, free, onAdd }: { source: IncomeSource; potIdsInSplit: Set<ID>; free: number; onAdd: (lines: { potId: ID; amount: number }[]) => void }) {
  const color = useColor()
  const lines = useWeeklyLines()
  if (!lines.length) return null
  const missing = lines.filter((b) => !potIdsInSplit.has(b.potId!))
  const total = lines.reduce((s, b) => s + b.amount * WEEKS, 0)
  const done = missing.length === 0
  const missingTotal = missing.reduce((s, b) => s + b.amount * WEEKS, 0)

  const addRules = () => {
    const have = new Set(source.rules.map((r) => r.potId))
    const rules = lines.filter((b) => !have.has(b.potId!)).map((b) => ({ id: uid('rule'), potId: b.potId!, kind: 'fixed' as const, value: b.amount * WEEKS }))
    // Fixed amounts go first so "whatever is left" pots get the rest
    actions.saveIncomeSource({ ...source, rules: [...rules, ...source.rules], updatedAt: Date.now() })
  }

  return (
    <Card className={cx('p-4', !done && 'border-accent')}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink"><CalendarDays size={18} /></span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{t('Your weekly money')}</div>
          <p className="text-sm text-muted">
            {done ? t('Your weekly money is in this split.') : tr('Send {a} to your weekly plan for the next 4 weeks?', { a: <Money value={total} always className="font-semibold text-ink" /> })}
          </p>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {lines.map((b) => (
          <li key={b.id} className="flex items-center gap-2.5 text-sm">
            <IconBadge icon={b.icon} color={color(b.color)} size={28} />
            <span className="min-w-0 flex-1 truncate">
              {b.name} <span className="text-faint">· {tr('{a} × 4 weeks', { a: <Money value={b.amount} always /> })}</span>
            </span>
            <Money value={b.amount * WEEKS} always className="font-semibold" />
            {potIdsInSplit.has(b.potId!) && <Check size={15} className="text-good" />}
          </li>
        ))}
      </ul>
      {!done && (
        <p className={cx('mt-3 text-xs', free < missingTotal ? 'font-medium text-warn' : 'text-muted')}>
          {free < missingTotal
            ? tr('Only {a} is left after your other pots. Lower another pot below to make room.', { a: <Money value={free} always /> })
            : tr('{a} is left after your other pots.', { a: <Money value={free} always /> })}
        </p>
      )}
      {!done && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Button variant="primary" onClick={() => onAdd(missing.map((b) => ({ potId: b.potId!, amount: b.amount * WEEKS })))}>
            <Send size={15} className="rtl:-scale-x-100" /> {t('Send for this payday')}
          </Button>
          <Button onClick={addRules}>
            <Repeat size={15} /> {t('Do this every payday')}
          </Button>
        </div>
      )}
    </Card>
  )
}

/** Weekly plan / Home: when the weekly pots don't hold enough for the rest of the month, offer to fill them. */
export function FundWeeklyCard({ className }: { className?: string }) {
  const data = useData()
  const fmt = useMoney()
  const color = useColor()
  const today = useToday()
  const { rows, free } = useMemo(() => {
    const bal = potBalances(data)
    const inPots = [...bal.values()].reduce((s, v) => s + v, 0)
    return { rows: weeklyFunding(data, bal, today), free: totalBalance(data) - inPots }
  }, [data, today])
  const short = rows.reduce((s, r) => s + r.short, 0)
  if (!rows.length || short <= 0) return null

  return (
    <Card className={cx('border-accent p-5', className)}>
      <h2 className="font-semibold">{t('Fill your weekly money')}</h2>
      <p className="mt-0.5 text-sm text-muted">
        {tr('Your weekly pots need {a} more to last until your next salary.', { a: <Money value={short} always className="font-semibold text-ink" /> })}
      </p>
      <ul className="mt-3 space-y-2">
        {rows.filter((r) => r.short > 0).map((r) => (
          <li key={r.potId} className="flex items-center gap-2.5 text-sm">
            <IconBadge icon={r.bucket.icon} color={color(r.bucket.color)} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{r.bucket.name}</span>
              <span className="block text-xs text-faint">{t('Has {a}, needs {b}', { a: fmt(r.inPot), b: fmt(r.need) })}</span>
            </span>
            <Money value={r.short} always className="font-semibold" />
          </li>
        ))}
      </ul>
      <Button variant="primary" className="mt-4 w-full" onClick={() => actions.fundWeekly(rows.map((r) => ({ potId: r.potId, amount: r.short })))}>
        <Send size={15} className="rtl:-scale-x-100" /> {tr('Move {a} from my balance', { a: <Money value={short} always /> })}
      </Button>
      <p className={cx('mt-2 text-center text-xs', free < short ? 'text-warn' : 'text-faint')}>
        {t(free < short ? 'Only {a} is not in a pot. You can move money out of another pot first.' : 'You have {a} that is not in a pot.', { a: fmt(Math.max(0, free)) })}
      </p>
    </Card>
  )
}
