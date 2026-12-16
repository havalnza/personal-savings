import type { BucketWeek } from '../lib/weeks'
import { useColor } from '../store/hooks'
import { IconBadge, Money, ProgressBar, cx } from './ui'
import { tr } from '../lib/i18n'

/** One row per plan line: icon, name, "X left of Y" and a bar. */
export function WeekLines({ lines, compact }: { lines: BucketWeek[]; compact?: boolean }) {
  const color = useColor()
  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {lines.map(({ bucket, spent, left }) => {
        const over = left < 0
        const c = color(bucket.color)
        return (
          <div key={bucket.id} className="flex items-center gap-3">
            <IconBadge icon={bucket.icon} color={c} size={compact ? 34 : 38} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium">{bucket.name}</span>
                <span className={cx('shrink-0 text-sm font-semibold whitespace-nowrap', over ? 'text-bad' : 'text-ink')}>
                  {tr(over ? '{a} over' : '{a} left', { a: <Money value={Math.abs(left)} /> })}
                </span>
              </div>
              <ProgressBar value={bucket.amount > 0 ? spent / bucket.amount : spent > 0 ? 1 : 0} color={over ? 'var(--bad)' : c} className="mt-1.5" />
              <div className="mt-1 text-xs text-faint">
                {tr('Spent {a} of {b}', { a: <Money value={spent} />, b: <Money value={bucket.amount} /> })}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
