import { ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Timer, Trash2, Users, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CountdownBlocks, CountdownText, startsInText, useToday } from '../components/Countdown'
import { FundWeeklyCard } from '../components/WeeklyFunding'
import { TransactionRow } from '../components/TransactionRow'
import { WeekLines } from '../components/WeekLines'
import { WeeklyAmountsForm, WeeklyAmountsSheet, needsWeeklyAmounts } from '../components/WeeklyAmounts'
import { Button, Card, Empty, Field, IconButton, Input, Money, PageHeader, Sheet, Toggle, cx } from '../components/ui'
import { format, monthLabel, parseISO } from '../lib/dates'
import { uid } from '../lib/id'
import { centsToInput, parseMoney } from '../lib/money'
import { PALETTE } from '../lib/palette'
import type { Account, Category, Pot, WeeklyBucket } from '../lib/types'
import { periodOf, shiftPeriod, weeklyReport, type Period, type WeekReport } from '../lib/weeks'
import { useData } from '../store/hooks'
import { actions } from '../store/store'
import { t, tr } from '../lib/i18n'

type Maps = { cats: Map<string, Category>; pots: Map<string, Pot>; accounts: Map<string, Account> }

export const range = (w: { start: string; end: string }) =>
  `${format(parseISO(w.start), w.start.slice(0, 7) === w.end.slice(0, 7) ? 'd' : 'd MMM')} – ${format(parseISO(w.end), 'd MMM')}`

export default function Weeks() {
  const data = useData()
  const today = useToday()
  const [anchor, setAnchor] = useState(today)
  const [editing, setEditing] = useState(false)
  const [amountsOpen, setAmountsOpen] = useState(false)
  const setup = needsWeeklyAmounts(data)
  const period: Period = useMemo(() => periodOf(data, anchor), [data, anchor])
  const weeks = useMemo(() => weeklyReport(data, period, today), [data, period, today])
  const go = (dir: 1 | -1) => setAnchor(shiftPeriod(data, period, dir).start)
  const periodLabel = period.salary
    ? `${format(parseISO(period.start), 'd MMM')} – ${format(parseISO(period.end), 'd MMM yyyy')}`
    : monthLabel(period.start.slice(0, 7), 'long')
  const buckets = data.settings.weekly?.buckets ?? []
  const maps = useMemo(
    () => ({
      cats: new Map(data.categories.map((c) => [c.id, c])),
      pots: new Map(data.pots.map((p) => [p.id, p])),
      accounts: new Map(data.accounts.map((a) => [a.id, a])),
    }),
    [data.categories, data.pots, data.accounts],
  )
  const thisWeek = weeks.find((w) => today >= w.start && today <= w.end)
  // Plan for the month: weekly amounts plus money added from pots (borrowing and carry-over only move money between weeks)
  const monthPlan = weeks.reduce((s, w) => s + w.lines.reduce((x, l) => x + l.bucket.amount + l.changes.filter((c) => c.kind === 'pot').reduce((y, c) => y + c.amount, 0), 0), 0)
  const monthSpent = weeks.reduce((s, w) => s + w.lines.reduce((x, l) => x + l.spent, 0), 0)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Weekly plan"
        subtitle={period.salary ? 'From one salary to the next, in 4 weeks with the same money each week' : 'Your month in 4 weeks, with the same money for each week'}
        actions={
          <>
            {!setup && <Button size="sm" variant="primary" onClick={() => setAmountsOpen(true)}><Wallet size={15} /> {t('Change amounts')}</Button>}
            <Button size="sm" onClick={() => setEditing(true)}><Pencil size={15} /> {t('Edit plan')}</Button>
          </>
        }
      />

      <div className="mb-4 flex items-center justify-between">
        <IconButton label="Previous month" onClick={() => go(-1)}><ChevronLeft size={20} className="rtl:-scale-x-100" /></IconButton>
        <div className="text-center">
          <div className="font-semibold">{periodLabel}</div>
          {buckets.length > 0 && (
            <div className="text-xs text-muted">
              {tr('Spent {a} of {b}', { a: <Money value={monthSpent} />, b: <Money value={monthPlan} /> })}
            </div>
          )}
        </div>
        <IconButton label="Next month" onClick={() => go(1)}><ChevronRight size={20} className="rtl:-scale-x-100" /></IconButton>
      </div>

      {!setup && buckets.length > 0 && thisWeek && (
        <CountdownBlocks end={thisWeek.end} className="mb-4" label={t('Week {n} ends in', { n: thisWeek.index + 1 })} />
      )}

      {!setup && <FundWeeklyCard className="mb-4" />}

      {!setup && buckets.length > 0 && (
        <Card className="mb-4 px-4 py-1">
          <Toggle
            checked={!!data.settings.weekly?.carryOver}
            onChange={(carryOver) => actions.saveWeeklyPlan({ buckets, carryOver })}
            label="Move leftover money to the next week"
            description="When a week ends with money left, the next week gets it too"
          />
        </Card>
      )}

      {setup ? (
        <Card className="p-5">
          <h2 className="font-semibold">{t('Set your weekly money')}</h2>
          <p className="mt-0.5 mb-4 text-sm text-muted">{t('Your weeks start on salary day. Choose how much you want to spend each week.')}</p>
          <WeeklyAmountsForm submitLabel="Start my weekly plan" />
        </Card>
      ) : buckets.length === 0 ? (
        <Card>
          <Empty title="No weekly plan yet" action={<Button variant="primary" onClick={() => setEditing(true)}><Plus size={16} /> {t('Make a plan')}</Button>}>
            {t('Choose how much you want to spend each week, for example personal cash and car gas.')}
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4">
          {weeks.map((w) => (
            <WeekCard key={w.start} week={w} today={today} maps={maps} />
          ))}
        </div>
      )}

      <PlanForm open={editing} onClose={() => setEditing(false)} />
      <WeeklyAmountsSheet open={amountsOpen} onClose={() => setAmountsOpen(false)} />
    </div>
  )
}

