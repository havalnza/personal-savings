import { AlertTriangle, ArrowLeft, Check, ChevronDown, ChevronRight, History, Plus, RotateCcw, Settings2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Donut, type DonutItem } from '../components/AllocationDonut'
import { PaydayWeeklyCard } from '../components/WeeklyFunding'
import { Button, Card, IconBadge, Field, Input, Money, PageHeader, Select, Toggle, cx } from '../components/ui'
import { todayISO } from '../lib/dates'
import { computeDistribution, mergeByPot } from '../lib/distribution'
import { uid } from '../lib/id'
import { centsToInput, currencySymbol, parseMoney } from '../lib/money'
import { computeResets } from '../lib/ops'
import { OTHER_COLOR } from '../lib/palette'
import type { Cents, ID } from '../lib/types'
import { useColor, useData, useIsDark, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { t, tr } from '../lib/i18n'

interface Line {
  key: string
  potId: ID
  label: string
  computed: Cents
  requested: Cents
  capped: boolean
  kind: 'fixed' | 'percent' | 'remainder' | 'manual'
}

export default function Payday() {
  const data = useData()
  const nav = useNavigate()
  const fmt = useMoney()
  const color = useColor()
  const dark = useIsDark()
  const [params] = useSearchParams()
  const sources = data.incomeSources
  const primary = sources.find((s) => s.id === data.settings.primaryIncomeSourceId) ?? sources[0]

  const [step, setStep] = useState<'input' | 'preview' | 'done'>('input')
  const [sourceId, setSourceId] = useState(params.get('source') ?? primary?.id ?? '')
  const source = sources.find((s) => s.id === sourceId)
  const [amountText, setAmountText] = useState(centsToInput(source?.expectedAmount))
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [reset, setReset] = useState(!!source?.resetPots)
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [extras, setExtras] = useState<{ key: string; potId: ID; amount: string }[]>([])
  const [savedId, setSavedId] = useState('')
  const [more, setMore] = useState(false)

  useEffect(() => {
    setAmountText(centsToInput(source?.expectedAmount))
    setReset(!!source?.resetPots)
    setOverrides({})
    setExtras([])
  }, [sourceId]) // eslint-disable-line react-hooks/exhaustive-deps

  const amount = parseMoney(amountText) ?? 0
  const potsById = useMemo(() => new Map(data.pots.map((p) => [p.id, p])), [data.pots])
  const resets = useMemo(() => (reset ? computeResets(data, date) : []), [reset, data, date])
  const resetTotal = resets.reduce((t, r) => t + r.amount, 0)

  const dist = useMemo(() => computeDistribution(amount, source?.rules ?? []), [amount, source])

  // Apply manual adjustments; remainder lines absorb the difference.
  const { lines, total, unallocated } = useMemo(() => {
    const fixedish: Line[] = []
    const rem: Line[] = []
    for (const l of dist.lines) {
      const ruleLabel = l.kind === 'fixed' ? t('Fixed amount') : l.kind === 'percent' ? t('{n}% of income', { n: l.value / 100 }) : t('Whatever is left')
      const line: Line = { key: l.ruleId ?? uid(), potId: l.potId, label: ruleLabel, computed: l.amount, requested: l.requested, capped: l.capped, kind: l.kind }
      ;(l.kind === 'remainder' ? rem : fixedish).push(line)
    }
    const val = (l: Line) => {
      const o = overrides[l.key]
      return o != null ? Math.max(0, parseMoney(o) ?? 0) : l.computed
    }
    const extraLines: Line[] = extras.map((e) => ({ key: e.key, potId: e.potId, label: t('Added manually'), computed: Math.max(0, parseMoney(e.amount) ?? 0), requested: 0, capped: false, kind: 'manual' }))
    let used = fixedish.reduce((t, l) => t + val(l), 0) + extraLines.reduce((t, l) => t + l.computed, 0)
    const remOverridden = rem.filter((l) => overrides[l.key] != null)
    used += remOverridden.reduce((t, l) => t + val(l), 0)
    const free = rem.filter((l) => overrides[l.key] == null)
    const pool = Math.max(0, amount - used)
    const share = free.length ? Math.floor(pool / free.length) : 0
    free.forEach((l, i) => (l.computed = i === free.length - 1 ? pool - share * (free.length - 1) : share))
    const all = [...fixedish, ...rem, ...extraLines].map((l) => ({ ...l, computed: overrides[l.key] != null && l.kind !== 'manual' ? val(l) : l.computed }))
    const tot = all.reduce((t, l) => t + l.computed, 0)
    return { lines: all, total: tot, unallocated: amount - tot }
  }, [dist, overrides, extras, amount])

  const adjusted = Object.keys(overrides).length > 0 || extras.length > 0
  const overAllocated = unallocated < 0

  const donutItems: DonutItem[] = [
    ...mergeByPot(lines.map((l) => ({ potId: l.potId, amount: l.computed }))).map((m) => {
      const p = potsById.get(m.potId)
      return { key: m.potId, name: p?.name ?? t('Pot'), icon: p?.icon, color: color(p?.color ?? '#888'), value: m.amount }
    }),
    ...(unallocated > 0 ? [{ key: 'unallocated', name: t('Not split (stays in your balance)'), color: dark ? OTHER_COLOR.dark : OTHER_COLOR.light, value: unallocated }] : []),
  ]

  const confirm = () => {
    if (!source || amount <= 0 || overAllocated) return
    const id = actions.recordPayday({
      incomeSourceId: source.id,
      amount,
      date,
      note: note.trim() || undefined,
      reset,
      allocations: mergeByPot(lines.map((l) => ({ potId: l.potId, amount: l.computed }))),
    })
    setSavedId(id)
    setStep('done')
  }

  if (!sources.length) {
    return (
      <div>
        <PageHeader title="Payday" />
        <Card className="p-6 text-center">
          <p className="text-muted">{t('Add an income source first, with the rules for splitting it.')}</p>
          <Button variant="primary" className="mt-4" onClick={() => nav('/income')}>{t('Set up income')}</Button>
        </Card>
      </div>
    )
  }

  if (step === 'done') {
    return (
      <div className="mx-auto max-w-lg pt-6 text-center">
        <div className="anim-pop mx-auto flex size-20 items-center justify-center rounded-full bg-good-soft text-good">
          <Check size={40} strokeWidth={2.5} />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight">{t('Payday saved')}</h1>
        <p className="mt-1 text-muted">
          {tr('{a} from {name} was split across {n} pots.', { a: <Money value={amount} always className="font-semibold text-ink" />, name: source?.name ?? '', n: lines.filter((l) => l.computed > 0).length })}
        </p>
        <Card className="mt-6 p-2 text-start">
          {mergeByPot(lines.map((l) => ({ potId: l.potId, amount: l.computed }))).map((m, i) => {
            const p = potsById.get(m.potId)!
            return (
              <div key={m.potId} className="anim-pop flex items-center gap-3 px-3 py-2" style={{ animationDelay: `${i * 60}ms` }}>
                <IconBadge icon={p.icon} color={color(p.color)} size={32} />
                <span className="flex-1 truncate text-sm font-medium">{p.name}</span>
                <Money value={m.amount} sign always className="text-sm font-semibold text-good" />
              </div>
            )
          })}
        </Card>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => nav(`/paydays/${savedId}`)}>{t('View record')}</Button>
          <Button variant="primary" onClick={() => nav('/')}>{t('Back home')}</Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={step === 'input' ? 'Payday' : 'Your split'}
        subtitle={step === 'input' ? 'Enter the money you received and it will be split into your pots.' : 'Check the amounts, change any of them, then save.'}
        actions={
          step === 'input' ? (
            <Link to="/paydays">
              <Button size="sm"><History size={15} /> {t('History')}</Button>
            </Link>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setStep('input')}><ArrowLeft size={15} className="rtl:-scale-x-100" /> {t('Back')}</Button>
          )
        }
      />

      {step === 'input' && (
        <div className="mx-auto max-w-lg space-y-5">
          <Card className="p-5">
            {sources.length > 1 && (
              <Field label="From">
                <Select value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                  {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
            )}
            <div className="mt-5 text-center text-sm font-medium text-muted">{t('How much did you receive?')}</div>
            <div className="mt-1 flex items-baseline justify-center gap-2">
              <span className="text-2xl font-semibold text-good">{currencySymbol(data.settings.currency, data.settings.locale)}</span>
              <input
                inputMode="decimal"
                aria-label="Amount received"
                style={{ width: `${Math.max(3, amountText.length) + 0.6}ch` }}
                className="num max-w-full bg-transparent text-center text-5xl font-bold tracking-tight text-good outline-none placeholder:text-line"
                placeholder="0"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && amount > 0 && setStep('preview')}
              />
            </div>
            {source?.expectedAmount ? (
              <p className="mt-1 text-center text-xs text-faint">{tr('Usually {a}', { a: <Money value={source.expectedAmount} always /> })}</p>
            ) : null}

            <button type="button" onClick={() => setMore((v) => !v)} className="mt-5 flex w-full cursor-pointer items-center justify-between rounded-xl bg-elev px-4 py-3 text-sm font-medium" aria-expanded={more}>
              {t('More options')}
              <ChevronDown size={18} className={cx('transition', more && 'rotate-180')} />
            </button>
            {more && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Date">
                    <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  </Field>
                  <Field label="Note">
                    <Input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
                  </Field>
                </div>
                <Toggle
                  checked={reset}
                  onChange={setReset}
                  label="Start a new month"
                  description="Leftover money in bills and spending pots goes back to your balance before the pots are refilled"
                />
                <Link to={`/income?edit=${source?.id}`} className="flex items-center gap-1.5 text-sm font-medium text-accent">
                  <Settings2 size={15} /> {t('Change how this income is split')}
                </Link>
              </div>
            )}
          </Card>

          <Button variant="primary" size="lg" className="w-full" disabled={amount <= 0} onClick={() => setStep('preview')}>
            {t('See the split')} <ChevronRight size={18} className="rtl:-scale-x-100" />
          </Button>
        </div>
      )}

      {step === 'preview' && source && (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="min-w-0 p-5 lg:sticky lg:top-6 lg:col-span-2 lg:self-start">
            <p className="text-center text-sm text-muted">{t('Here’s how this will be split')}</p>
            <p className="text-center text-2xl font-bold tracking-tight">
              <Money value={amount} always />
            </p>
            <div className="mt-4">
              <Donut
                items={donutItems}
                center={<span className="num text-2xl font-bold">{donutItems.filter((d) => d.key !== 'unallocated' && d.value > 0).length}</span>}
                sub={t('pots')}
              />
            </div>
            {/* Proportional flow bar */}
            <div className="mt-5 flex h-3 w-full gap-[2px] overflow-hidden rounded-full">
              {donutItems.filter((d) => d.value > 0).map((d, i) => (
                <div key={d.key} className="anim-grow h-full first:rounded-l-full last:rounded-r-full" title={d.name} style={{ flex: d.value, background: d.color, animationDelay: `${i * 70}ms` }} />
              ))}
            </div>
            <div className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-muted">{t('Goes into pots')}</span><Money value={total} always className="font-semibold" /></div>
              <div className="flex justify-between">
                <span className="text-muted">{t('Stays in your balance')}</span>
                <Money value={unallocated} always className={cx('font-semibold', overAllocated && 'text-bad')} />
              </div>
              {reset && resetTotal !== 0 && (
                <div className="flex justify-between text-faint"><span>{t('Leftovers returned from last month')}</span><Money value={resetTotal} always /></div>
              )}
            </div>
          </Card>

          <div className="min-w-0 space-y-4 lg:col-span-3">
            {dist.overBy > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-warn/30 bg-warn-soft p-3 text-sm text-warn">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">{t('Your split needs more than you received')}</div>
                  <div>
                    {tr('It needs {a}, which is {b} more. The last pots in the list got less. You can change the amounts below.', { a: <Money value={dist.requested} always />, b: <Money value={dist.overBy} always /> })}
                  </div>
                </div>
              </div>
            )}
            {overAllocated && (
              <div className="flex items-start gap-2.5 rounded-xl border border-bad/30 bg-bad-soft p-3 text-sm text-bad">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div>{tr('You’ve split {a} more than you received. Reduce an amount to continue.', { a: <Money value={-unallocated} always /> })}</div>
              </div>
            )}

            <PaydayWeeklyCard
              source={source}
              potIdsInSplit={new Set(lines.map((l) => l.potId))}
              free={amount - lines.filter((l) => l.kind !== 'remainder').reduce((s, l) => s + l.computed, 0)}
              onAdd={(add) => setExtras((x) => [...x, ...add.map((a) => ({ key: uid('x'), potId: a.potId, amount: centsToInput(a.amount) }))])}
            />

            <Card className="p-2">
              {lines.map((l, i) => {
                const p = potsById.get(l.potId)
                const isOverride = overrides[l.key] != null
                return (
                  <div key={l.key} className="anim-pop flex items-center gap-3 rounded-xl px-2 py-2.5" style={{ animationDelay: `${i * 45}ms` }}>
                    <span className="num w-4 text-center text-xs text-faint">{i + 1}</span>
                    <IconBadge icon={p?.icon} color={color(p?.color ?? '#888')} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{p?.name ?? t('Deleted pot')}</div>
                      <div className="flex items-center gap-1.5 text-xs text-faint">
                        {l.label}
                        {l.capped && !isOverride && (
                          <span className="font-medium text-warn">· {t('reduced from {amount}', { amount: fmt(l.requested) })}</span>
                        )}
                        {isOverride && <span className="font-medium text-accent">· {t('adjusted')}</span>}
                      </div>
                    </div>
                    <div className="relative w-28">
                      <Input
                        inputMode="decimal"
                        aria-label={t('Amount for {name}', { name: p?.name ?? '' })}
                        className={cx('num h-10 pe-2 text-right text-sm font-semibold', isOverride && 'border-accent')}
                        value={l.kind === 'manual' ? extras.find((e) => e.key === l.key)?.amount ?? '' : overrides[l.key] ?? centsToInput(l.computed)}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^\d.,]/g, '')
                          if (l.kind === 'manual') setExtras((x) => x.map((ex) => (ex.key === l.key ? { ...ex, amount: v } : ex)))
                          else setOverrides((o) => ({ ...o, [l.key]: v }))
                        }}
                      />
                    </div>
                    {l.kind === 'manual' ? (
                      <button aria-label="Remove" className="cursor-pointer rounded-lg p-1.5 text-faint hover:text-bad" onClick={() => setExtras((x) => x.filter((e) => e.key !== l.key))}>
                        <Trash2 size={16} />
                      </button>
                    ) : isOverride ? (
                      <button aria-label="Reset to rule" title="Reset to rule" className="cursor-pointer rounded-lg p-1.5 text-faint hover:text-ink" onClick={() => setOverrides((o) => { const n = { ...o }; delete n[l.key]; return n })}>
                        <RotateCcw size={16} />
                      </button>
                    ) : (
                      <span className="w-[28px]" />
                    )}
                  </div>
                )
              })}
              <div className="flex flex-wrap items-center gap-2 border-t border-line px-2 pt-3 pb-1">
                <Select
                  className="h-9 flex-1 text-sm"
                  value=""
                  onChange={(e) => e.target.value && setExtras((x) => [...x, { key: uid('x'), potId: e.target.value, amount: '' }])}
                  aria-label="Add a pot to this split"
                >
                  <option value="">{t('+ Add another pot to this split…')}</option>
                  {data.pots.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
                {adjusted && (
                  <Button size="sm" variant="ghost" onClick={() => { setOverrides({}); setExtras([]) }}>
                    <RotateCcw size={14} /> {t('Reset all')}
                  </Button>
                )}
              </div>
            </Card>

            {reset && resets.length > 0 && (
              <details className="rounded-xl border border-line bg-card px-4 py-3 text-sm">
                <summary className="cursor-pointer font-medium">
                  {tr('{a} left over from last month goes back to your balance first', { a: <Money value={resetTotal} always /> })}
                </summary>
                <ul className="mt-2 space-y-1 text-muted">
                  {resets.map((r) => {
                    const p = potsById.get(r.potId)
                    return (
                      <li key={r.potId} className="flex justify-between">
                        <span>{p?.name}</span>
                        <Money value={r.amount} always />
                      </li>
                    )
                  })}
                </ul>
              </details>
            )}

            <div className="flex gap-2">
              <Button size="lg" onClick={() => setStep('input')}><ArrowLeft size={16} className="rtl:-scale-x-100" /> {t('Back')}</Button>
              <Button size="lg" variant="primary" className="flex-1" disabled={overAllocated || amount <= 0} onClick={confirm}>
                <Check size={17} /> {t('Save payday')}
              </Button>
            </div>
            {!source.rules.length && extras.length === 0 && (
              <p className="flex items-center gap-1.5 text-sm text-muted">
                <Plus size={14} /> {t('Tip: add pots above to split this payment manually.')}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
