import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useUI } from '../store/ui'
import type { Cents, Pot } from '../lib/types'
import { useColor } from '../store/hooks'
import { IconBadge, Money, ProgressBar, cx } from './ui'
import { t, tr } from '../lib/i18n'

export const POT_TYPE_LABEL: Record<Pot['type'], string> = {
  bills: 'Bills',
  savings: 'Savings',
  spending: 'Spending',
}

export function PotCard({ pot, balance, compact }: { pot: Pot; balance: Cents; compact?: boolean }) {
  const color = useColor()(pot.color)
  const ratio = pot.goal ? balance / pot.goal : 0
  const openTx = useUI((s) => s.openTxForm)
  return (
    <Link
      to={`/pots/${pot.id}`}
      className={cx(
        'group flex flex-col rounded-2xl border border-line bg-card p-4 transition hover:-translate-y-0.5 hover:shadow-md',
        compact ? 'w-[172px] shrink-0 snap-start' : '',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <IconBadge icon={pot.icon} color={color} size={38} />
        <span className="whitespace-nowrap rounded-full bg-elev px-2 py-0.5 text-[10px] font-semibold tracking-wide text-muted uppercase">{t(POT_TYPE_LABEL[pot.type])}</span>
      </div>
      <div className="mt-3 truncate text-sm font-medium text-muted">{pot.name}</div>
      <Money value={balance} className={cx('text-xl font-bold tracking-tight', balance < 0 && 'text-bad')} />
      <div className="mt-auto pt-3">
        {pot.goal ? (
          <>
            <ProgressBar value={ratio} color={color} />
            <div className="mt-1.5 flex justify-between text-[11px] text-faint">
              <span className="num">{Math.round(Math.max(0, ratio) * 100)}%</span>
              <span>
                {tr('of {a}', { a: <Money value={pot.goal} noCents /> })}
              </span>
            </div>
          </>
        ) : (
          <div className="text-[11px] text-faint">{t('No goal set')}</div>
        )}
        {pot.type !== 'savings' && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              openTx({ type: 'expense', potId: pot.id })
            }}
            className="mt-3 flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent-soft text-sm font-semibold text-accent-ink transition hover:brightness-95"
          >
            <ArrowUpRight size={15} className="rtl:-scale-x-100" /> {t('Spend')}
          </button>
        )}
      </div>
    </Link>
  )
}