function WeekCard({ week, today, maps }: { week: WeekReport; today: string; maps: Maps }) {
  const [open, setOpen] = useState(false)
  const now = today >= week.start && today <= week.end
  const past = today > week.end
  return (
    <Card className={cx('p-5', now && 'border-accent ring-1 ring-accent')}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <div className="font-semibold">{t('Week {n}', { n: week.index + 1 })}</div>
          <div className="text-xs text-muted">
            {range(week)}
            {week.days !== 7 && ` (${t('{n} days', { n: week.days })})`}
          </div>
        </div>
        {now ? (
          <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-white dark:text-[#0b0d12]">{t('This week')}</span>
        ) : past ? (
          <span className="text-xs text-faint">{t('Finished')}</span>
        ) : (
          <span className="text-xs text-faint">{startsInText(week.start, today)}</span>
        )}
      </div>

      {now && (
        <div className="-mt-2 mb-4 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
          <Timer size={13} />
          <CountdownText end={week.end} />
        </div>
      )}

      {week.lines.length > 1 && (
        <div className="mb-4 flex items-baseline justify-between gap-2 rounded-xl bg-elev px-3 py-2.5">
          <span className="text-sm font-medium">{t('Week total')}</span>
          <span className="text-end text-sm">
            <span className={cx('font-semibold', week.total.left < 0 ? 'text-bad' : 'text-ink')}>
              {tr(week.total.left < 0 ? '{a} over' : '{a} left', { a: <Money value={Math.abs(week.total.left)} /> })}
            </span>
            <span className="text-faint"> · {tr('of {a}', { a: <Money value={week.total.amount} /> })}</span>
          </span>
        </div>
      )}

      <WeekLines lines={week.lines} canBorrow={now} lastWeek={week.index === 3} />

      {week.byOthers.length > 0 && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-elev px-3 py-2 text-xs text-muted">
          <Users size={14} className="mt-0.5 shrink-0" />
          <span>
            {t('Paid with family cards:')}{' '}
            {week.byOthers.map((o, i) => (
              <span key={o.holder}>
                {i > 0 && t(', ')}
                {o.holder} <Money value={o.amount} className="font-medium text-ink" />
              </span>
            ))}
          </span>
        </div>
      )}

      {week.transactions.length > 0 && (
        <>
          <button type="button" onClick={() => setOpen((v) => !v)} className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1 py-1 text-sm font-medium text-accent" aria-expanded={open}>
            {t(open ? 'Hide {n} expenses' : 'Show {n} expenses', { n: week.transactions.length })}
            <ChevronDown size={16} className={cx('transition', open && 'rotate-180')} />
          </button>
          {open && (
            <div className="-mx-2 mt-1">
              {week.transactions.map((t) => (
                <TransactionRow key={t.id} tx={t} {...maps} showDate={format(parseISO(t.date), 'EEE d')} />
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  )
}

interface Draft {
  id: string
  name: string
  icon: string
  color: string
  amount: string
  categoryIds: string[]
}

function PlanForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData()
  const [rows, setRows] = useState<Draft[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    setRows((data.settings.weekly?.buckets ?? []).map((b) => ({ ...b, amount: centsToInput(b.amount) })))
    setError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const cats = data.categories.filter((c) => c.kind === 'expense')
  const update = (id: string, patch: Partial<Draft>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const add = () =>
    setRows((r) => [...r, { id: uid('wk'), name: '', icon: 'wallet', color: PALETTE[(r.length + 1) % PALETTE.length].light, amount: '', categoryIds: [] }])

  const save = () => {
    const buckets: WeeklyBucket[] = []
    for (const r of rows) {
      if (!r.name.trim()) return setError(t('Give every line a name'))
      const amount = parseMoney(r.amount)
      if (amount == null || amount < 0) return setError(t('Enter a weekly amount for {name}', { name: r.name }))
      if (r.categoryIds.length === 0) return setError(t('Pick at least one category for {name}', { name: r.name }))
      buckets.push({ id: r.id, name: r.name.trim(), icon: r.icon, color: r.color, amount, categoryIds: r.categoryIds })
    }
    actions.saveWeeklyPlan({ buckets })
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Edit weekly plan"
      footer={
        <div>
          {error && <p className="mb-2 text-sm font-medium text-bad">{t(error)}</p>}
          <Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Save plan')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">{t('Each line gets this much every week. Expenses in the categories you pick count towards it.')}</p>
        {rows.map((r) => {
          const usedElsewhere = new Set(rows.filter((x) => x.id !== r.id).flatMap((x) => x.categoryIds))
          return (
            <div key={r.id} className="space-y-3 rounded-2xl border border-line p-4">
              <div className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1fr_9rem_auto]">
                <Field label="Name" className="col-span-2 sm:col-span-1">
                  <Input value={r.name} placeholder="e.g. Personal cash" onChange={(e) => update(r.id, { name: e.target.value })} />
                </Field>
                <Field label="Each week">
                  <Input inputMode="decimal" value={r.amount} placeholder="30,000" onChange={(e) => update(r.id, { amount: e.target.value })} />
                </Field>
                <IconButton label={t('Remove')} className="mb-1 hover:text-bad" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}>
                  <Trash2 size={16} />
                </IconButton>
              </div>
              <div>
                <div className="mb-2 text-[13px] font-medium text-muted">{t('Counts these categories')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {cats.map((c) => {
                    const on = r.categoryIds.includes(c.id)
                    const taken = !on && usedElsewhere.has(c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={taken}
                        title={taken ? t('Already in another line') : undefined}
                        onClick={() => update(r.id, { categoryIds: on ? r.categoryIds.filter((x) => x !== c.id) : [...r.categoryIds, c.id] })}
                        className={cx(
                          'cursor-pointer rounded-full border px-3 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-40',
                          on ? 'border-accent bg-accent-soft font-medium text-accent-ink' : 'border-line text-muted hover:bg-elev',
                        )}
                      >
                        {c.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
        <Button className="w-full" onClick={add}><Plus size={16} /> {t('Add a line')}</Button>
      </div>
    </Sheet>
  )
}
