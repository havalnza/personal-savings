import { HandCoins, X } from 'lucide-react'
import { useState } from 'react'
import type { BucketWeek, LineChange } from '../lib/weeks'
import { useColor, useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { BorrowSheet } from './BorrowSheet'
import { IconBadge, Money, ProgressBar, cx } from './ui'
import { t, tr } from '../lib/i18n'

function changeText(c: LineChange, potName: (id?: string) => string) {
  if (c.kind === 'borrowed') return t('borrowed from Week {n}', { n: c.otherWeek ?? '' })
  if (c.kind === 'lent') return t('lent to Week {n}', { n: c.otherWeek ?? '' })
  if (c.kind === 'carry') return t('left over from Week {n}', { n: c.otherWeek ?? '' })
  return t('from {pot}', { pot: potName(c.potId) })
}

/**
 * One row per plan line: icon, name, "X left of Y" and a bar.
 * `canBorrow` (the current week) shows a button to get more money when it runs low.
 */
export function WeekLines({ lines, compact, canBorrow, lastWeek }: { lines: BucketWeek[]; compact?: boolean; canBorrow?: boolean; lastWeek?: boolean }) {
  const color = useColor()
  const fmt = useMoney()
  const data = useData()
  const [borrowFor, setBorrowFor] = useState<string | null>(null)
  const potName = (id?: string) => data.pots.find((p) => p.id === id)?.name ?? t('Pot')
  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {lines.map(({ bucket, spent, left, amount, changes }) => {
        const over = left < 0
        const low = !over && amount > 0 && left < amount * 0.25
        const c = color(bucket.color)
        return (
          <div key={bucket.id} className="flex items-start gap-3">
            <IconBadge icon={bucket.icon} color={c} size={compact ? 34 : 38} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium">{bucket.name}</span>
                <span className={cx('shrink-0 text-sm font-semibold whitespace-nowrap', over ? 'text-bad' : 'text-ink')}>
                  {tr(over ? '{a} over' : '{a} left', { a: <Money value={Math.abs(left)} /> })}
                </span>
              </div>
              <ProgressBar value={amount > 0 ? spent / amount : spent > 0 ? 1 : 0} color={over ? 'var(--bad)' : c} className="mt-1.5" />
              <div className="mt-1 text-xs text-faint">
                {tr('Spent {a} of {b}', { a: <Money value={spent} />, b: <Money value={amount} /> })}
              </div>
              {changes.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {changes.map((ch, i) => (
                    <span
                      key={ch.id ?? `c${i}`}
                      className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', ch.amount > 0 ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn')}
                    >
                      <bdi className="num">{ch.amount > 0 ? '+' : '−'}{fmt(Math.abs(ch.amount))}</bdi> {changeText(ch, potName)}
                      {ch.id && (
                        <button
                          type="button"
                          aria-label={t('Undo')}
                          className="-me-0.5 cursor-pointer rounded-full p-0.5 opacity-70 hover:opacity-100"
                          onClick={() => actions.deleteBorrow(ch.id!)}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
              {canBorrow && (over || low) && (
                <button
                  type="button"
                  onClick={() => setBorrowFor(bucket.id)}
                  className={cx(
                    'mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition hover:brightness-95',
                    over ? 'bg-bad-soft text-bad' : 'bg-accent-soft text-accent-ink',
                  )}
                >
                  <HandCoins size={14} /> {t(lastWeek ? (over ? 'Ran out? Take money from a pot' : 'Running low? Take money from a pot') : over ? 'Ran out? Borrow from next week' : 'Running low? Borrow from next week')}
                </button>
              )}
            </div>
          </div>
        )
      })}
      {canBorrow && <BorrowSheet open={!!borrowFor} bucketId={borrowFor} onClose={() => setBorrowFor(null)} />}
    </div>
  )
}
