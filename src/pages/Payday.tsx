import { AlertTriangle, ArrowLeft, Check, ChevronRight, History, Plus, RotateCcw, Settings2, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Donut, type DonutItem } from '../components/AllocationDonut'
import { Button, Card, EmojiBadge, Field, Input, Money, PageHeader, Select, Toggle, cx } from '../components/ui'
import { todayISO } from '../lib/dates'
import { computeDistribution, mergeByPot } from '../lib/distribution'
import { uid } from '../lib/id'
import { centsToInput, currencySymbol, parseMoney } from '../lib/money'
import { computeResets } from '../lib/ops'
import { OTHER_COLOR } from '../lib/palette'
import type { Cents, ID } from '../lib/types'
import { useColor, useData, useIsDark, useMoney } from '../store/hooks'
import { actions } from '../store/store'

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
      const ruleLabel = l.kind === 'fixed' ? 'Fixed amount' : l.kind === 'percent' ? `${l.value / 100}% of income` : 'Whatever is left'
      const line: Line = { key: l.ruleId ?? uid(), potId: l.potId, label: ruleLabel, computed: l.amount, requested: l.requested, capped: l.capped, kind: l.kind }
      ;(l.kind === 'remainder' ? rem : fixedish).push(line)
    }
    const val = (l: Line) => {
      const o = overrides[l.key]
      return o != null ? Math.max(0, parseMoney(o) ?? 0) : l.computed
    }
    const extraLines: Line[] = extras.map((e) => ({ key: e.key, potId: e.potId, label: 'Added manually', computed: Math.max(0, parseMoney(e.amount) ?? 0), requested: 0, capped: false, kind: 'manual' }))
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
      return { key: m.potId, name: p?.name ?? 'Pot', emoji: p?.emoji, color: color(p?.color ?? '#888'), value: m.amount }
    }),
    ...(unallocated > 0 ? [{ key: 'unallocated', name: 'Unallocated (available)', color: dark ? OTHER_COLOR.dark : OTHER_COLOR.light, value: unallocated }] : []),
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
          <p className="text-muted">Add an income source first, with the rules for splitting it.</p>
          <Button variant="primary" className="mt-4" onClick={() => nav('/income')}>Set up income</Button>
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
        <h1 className="mt-5 text-2xl font-bold tracking-tight">Payday done! 🎉</h1>
        <p className="mt-1 text-muted">
          <Money value={amount} always className="font-semibold text-ink" /> from {source?.name} was split across {lines.filter((l) => l.computed > 0).length} pots.
        </p>
        <Card className="mt-6 p-2 text-left">
          {mergeByPot(lines.map((l) => ({ potId: l.potId, amount: l.computed }))).map((m, i) => {
            const p = potsById.get(m.potId)!
            return (
              <div key={m.potId} className="anim-pop flex items-center gap-3 px-3 py-2" style={{ animationDelay: `${i * 60}ms` }}>
                <EmojiBadge emoji={p.emoji} color={color(p.color)} size={32} />
                <span className="flex-1 truncate text-sm font-medium">{p.name}</span>
                <Money value={m.amount} sign always className="text-sm font-semibold text-good" />
              </div>
            )
          })}
        </Card>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => nav(`/paydays/${savedId}`)}>View record</Button>
          <Button variant="primary" onClick={() => nav('/')}>Back home</Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={step === 'input' ? 'Payday' : 'Preview the split'}
        subtitle={step === 'input' ? 'Record income and split it into your pots.' : undefined}
        actions={
          step === 'input' ? (
            <Link to="/paydays">
              <Button size="sm"><History size={15} /> History</Button>
            </Link>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setStep('input')}><ArrowLeft size={15} /> Back</Button>
          )
        }
      />

      {step === 'input' && (
        <div className="mx-auto max-w-2xl space-y-5">
          <div>
            <div className="mb-2 text-[13px] font-medium text-muted">Income source</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {sources.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSourceId(s.id)}
                  className={cx('flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition', s.id === sourceId ? 'border-accent bg-accent-soft' : 'border-line bg-card hover:bg-elev')}
                >
                  <span className="text-2xl">{s.emoji}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{s.name}</span>
                    <span className="block text-xs text-muted">{s.rules.length ? `${s.rules.length} rule${s.rules.length > 1 ? 's' : ''}` : 'No rules'}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Card className="p-5">
            <div className="text-center text-sm font-medium text-muted">Amount received</div>
            <div className="mt-1 flex items-baseline justify-center gap-1">
              <span className="text-3xl font-semibold text-good">{currencySymbol(data.settings.currency, data.settings.locale)}</span>
              <input
                inputMode="decimal"
                aria-label="Amount received"
                style={{ width: `${Math.max(4, amountText.length) + 0.6}ch` }}
                className="num max-w-full bg-transparent text-center text-5xl font-bold tracking-tight text-good outline-none placeholder:text-line"
                placeholder="0.00"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && amount > 0 && setStep('preview')}
              />
            </div>
            {source?.expectedAmount ? (
              <p className="mt-1 text-center text-xs text-faint">
                Usually <Money value={source.expectedAmount} always /> {source.payDay ? `on day ${source.payDay}` : ''}
              </p>
            ) : null}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Date">
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Note">
                <Input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
              </Field>
            </div>
            <div className="mt-4 rounded-xl bg-elev px-3 py-2">
              <Toggle
                checked={reset}
                onChange={setReset}
                label="Start a fresh month for Bills & Spending pots"
                description={
                  reset && resets.length ? (
                    <>
                      Leftover <Money value={resetTotal} always /> from {resets.length} pot{resets.length > 1 ? 's' : ''} goes back to available first
                    </>
                  ) : (
                    'Sweeps leftovers back to available before refilling'
                  )
                }
              />
            </div>
          </Card>

          {source && (
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">Distribution rules</div>
                <Link to={`/income?edit=${source.id}`} className="flex items-center gap-1 text-sm font-medium text-accent">
                  <Settings2 size={15} /> Edit rules
                </Link>
              </div>
              {source.rules.length ? (
                <ol className="mt-2 space-y-1 text-sm">
                  {[...source.rules.filter((r) => r.kind !== 'remainder'), ...source.rules.filter((r) => r.kind === 'remainder')].map((r, i) => {
                    const p = potsById.get(r.potId)
                    return (
                      <li key={r.id} className="flex items-center gap-2 text-muted">
                        <span className="num w-4 text-xs text-faint">{i + 1}</span>
                        <span>{p?.emoji}</span>
                        <span className="flex-1 truncate text-ink">{p?.name}</span>
                        <span className="num">{r.kind === 'fixed' ? fmt(r.value) : r.kind === 'percent' ? `${r.value / 100}%` : 'Remainder'}</span>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <p className="mt-1 text-sm text-muted">No rules — the full amount stays available. You can still split it manually on the next step.</p>
              )}
              {dist.overBy > 0 && amount > 0 && (
                <p className="mt-3 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                  <span>
                    Your rules ask for <Money value={dist.requested} always /> — <Money value={dist.overBy} always /> more than this payment.
                  </span>
                </p>
              )}
            </Card>
          )}

          <Button variant="primary" size="lg" className="w-full" disabled={amount <= 0} onClick={() => setStep('preview')}>
            Preview split <ChevronRight size={18} />
          </Button>
        </div>
      )}

      {step === 'preview' && source && (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="min-w-0 p-5 lg:sticky lg:top-6 lg:col-span-2 lg:self-start">
            <p className="text-center text-sm text-muted">Here’s how your</p>
            <p className="text-center text-2xl font-bold tracking-tight">
              <Money value={amount} always /> <span className="text-base font-medium text-muted">will be split</span>
            </p>
            <div className="mt-4">
              <Donut
                items={donutItems}
                center={<span className="num text-2xl font-bold">{donutItems.filter((d) => d.key !== 'unallocated' && d.value > 0).length}</span>}
                sub="pots"
              />
            </div>
            {/* Proportional flow bar */}
            <div className="mt-5 flex h-3 w-full gap-[2px] overflow-hidden rounded-full">
              {donutItems.filter((d) => d.value > 0).map((d, i) => (
                <div key={d.key} className="anim-grow h-full first:rounded-l-full last:rounded-r-full" title={d.name} style={{ flex: d.value, background: d.color, animationDelay: `${i * 70}ms` }} />
              ))}
            </div>
            <div className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-muted">Into pots</span><Money value={total} always className="font-semibold" /></div>
              <div className="flex justify-between">
                <span className="text-muted">Stays available</span>
                <Money value={unallocated} always className={cx('font-semibold', overAllocated && 'text-bad')} />
              </div>
              {reset && resetTotal !== 0 && (
                <div className="flex justify-between text-faint"><span>Leftovers swept to available</span><Money value={resetTotal} always /></div>
              )}
            </div>
          </Card>

          <div className="min-w-0 space-y-4 lg:col-span-3">
            {dist.overBy > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-warn/30 bg-warn-soft p-3 text-sm text-warn">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">Rules add up to more than this payment</div>
                  <div>
                    They ask for <Money value={dist.requested} always />, which is <Money value={dist.overBy} always /> over. Lower-priority pots were reduced — adjust below if you like.
                  </div>
                </div>
              </div>
            )}
            {overAllocated && (
              <div className="flex items-start gap-2.5 rounded-xl border border-bad/30 bg-bad-soft p-3 text-sm text-bad">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div>You’ve allocated <Money value={-unallocated} always /> more than you received. Reduce an amount to continue.</div>
              </div>
            )}

            <Card className="p-2">
              {lines.map((l, i) => {
                const p = potsById.get(l.potId)
                const isOverride = overrides[l.key] != null
                return (
                  <div key={l.key} className="anim-pop flex items-center gap-3 rounded-xl px-2 py-2.5" style={{ animationDelay: `${i * 45}ms` }}>
                    <span className="num w-4 text-center text-xs text-faint">{i + 1}</span>
                    <EmojiBadge emoji={p?.emoji ?? '❔'} color={color(p?.color ?? '#888')} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{p?.name ?? 'Deleted pot'}</div>
                      <div className="flex items-center gap-1.5 text-xs text-faint">
                        {l.label}
                        {l.capped && !isOverride && (
                          <span className="font-medium text-warn">· reduced from {fmt(l.requested)}</span>
                        )}
                        {isOverride && <span className="font-medium text-accent">· adjusted</span>}
                      </div>
                    </div>
                    <div className="relative w-28">
                      <Input
                        inputMode="decimal"
                        aria-label={`Amount for ${p?.name}`}
                        className={cx('num h-10 pr-2 text-right text-sm font-semibold', isOverride && 'border-accent')}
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
                  <option value="">+ Add another pot to this split…</option>
                  {data.pots.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>
                  ))}
                </Select>
                {adjusted && (
                  <Button size="sm" variant="ghost" onClick={() => { setOverrides({}); setExtras([]) }}>
                    <RotateCcw size={14} /> Reset all
                  </Button>
                )}
              </div>
            </Card>

            {reset && resets.length > 0 && (
              <details className="rounded-xl border border-line bg-card px-4 py-3 text-sm">
                <summary className="cursor-pointer font-medium">
                  Fresh month: sweeping <Money value={resetTotal} always /> of leftovers first
                </summary>
                <ul className="mt-2 space-y-1 text-muted">
                  {resets.map((r) => {
                    const p = potsById.get(r.potId)
                    return (
                      <li key={r.potId} className="flex justify-between">
                        <span>{p?.emoji} {p?.name}</span>
                        <Money value={r.amount} always />
                      </li>
                    )
                  })}
                </ul>
              </details>
            )}

            <div className="flex gap-2">
              <Button size="lg" onClick={() => setStep('input')}><ArrowLeft size={16} /> Back</Button>
              <Button size="lg" variant="primary" className="flex-1" disabled={overAllocated || amount <= 0} onClick={confirm}>
                <Sparkles size={17} /> Confirm & distribute
              </Button>
            </div>
            {!source.rules.length && extras.length === 0 && (
              <p className="flex items-center gap-1.5 text-sm text-muted">
                <Plus size={14} /> Tip: add pots above to split this payment manually.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
