import { useEffect, useMemo, useState } from 'react'
import { t } from '../lib/i18n'
import { potBalances } from '../lib/ledger'
import { centsToInput, currencySymbol, parseMoney } from '../lib/money'
import { periodOf, weeklyPotMap, weeklyReport } from '../lib/weeks'
import { useColor, useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { useToday } from './Countdown'
import { Button, IconBadge, Input, Sheet, cx } from './ui'

/** Get more money for this week of a weekly line: borrow from a later week, or take it from a pot. */
export function BorrowSheet({ open, onClose, bucketId }: { open: boolean; onClose: () => void; bucketId: string | null }) {
  const data = useData()
  const fmt = useMoney()
  const color = useColor()
  const today = useToday()
  const weeks = useMemo(() => weeklyReport(data, periodOf(data, today), today), [data, today])
  const balances = useMemo(() => potBalances(data), [data])
  const now = weeks.findIndex((w) => today >= w.start && today <= w.end)
  const line = bucketId && now >= 0 ? weeks[now].lines.find((l) => l.bucket.id === bucketId) : undefined
  const later = line ? weeks.slice(now + 1).map((w) => ({ w, l: w.lines.find((x) => x.bucket.id === bucketId)! })).filter((x) => x.l && x.l.left > 0) : []
  const weeklyPots = weeklyPotMap(data.settings.weekly?.buckets ?? [])
  const pots = data.pots.filter((p) => !p.archived && !weeklyPots.has(p.id) && (balances.get(p.id) ?? 0) > 0)

  const [source, setSource] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open || !line) return
    setSource(later[0] ? `w:${later[0].w.index}` : pots[0] ? `p:${pots[0].id}` : '')
    setAmount(line.left < 0 ? centsToInput(-line.left) : '')
    setError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bucketId])
  if (!line) return null

  const v = parseMoney(amount) ?? 0
  const fromWeek = source.startsWith('w:') ? later.find((x) => `w:${x.w.index}` === source) : undefined
  const fromPot = source.startsWith('p:') ? pots.find((p) => `p:${p.id}` === source) : undefined
  const available = fromWeek ? fromWeek.l.left : fromPot ? balances.get(fromPot.id) ?? 0 : 0
  const sym = currencySymbol(data.settings.currency, data.settings.locale)

  const save = () => {
    if (!v || v <= 0) return setError(t('Enter an amount'))
    if (!fromWeek && !fromPot) return setError(t('Choose where the money comes from'))
    if (v > available) return setError(t('That is more than it has ({a})', { a: fmt(available) }))
    actions.borrowForWeek({ bucketId: line.bucket.id, toWeek: weeks[now].start, fromWeek: fromWeek?.w.start, fromPotId: fromPot?.id, amount: v })
    onClose()
  }

  const chip = (active: boolean) =>
    cx('flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-start transition', active ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line hover:bg-elev')

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('More money for {name}', { name: line.bucket.name })}
      footer={
        <div>
          {error && <p className="mb-2 text-sm font-medium text-bad">{error}</p>}
          <Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Borrow')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          {line.left < 0
            ? t('You spent {a} more than this week had.', { a: fmt(-line.left) })
            : t('This week has {a} left.', { a: fmt(line.left) })}
        </p>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-muted">{t('How much?')}</span>
          <span className="flex items-center gap-2">
            <Input inputMode="decimal" autoFocus value={amount} placeholder="0" className="num text-lg font-semibold" onChange={(e) => { setAmount(e.target.value.replace(/[^\d.,]/g, '')); setError('') }} />
            <span className="shrink-0 text-sm text-muted">{sym}</span>
          </span>
        </label>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">{t('Take it from')}</div>
          {later.length > 0 && (
            <div className="mb-3 grid grid-cols-2 gap-2">
              {later.map(({ w, l }) => (
                <button key={w.index} type="button" aria-pressed={source === `w:${w.index}`} className={chip(source === `w:${w.index}`)} onClick={() => { setSource(`w:${w.index}`); setError('') }}>
                  <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent-ink">{w.index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{t('Week {n}', { n: w.index + 1 })}</span>
                    <span className="block truncate text-[11px] text-faint">{t('{a} left', { a: fmt(l.left) })}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {later.length === 0 && <p className="mb-2 text-xs text-muted">{t('This is the last week before your salary, so the money has to come from a pot.')}</p>}
          {pots.length > 0 && (
            <>
              <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-faint uppercase">{t('Pots')}</div>
              <div className="grid grid-cols-2 gap-2">
                {pots.map((p) => (
                  <button key={p.id} type="button" aria-pressed={source === `p:${p.id}`} className={chip(source === `p:${p.id}`)} onClick={() => { setSource(`p:${p.id}`); setError('') }}>
                    <IconBadge icon={p.icon} color={color(p.color)} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{p.name}</span>
                      <span className="block truncate text-[11px] text-faint">{fmt(balances.get(p.id) ?? 0)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {v > 0 && (fromWeek || fromPot) && (
            <p className={cx('mt-3 text-xs', v > available ? 'font-medium text-bad' : 'text-muted')}>
              {fromWeek
                ? t('Week {n} will have {a} instead of {b}.', { n: fromWeek.w.index + 1, a: fmt(fromWeek.l.amount - v), b: fmt(fromWeek.l.amount) })
                : t('After this, {name} will have {a} left', { name: fromPot!.name, a: fmt(available - v) })}
            </p>
          )}
        </div>
      </div>
    </Sheet>
  )
}
