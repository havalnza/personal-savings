import { AlertTriangle, CheckCircle2, Pause, Pencil, Play, Plus, Trash2, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { RecurringForm } from '../components/RecurringForm'
import { Button, Card, IconBadge, Empty, IconButton, Input, Money, PageHeader, ProgressBar, SectionTitle, StatusPill, cx } from '../components/ui'
import { addDays, addMonths, advance, daysBetween, format, nextPayDate, parseISO, toISO, todayISO } from '../lib/dates'
import { computeDistribution } from '../lib/distribution'
import { budgetStatuses, potBalances } from '../lib/ledger'
import { centsToInput, parseMoney } from '../lib/money'
import type { Recurring } from '../lib/types'
import { useColor, useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { t, tr } from '../lib/i18n'

const FREQ = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' }

function LimitEditor({ value, onSave, onCancel }: { value?: number; onSave: (c: number | undefined) => void; onCancel: () => void }) {
  const [v, setV] = useState(centsToInput(value))
  const commit = () => {
    const c = parseMoney(v)
    onSave(c && c > 0 ? c : undefined)
  }
  return (
    <div className="flex items-center gap-2">
      <Input autoFocus inputMode="decimal" className="h-9 w-28 text-sm" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') onCancel() }} placeholder="Limit" />
      <Button size="sm" variant="primary" onClick={commit}>{t('Save')}</Button>
    </div>
  )
}

export default function Budgets() {
  const data = useData()
  const fmt = useMoney()
  const color = useColor()
  const [editing, setEditing] = useState<string | null>(null)
  const [editingTotal, setEditingTotal] = useState(false)
  const [recForm, setRecForm] = useState<{ open: boolean; item?: Recurring }>({ open: false })
  const statuses = useMemo(() => budgetStatuses(data), [data])
  const unbudgeted = data.categories.filter((c) => c.kind === 'expense' && !c.monthlyLimit)
  const pots = useMemo(() => new Map(data.pots.map((p) => [p.id, p])), [data.pots])
  const cats = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories])
  const balances = useMemo(() => potBalances(data), [data])
  const totalLimits = statuses.reduce((t, s) => t + s.limit, 0)

  const upcoming = useMemo(() => {
    const today = todayISO()
    const until = toISO(addDays(new Date(), 30))
    const out: { r: Recurring; date: string }[] = []
    for (const r of data.recurring) {
      if (!r.active || r.type !== 'expense') continue
      let d = r.nextDate
      let guard = 0
      while (d <= until && guard++ < 10) {
        if (d >= today && (!r.endDate || d <= r.endDate)) out.push({ r, date: d })
        d = advance(d, r.frequency)
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date))
  }, [data.recurring])
  const upcomingTotal = upcoming.reduce((t, u) => t + u.r.amount, 0)

  // Running "is the pot enough" check, in date order, including paydays expected before each bill
  const coverage = useMemo(() => {
    const left = new Map(balances)
    const until = toISO(addDays(new Date(), 31))
    type Ev = { date: string; kind: 0 | 1; i?: number; src?: (typeof data.incomeSources)[number] }
    const events: Ev[] = upcoming.map((u, i) => ({ date: u.date, kind: 1, i }))
    for (const src of data.incomeSources) {
      if (!src.payDay || !src.expectedAmount) continue
      for (let m = 0; m < 2; m++) {
        const d = toISO(nextPayDate(src.payDay, addMonths(new Date(), m)))
        if (d <= until && !events.some((e) => e.kind === 0 && e.src === src && e.date === d)) events.push({ date: d, kind: 0, src })
      }
    }
    // Paydays sort before bills on the same date
    events.sort((a, b) => a.date.localeCompare(b.date) || a.kind - b.kind)
    const out: (number | null)[] = upcoming.map(() => null)
    for (const e of events) {
      if (e.kind === 0 && e.src) {
        if (e.src.resetPots) for (const p of data.pots) if (p.type !== 'savings') left.set(p.id, 0)
        for (const l of computeDistribution(e.src.expectedAmount!, e.src.rules).lines) left.set(l.potId, (left.get(l.potId) ?? 0) + l.amount)
      } else if (e.i != null) {
        const u = upcoming[e.i]
        if (!u.r.potId) continue
        const before = left.get(u.r.potId) ?? 0
        left.set(u.r.potId, before - u.r.amount)
        out[e.i] = before >= u.r.amount ? 0 : u.r.amount - Math.max(0, before)
      }
    }
    return out
  }, [upcoming, balances, data.incomeSources, data.pots])

  return (
    <div className="space-y-6">
      <PageHeader title="Budgets & bills" subtitle={format(new Date(), 'MMMM yyyy')} />

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm text-muted">{t('Overall monthly budget')}</div>
            {editingTotal ? (
              <LimitEditor value={data.settings.monthlyBudget} onCancel={() => setEditingTotal(false)} onSave={(c) => { actions.updateSettings({ monthlyBudget: c ?? 0 }); setEditingTotal(false) }} />
            ) : (
              <button className="flex cursor-pointer items-center gap-2 text-2xl font-bold" onClick={() => setEditingTotal(true)}>
                <Money value={data.settings.monthlyBudget} noCents always /> <Pencil size={15} className="text-faint" />
              </button>
            )}
          </div>
          <div className="text-end text-sm text-muted">
            {tr('Category limits add up to {a}', { a: <Money value={totalLimits} noCents always className="font-semibold text-ink" /> })}
          </div>
        </div>
      </Card>

      <section>
        <SectionTitle>{t('Category budgets')}</SectionTitle>
        <Card className="divide-y divide-line">
          {statuses.length === 0 && <Empty title="No budgets yet">{t('Set a monthly limit on a category below.')}</Empty>}
          {statuses.map((s) => {
            const barColor = s.level === 'over' ? 'var(--bad)' : s.level === 'warn' ? 'var(--warn)' : color(s.category.color)
            return (
              <div key={s.category.id} className="p-4">
                <div className="flex items-center gap-3">
                  <IconBadge icon={s.category.icon} color={color(s.category.color)} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{s.category.name}</span>
                      {s.level === 'over' && <StatusPill level="over"><XCircle size={12} /> {t('Over budget')}</StatusPill>}
                      {s.level === 'warn' && <StatusPill level="warn"><AlertTriangle size={12} /> {Math.round(s.ratio * 100)}% used</StatusPill>}
                    </div>
                    <div className="text-sm text-muted">
                      {tr('{a} of {b}', { a: <Money value={s.spent} always />, b: <Money value={s.limit} noCents always /> })}
                      <span className="text-faint"> · {s.limit - s.spent >= 0 ? tr('{a} left', { a: <Money value={s.limit - s.spent} always /> }) : tr('{a} over', { a: <Money value={s.spent - s.limit} always /> })}</span>
                    </div>
                  </div>
                  {editing === s.category.id ? null : (
                    <IconButton label={`Edit ${s.category.name} budget`} onClick={() => setEditing(s.category.id)}><Pencil size={16} /></IconButton>
                  )}
                </div>
                {editing === s.category.id ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <LimitEditor value={s.limit} onCancel={() => setEditing(null)} onSave={(c) => { actions.setBudget(s.category.id, c); setEditing(null) }} />
                    <Button size="sm" variant="ghost" className="text-bad" onClick={() => { actions.setBudget(s.category.id, undefined); setEditing(null) }}>{t('Remove budget')}</Button>
                  </div>
                ) : (
                  <div className="relative mt-3">
                    <ProgressBar value={s.ratio} color={barColor} animate />
                    <div className="absolute top-[-3px] h-3.5 w-px bg-faint/60" style={{ left: '80%' }} title="80% warning line" />
                  </div>
                )}
              </div>
            )
          })}
        </Card>
        {unbudgeted.length > 0 && (
          <div className="mt-3">
            <div className="mb-2 text-xs font-medium text-faint">{t('Add a budget')}</div>
            <div className="flex flex-wrap gap-2">
              {unbudgeted.map((c) =>
                editing === c.id ? (
                  <div key={c.id} className="flex items-center gap-2 rounded-full border border-accent bg-card py-1 pe-1 ps-3 text-sm">
                    {c.name}
                    <LimitEditor onCancel={() => setEditing(null)} onSave={(v) => { actions.setBudget(c.id, v); setEditing(null) }} />
                  </div>
                ) : (
                  <button key={c.id} onClick={() => setEditing(c.id)} className="flex cursor-pointer items-center gap-1 rounded-full border border-dashed border-line px-3 py-1.5 text-sm text-muted hover:bg-elev">
                    <Plus size={13} /> {c.name}
                  </button>
                ),
              )}
            </div>
          </div>
        )}
      </section>

      <section>
        <SectionTitle action={<span className="text-sm text-muted">{t('Next 30 days')} · <Money value={upcomingTotal} always className="font-semibold text-ink" /></span>}>{t('Upcoming bills')}</SectionTitle>
        <Card className="p-1.5">
          {upcoming.length === 0 ? (
            <Empty title="Nothing due in the next 30 days" />
          ) : (
            upcoming.map((u, i) => {
              const days = daysBetween(todayISO(), u.date)
              const pot = u.r.potId ? pots.get(u.r.potId) : undefined
              const short = coverage[i]
              return (
                <div key={u.r.id + u.date} className="flex items-center gap-3 rounded-xl px-2.5 py-2.5">
                  <div className={cx('flex w-12 shrink-0 flex-col items-center rounded-xl py-1 rtl:w-16', days <= 3 ? 'bg-warn-soft text-warn' : 'bg-elev')}>
                    <span className="text-[10px] leading-tight font-semibold whitespace-nowrap uppercase">{format(parseISO(u.date), 'MMM')}</span>
                    <span className="num text-lg leading-tight font-bold">{format(parseISO(u.date), 'd')}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{u.r.name}</div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-faint">
                      <span>{days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : t('In {n} days', { n: days })}</span>
                      {pot && <span>· {t('from {name}', { name: pot.name })}</span>}
                      {short != null && (short === 0 ? (
                        <span className="flex items-center gap-0.5 text-good"><CheckCircle2 size={12} /> {t('Covered')}</span>
                      ) : (
                        <span className="flex items-center gap-0.5 text-warn"><AlertTriangle size={12} /> {t('Short {amount}', { amount: fmt(short) })}</span>
                      ))}
                    </div>
                  </div>
                  <Money value={u.r.amount} always className="font-semibold" />
                </div>
              )
            })
          )}
        </Card>
      </section>

      <section>
        <SectionTitle action={<Button size="sm" onClick={() => setRecForm({ open: true })}><Plus size={15} /> {t('Add')}</Button>}>{t('Recurring transactions')}</SectionTitle>
        <Card className="p-1.5">
          {data.recurring.length === 0 && <Empty title="No recurring transactions">{t('Rent, subscriptions and gym memberships are added automatically when they’re due.')}</Empty>}
          {[...data.recurring].sort((a, b) => Number(b.active) - Number(a.active) || a.nextDate.localeCompare(b.nextDate)).map((r) => {
            const cat = cats.get(r.categoryId)
            return (
              <div key={r.id} className={cx('flex items-center gap-3 rounded-xl px-2.5 py-2', !r.active && 'opacity-55')}>
                <IconBadge icon={cat?.icon} color={cat ? color(cat.color) : undefined} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{r.name}</div>
                  <div className="truncate text-xs text-faint">
                    {t(FREQ[r.frequency])} · {r.active ? t('next {date}', { date: format(parseISO(r.nextDate), 'd MMM') }) : t('paused')}
                  </div>
                </div>
                <Money value={r.type === 'expense' ? -r.amount : r.amount} always sign={r.type === 'income'} className={cx('text-sm font-semibold', r.type === 'income' && 'text-good')} />
                <div className="flex">
                  <IconButton label={r.active ? 'Pause' : 'Resume'} onClick={() => actions.saveRecurring({ ...r, active: !r.active })}>{r.active ? <Pause size={15} /> : <Play size={15} />}</IconButton>
                  <IconButton label="Edit" onClick={() => setRecForm({ open: true, item: r })}><Pencil size={15} /></IconButton>
                  <IconButton label="Delete" className="hidden hover:text-bad sm:inline-flex" onClick={() => actions.deleteRecurring(r.id)}><Trash2 size={15} /></IconButton>
                </div>
              </div>
            )
          })}
        </Card>
      </section>
      <RecurringForm open={recForm.open} item={recForm.item} onClose={() => setRecForm({ open: false })} />
    </div>
  )
}
