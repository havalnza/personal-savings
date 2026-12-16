import { AlertTriangle, Banknote, ChevronRight, Eye, EyeOff, Minus, Moon, Plus, Settings, Sun } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TransactionRow } from '../components/TransactionRow'
import { Button, Card, Empty, IconBadge, IconButton, Money, ProgressBar, cx } from '../components/ui'
import { currentMonthKey, format, shortDate } from '../lib/dates'
import { budgetStatuses, monthTotals, potBalances, setAsideTotal, totalBalance } from '../lib/ledger'
import { nextPaydayInfo } from '../lib/ops'
import { weekIndexOf, weeklyReport } from '../lib/weeks'
import { WeekLines } from '../components/WeekLines'
import { parseISO, todayISO } from '../lib/dates'
import { useColor, useData, useIsDark } from '../store/hooks'
import { actions } from '../store/store'
import { useUI } from '../store/ui'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function Home() {
  const data = useData()
  const dark = useIsDark()
  const color = useColor()
  const nav = useNavigate()
  const openTx = useUI((s) => s.openTxForm)
  const { hideBalance, monthlyBudget } = data.settings

  const stats = useMemo(() => {
    const balance = totalBalance(data)
    const pots = potBalances(data)
    const saved = setAsideTotal(data, pots)
    const month = monthTotals(data, currentMonthKey())
    const recent = [...data.transactions].sort((a, b) => (b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date))).slice(0, 5)
    const over = budgetStatuses(data).filter((b) => b.level === 'over')
    const week = weeklyReport(data, currentMonthKey())[weekIndexOf(todayISO())]
    return { balance, pots, canSpend: balance - saved, month, recent, payday: nextPaydayInfo(data), over, week }
  }, [data])

  const maps = useMemo(
    () => ({
      cats: new Map(data.categories.map((c) => [c.id, c])),
      pots: new Map(data.pots.map((p) => [p.id, p])),
      accounts: new Map(data.accounts.map((a) => [a.id, a])),
    }),
    [data.categories, data.pots, data.accounts],
  )

  const used = monthlyBudget > 0 ? stats.month.expense / monthlyBudget : 0
  const pots = data.pots.filter((p) => !p.archived).sort((a, b) => a.order - b.order)

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{greeting()}</h1>
          <p className="text-sm text-muted">{format(new Date(), 'EEEE, d MMMM')}</p>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label={dark ? 'Light mode' : 'Dark mode'} onClick={() => actions.updateSettings({ theme: dark ? 'light' : 'dark' })}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </IconButton>
          <Link to="/settings" className="lg:hidden" aria-label="Settings">
            <IconButton label="Settings"><Settings size={19} /></IconButton>
          </Link>
        </div>
      </header>

      {/* Balance */}
      <div className="rounded-3xl bg-gradient-to-br from-[#4f46e5] to-[#6d4ce6] p-5 text-white shadow-lg shadow-indigo-500/20 sm:p-6">
        <div className="flex items-center justify-between">
          <span className="text-sm text-white/80">Total balance</span>
          <button
            onClick={() => actions.updateSettings({ hideBalance: !hideBalance })}
            className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium transition hover:bg-white/25"
            aria-pressed={hideBalance}
          >
            {hideBalance ? <Eye size={14} /> : <EyeOff size={14} />}
            {hideBalance ? 'Show' : 'Hide'}
          </button>
        </div>
        <Money value={stats.balance} className="mt-1 block text-[clamp(30px,9vw,44px)] leading-tight font-bold tracking-tight" />
        <div className="mt-4 rounded-2xl bg-white/12 px-4 py-3">
          <div className="text-xs text-white/75">You can spend</div>
          <Money value={stats.canSpend} className="block text-xl font-semibold" />
          <div className="text-xs text-white/65">Your balance minus the money kept in bills and savings pots</div>
        </div>
        {stats.payday && (
          <div className="mt-3 text-sm text-white/85">
            {stats.payday.days === 0 ? 'Payday is today' : `Payday in ${stats.payday.days} day${stats.payday.days === 1 ? '' : 's'}`} · {format(new Date(stats.payday.date + 'T00:00:00'), 'd MMMM')}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { label: 'Add expense', icon: Minus, onClick: () => openTx({ type: 'expense' }) },
          { label: 'Add income', icon: Plus, onClick: () => openTx({ type: 'income' }) },
          { label: 'Payday', icon: Banknote, onClick: () => nav('/payday') },
        ].map((a) => (
          <button
            key={a.label}
            onClick={a.onClick}
            className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-line bg-card px-2 py-4 text-sm font-medium transition hover:bg-elev active:scale-[0.98]"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
              <a.icon size={20} />
            </span>
            {a.label}
          </button>
        ))}
      </div>

      {/* This week */}
      {stats.week.lines.length > 0 && (
        <Card className="p-5">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <div>
              <h2 className="font-semibold">This week</h2>
              <p className="text-xs text-muted">
                Week {stats.week.index + 1} · {format(parseISO(stats.week.start), 'd')} – {format(parseISO(stats.week.end), 'd MMM')}
              </p>
            </div>
            <Link to="/weeks" className="text-sm font-medium text-accent">All 4 weeks</Link>
          </div>
          <WeekLines lines={stats.week.lines} compact />
        </Card>
      )}

      {/* This month */}
      <Card className="p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">This month</h2>
          <Link to="/insights" className="text-sm font-medium text-accent">Reports</Link>
        </div>
        <p className="mt-2 text-sm text-muted">
          You spent <Money value={stats.month.expense} noCents className="font-semibold text-ink" /> of your <Money value={monthlyBudget} noCents /> budget
        </p>
        <ProgressBar value={used} className="mt-2 h-2.5" color={used >= 1 ? 'var(--bad)' : used >= 0.8 ? 'var(--warn)' : 'var(--accent)'} />
        <div className="mt-2 flex justify-between text-xs text-faint">
          <span>Income <Money value={stats.month.income} noCents /></span>
          <span>
            {monthlyBudget >= stats.month.expense ? <><Money value={monthlyBudget - stats.month.expense} noCents /> left</> : <span className="text-bad">Over by <Money value={stats.month.expense - monthlyBudget} noCents /></span>}
          </span>
        </div>
        {stats.over.length > 0 && (
          <Link to="/budgets" className="mt-3 flex items-center gap-2 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="flex-1">Over budget: {stats.over.map((o) => o.category.name).join(', ')}</span>
            <ChevronRight size={16} />
          </Link>
        )}
      </Card>

      {/* Pots */}
      <Card className="p-2">
        <div className="flex items-baseline justify-between px-3 pt-3 pb-1">
          <h2 className="font-semibold">Pots</h2>
          <Link to="/pots" className="text-sm font-medium text-accent">See all</Link>
        </div>
        {pots.slice(0, 5).map((p) => {
          const bal = stats.pots.get(p.id) ?? 0
          const c = color(p.color)
          return (
            <Link key={p.id} to={`/pots/${p.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-elev">
              <IconBadge icon={p.icon} color={c} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15px] font-medium">{p.name}</span>
                  <Money value={bal} className={cx('shrink-0 text-[15px] font-semibold', bal < 0 && 'text-bad')} />
                </div>
                {p.goal ? <ProgressBar value={bal / p.goal} color={c} className="mt-1.5 h-1.5" /> : null}
              </div>
            </Link>
          )
        })}
        {pots.length > 5 && <Link to="/pots" className="block px-3 py-2 text-center text-sm text-muted">+ {pots.length - 5} more</Link>}
      </Card>

      {/* Recent */}
      <Card className="p-2">
        <div className="flex items-baseline justify-between px-3 pt-3 pb-1">
          <h2 className="font-semibold">Recent</h2>
          <Link to="/transactions" className="text-sm font-medium text-accent">See all</Link>
        </div>
        {stats.recent.length ? (
          stats.recent.map((t) => <TransactionRow key={t.id} tx={t} {...maps} showDate={shortDate(t.date)} />)
        ) : (
          <Empty title="No transactions yet" action={<Button variant="primary" onClick={() => openTx()}><Plus size={16} /> Add your first</Button>}>
            Add an expense or record a payday to get started.
          </Empty>
        )}
      </Card>
    </div>
  )
}
