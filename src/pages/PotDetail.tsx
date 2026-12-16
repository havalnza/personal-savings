import { ask } from '../components/Confirm'
import { ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight, Banknote, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { POT_TYPE_LABEL } from '../components/PotCard'
import { MoveMoney, PotForm } from '../components/PotForms'
import { Button, Card, EmojiBadge, Empty, IconButton, Money, ProgressBar, SectionTitle, cx } from '../components/ui'
import { format, parseISO, shortDate } from '../lib/dates'
import { goalPlan, potBalances } from '../lib/ledger'
import type { Cents, ISODate } from '../lib/types'
import { useColor, useData, useMoney, useSettings } from '../store/hooks'
import { actions } from '../store/store'
import { useUI } from '../store/ui'

interface Move {
  key: string
  date: ISODate
  label: string
  sub: string
  amount: Cents
  icon: 'in' | 'out' | 'move' | 'pay'
  onClick?: () => void
}

export default function PotDetail() {
  const { id } = useParams()
  const data = useData()
  const nav = useNavigate()
  const fmt = useMoney()
  const { hideBalance } = useSettings()
  const color = useColor()
  const openTx = useUI((s) => s.openTxForm)
  const [editing, setEditing] = useState(false)
  const [moving, setMoving] = useState<null | 'in' | 'out'>(null)
  const pot = data.pots.find((p) => p.id === id)
  const balances = useMemo(() => potBalances(data), [data])

  const moves = useMemo<Move[]>(() => {
    if (!pot) return []
    const out: Move[] = []
    const pots = new Map(data.pots.map((p) => [p.id, p]))
    const cats = new Map(data.categories.map((c) => [c.id, c]))
    const srcs = new Map(data.incomeSources.map((s) => [s.id, s]))
    for (const pd of data.paydays) {
      const src = srcs.get(pd.incomeSourceId)
      for (const r of pd.resets) if (r.potId === pot.id) out.push({ key: pd.id + 'r', date: pd.date, label: 'New month reset', sub: 'Leftover returned to available', amount: -r.amount, icon: 'move', onClick: () => nav(`/paydays/${pd.id}`) })
      for (const a of pd.allocations) if (a.potId === pot.id) out.push({ key: pd.id + 'a', date: pd.date, label: `Payday · ${src?.name ?? 'Income'}`, sub: 'Distributed by your rules', amount: a.amount, icon: 'pay', onClick: () => nav(`/paydays/${pd.id}`) })
    }
    for (const pt of data.potTransfers) {
      if (pt.toPotId === pot.id) out.push({ key: pt.id, date: pt.date, label: pt.fromPotId ? `From ${pots.get(pt.fromPotId)?.name}` : 'Added from available', sub: pt.note ?? 'Moved in', amount: pt.amount, icon: 'move' })
      if (pt.fromPotId === pot.id) out.push({ key: pt.id + 'o', date: pt.date, label: pt.toPotId ? `To ${pots.get(pt.toPotId)?.name}` : 'Back to available', sub: pt.note ?? 'Moved out', amount: -pt.amount, icon: 'move' })
    }
    for (const t of data.transactions) {
      if (t.potId !== pot.id) continue
      const cat = t.categoryId ? cats.get(t.categoryId) : undefined
      out.push({ key: t.id, date: t.date, label: t.merchant || cat?.name || 'Transaction', sub: `${cat?.emoji ?? ''} ${cat?.name ?? ''}`, amount: t.type === 'expense' ? -t.amount : t.amount, icon: t.type === 'expense' ? 'out' : 'in', onClick: () => openTx({ tx: t }) })
    }
    return out.sort((a, b) => b.date.localeCompare(a.date))
  }, [data, pot, nav, openTx])

  const history = useMemo(() => {
    const asc = [...moves].reverse()
    const pts: { date: string; balance: number }[] = []
    let bal = 0
    for (const m of asc) {
      bal += m.amount
      const last = pts[pts.length - 1]
      if (last && last.date === m.date) last.balance = bal
      else pts.push({ date: m.date, balance: bal })
    }
    return pts.map((p) => ({ ...p, value: p.balance / 100 }))
  }, [moves])

  if (!pot) return <Card><Empty title="Pot not found" action={<Button onClick={() => nav('/pots')}>All pots</Button>} /></Card>
  const balance = balances.get(pot.id) ?? 0
  const c = color(pot.color)
  const plan = goalPlan(pot, balance)
  const ratio = pot.goal ? balance / pot.goal : 0

  const remove = async () => {
    if (!(await ask({ title: `Delete “${pot.name}”?`, message: 'Its transactions are kept but no longer linked to a pot. Its rules are removed from your income sources.', confirmLabel: 'Delete pot', danger: true }))) return
    actions.deletePot(pot.id)
    nav('/pots')
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link to="/pots" className="flex items-center gap-1 text-sm font-medium text-muted hover:text-ink"><ArrowLeft size={16} /> Pots</Link>
        <div className="flex gap-1">
          <IconButton label="Edit pot" onClick={() => setEditing(true)}><Pencil size={18} /></IconButton>
          <IconButton label="Delete pot" onClick={remove} className="hover:text-bad"><Trash2 size={18} /></IconButton>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="p-5 sm:p-6" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${c} 14%, transparent), transparent 70%)` }}>
          <div className="flex items-center gap-3">
            <EmojiBadge emoji={pot.emoji} color={c} size={52} />
            <div>
              <h1 className="text-xl font-bold tracking-tight">{pot.name}</h1>
              <span className="text-sm text-muted">{POT_TYPE_LABEL[pot.type]} pot</span>
            </div>
          </div>
          <Money value={balance} className={cx('mt-4 block text-4xl font-bold tracking-tight', balance < 0 && 'text-bad')} />
          {pot.goal ? (
            <div className="mt-4">
              <ProgressBar value={ratio} color={c} className="h-2.5" animate />
              <div className="mt-2 flex justify-between text-sm text-muted">
                <span className="num">{Math.round(Math.max(0, ratio) * 100)}% {pot.type === 'savings' ? 'saved' : 'of target'}</span>
                <span>
                  {pot.type === 'savings' ? 'Goal' : 'Monthly target'} <Money value={pot.goal} noCents className="font-semibold text-ink" />
                </span>
              </div>
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => setMoving('in')}><Plus size={15} /> Add money</Button>
            <Button size="sm" onClick={() => setMoving('out')}><ArrowLeftRight size={15} /> Move out</Button>
            <Button size="sm" onClick={() => openTx({ type: 'expense', potId: pot.id })}><ArrowUpRight size={15} /> Spend from pot</Button>
          </div>
        </div>
        {pot.type === 'savings' && plan && (
          <div className="flex items-start gap-3 border-t border-line px-5 py-4 text-sm sm:px-6">
            <Target size={18} className="mt-0.5 shrink-0 text-accent" />
            <div>
              {plan.reached ? (
                <span className="font-medium text-good">Goal reached! 🎉 You could move the extra to another pot.</span>
              ) : plan.overdue ? (
                <span>The target date has passed — <Money value={plan.left} className="font-semibold" /> still to go. Pick a new date?</span>
              ) : plan.perMonth != null ? (
                <span>
                  You need to save <Money value={plan.perMonth} className="font-semibold" />/month to hit this goal by{' '}
                  <span className="font-semibold">{format(parseISO(pot.targetDate!), 'd MMMM yyyy')}</span>{' '}
                  <span className="text-muted">({plan.months} month{plan.months === 1 ? '' : 's'}, <Money value={plan.left} /> to go)</span>
                </span>
              ) : (
                <span>
                  <Money value={plan.left} className="font-semibold" /> to go. <button className="cursor-pointer font-medium text-accent" onClick={() => setEditing(true)}>Add a target date</button> to see a monthly plan.
                </span>
              )}
            </div>
          </div>
        )}
      </Card>

      {history.length > 1 && (
        <Card className="p-5">
          <SectionTitle>Balance over time</SectionTitle>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="potfill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={c} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={c} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="date" tickFormatter={(d) => format(parseISO(d), 'MMM')} tick={{ fontSize: 11, fill: 'var(--faint)' }} axisLine={false} tickLine={false} minTickGap={30} />
                <YAxis hide={hideBalance} tickFormatter={(v) => fmt(v * 100, { compact: true, noCents: true })} tick={{ fontSize: 11, fill: 'var(--faint)' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  cursor={{ stroke: 'var(--line)' }}
                  content={({ active, payload }) =>
                    active && payload?.length ? (
                      <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-lg">
                        <div className="text-xs text-muted">{shortDate(payload[0].payload.date)}</div>
                        <div className="num font-semibold">{hideBalance ? '••••' : fmt(payload[0].payload.balance)}</div>
                      </div>
                    ) : null
                  }
                />
                <Area type="stepAfter" dataKey="value" stroke={c} strokeWidth={2} fill="url(#potfill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card className="p-3 sm:p-4">
        <SectionTitle className="px-2 pt-1">Activity</SectionTitle>
        {moves.length === 0 ? (
          <Empty icon="🪙" title="Nothing here yet">Money added by paydays, transfers and spending from this pot shows up here.</Empty>
        ) : (
          moves.slice(0, 80).map((m) => {
            const Icon = m.icon === 'pay' ? Banknote : m.icon === 'in' ? ArrowDownLeft : m.icon === 'out' ? ArrowUpRight : ArrowLeftRight
            return (
              <button key={m.key} onClick={m.onClick} disabled={!m.onClick} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition enabled:cursor-pointer enabled:hover:bg-elev">
                <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-xl', m.amount >= 0 ? 'bg-good-soft text-good' : 'bg-elev text-muted')}>
                  <Icon size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{m.label}</div>
                  <div className="truncate text-xs text-faint">{shortDate(m.date)} · {m.sub}</div>
                </div>
                <Money value={m.amount} sign className={cx('text-sm font-semibold', m.amount > 0 && 'text-good')} />
              </button>
            )
          })
        )}
      </Card>

      <PotForm open={editing} onClose={() => setEditing(false)} pot={pot} />
      <MoveMoney open={moving !== null} onClose={() => setMoving(null)} from={moving === 'in' ? null : pot.id} to={moving === 'in' ? pot.id : undefined} balances={balances} />
    </div>
  )
}
