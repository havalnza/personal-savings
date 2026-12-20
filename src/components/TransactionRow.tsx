import { ArrowLeftRight, Paperclip, Repeat } from 'lucide-react'
import type { Account, Category, Pot, Transaction } from '../lib/types'
import { useUI } from '../store/ui'
import { IconBadge, Money, cx } from './ui'
import { useColor, useSettings } from '../store/hooks'
import { isRTL, t } from '../lib/i18n'

export function TransactionRow({
  tx,
  cats,
  pots,
  accounts,
  showDate,
}: {
  tx: Transaction
  cats: Map<string, Category>
  pots: Map<string, Pot>
  accounts: Map<string, Account>
  showDate?: string
}) {
  const open = useUI((s) => s.openTxForm)
  const color = useColor()
  const cat = tx.categoryId ? cats.get(tx.categoryId) : undefined
  const title =
    tx.type === 'transfer'
      ? `${accounts.get(tx.accountId)?.name ?? t('Account')}${isRTL() ? ' ← ' : ' → '}${accounts.get(tx.toAccountId ?? '')?.name ?? t('Account')}`
      : tx.merchant || cat?.name || t('Transaction')
  const holderAcc = tx.type !== 'transfer' ? accounts.get(tx.accountId) : undefined
  const buckets = useSettings().weekly?.buckets
  const line = tx.type === 'expense' && tx.weeklyId ? buckets?.find((b) => b.id === tx.weeklyId) : undefined
  const pot = tx.type === 'expense' && tx.potId && !line ? pots.get(tx.potId) : undefined
  const sub = [tx.type === 'transfer' ? tx.note || t('Between accounts') : cat?.name, line ? t('from {pot}', { pot: line.name }) : pot ? t('from {pot}', { pot: pot.name }) : undefined, holderAcc?.holder ? holderAcc.name : undefined, showDate].filter(Boolean).join(' · ')
  const value = tx.type === 'expense' ? -tx.amount : tx.amount

  return (
    <button
      type="button"
      onClick={() => open({ tx })}
      className="group flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-elev"
    >
      {tx.type === 'transfer' ? (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
          <ArrowLeftRight size={18} />
        </span>
      ) : (
        <IconBadge icon={cat?.icon} color={cat ? color(cat.color) : undefined} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-[15px] font-medium">
          <span className="truncate">{title}</span>
          {tx.recurringId && <Repeat size={12} className="shrink-0 text-faint" aria-label={t('Recurring')} />}
          {tx.receipt && <Paperclip size={12} className="shrink-0 text-faint" aria-label={t('Has receipt')} />}
        </div>
        <div className="truncate text-[13px] text-faint">{sub}</div>
      </div>
      <Money
        value={value}
        sign={tx.type === 'income'}
        className={cx('shrink-0 text-[15px] font-semibold', tx.type === 'income' ? 'text-good' : tx.type === 'transfer' ? 'text-muted' : 'text-ink')}
      />
    </button>
  )
}
