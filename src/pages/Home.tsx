import { AlertTriangle, ArrowDownRight, ArrowUpRight, Banknote, ChevronRight, Eye, EyeOff, Moon, Plus, Settings, Sun } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PotCard } from '../components/PotCard'
import { TransactionRow } from '../components/TransactionRow'
import { Button, Card, Empty, IconButton, Money, ProgressBar, ProgressRing, SectionTitle, StatusPill } from '../components/ui'
import { currentMonthKey, format, parseISO, shortDate } from '../lib/dates'
import { budgetStatuses, monthTotals, potBalances, setAsideTotal, totalBalance } from '../lib/ledger'
import { nextPaydayInfo } from '../lib/ops'
import { useData, useIsDark } from '../store/hooks'
import { actions } from '../store/store'
import { useUI } from '../store/ui'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function Home() {
  const data = useData()
  const dark = useIsDark()
  const nav = useNavigate()
  const openTx = useUI((s) => s.openTxForm)
  const { hideBalance, monthlyBudget } = data.settings

  const stats = useMemo(() => {
    const balance = totalBalance(data)
    const pots = potBalances(data)
    const aside = setAsideTotal(data, pots)
    const month = monthTotals(data, currentMonthKey())
    const recent = [...data.transactions].sort((a, b) => (b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date))).slice(0, 5)
    return { balance, pots, aside, available: balance - aside, month, recent, payday: nextPaydayInfo(data), alerts: budgetStatuses(data).filter((b) => b.level !== 'ok') }
  }, [data])

  const maps = useMemo(
    () => ({
      cats: new Map(data.categories.map((c) => [c.id, c])),
      pots: new Map(data.pots.map((p) => [p.id, p])),
      accounts: new Map(data.accounts.map((a) => [a.id, a])),
    }),
    [data.categories, data.pots, data.accounts],
  )

  const budgetUsed = monthlyBudget > 0 ? stats.month.expense / monthlyBudget : 0
  const ringColor = budgetUsed >= 1 ? 'var(--bad)' : budgetUsed >= 0.8 ? 'var(--warn)' : 'var(--accent)'
  const activePots = data.pots.filter((p) => !p.archived).sort((a, b) => a.order - b.order)
  const maxBar = Math.max(stats.month.income, stats.month.expense, 1)
  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark'
    actions.updateSettings({ theme: next })
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{format(new Date(), 'EEEE, d MMMM')}</p>
          <h1 className="text-2xl font-bold tracking-tight">{greeting()} 👋</h1>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </IconButton>
          <Link to="/settings" className="lg:hidden">
            <IconButton label="Settings">
              <Settings size={19} />
            </IconButton>
          </Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Balance hero */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#4f46e5] via-[#5b45e0] to-[#7c3aed] p-5 text-white shadow-lg shadow-indigo-500/20 sm:p-6 lg:col-span-3">
          <div className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 left-10 size-48 rounded-full bg-fuchsia-400/20 blur-3xl" />
          <div className="relative">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white/80">Current balance</span>
              <button
                onClick={() => actions.updateSettings({ hideBalance: !hideBalance })}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium backdrop-blur transition hover:bg-white/25"
                aria-pressed={hideBalance}
              >
                {hideBalance ? <Eye size={14} /> : <EyeOff size={14} />}
                {hideBalance ? 'Show' : 'Hide'}
              </button>
            </div>
            <Money value={stats.balance} className="mt-2 block text-4xl font-bold tracking-tight sm:text-5xl" />
            <p className="mt-1 text-xs text-white/70">Across {data.accounts.length} account{data.accounts.length === 1 ? '' : 's'}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/12 p-3 backdrop-blur-sm" title="Balance minus money set aside in Bills and Savings pots">
                <div className="text-xs text-white/75">Available to spend</div>
                <Money value={stats.available} className="mt-0.5 block text-[clamp(14px,4.1vw,20px)] font-semibold whitespace-nowrap" />
              </div>
              <div className="rounded-2xl bg-white/12 p-3 backdrop-blur-sm" title="Money in Bills and Savings pots">
                <div className="text-xs text-white/75">Set aside in pots</div>
                <Money value={stats.aside} className="mt-0.5 block text-[clamp(14px,4.1vw,20px)] font-semibold whitespace-nowrap" />
              </div>
            </div>
          </div>
        </div>

        {/* Payday countdown */}
        <Card className="flex flex-col justify-between p-5 lg:col-span-2">
          {stats.payday ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-muted">Next payday</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="num text-4xl font-bold tracking-tight">{stats.payday.days}</span>
                    <span className="text-muted">{stats.payday.days === 1 ? 'day' : 'days'} to go</span>
                  </div>
                  <div className="mt-0.5 text-sm text-faint">
                    {format(parseISO(stats.payday.date), 'EEEE, d MMMM')} · {stats.payday.source.emoji} {stats.payday.source.name}
                  </div>
                </div>
                <span className="text-3xl" aria-hidden>
                  {stats.payday.days === 0 ? '🎉' : '🗓️'}
                </span>
              </div>
              <ProgressBar value={stats.payday.progress} className="mt-4" />
            </>
          ) : (
            <div className="text-sm text-muted">Set a pay day on your income source to see a countdown.</div>
          )}
          <Button variant="primary" className="mt-4 w-full" onClick={() => nav('/payday')}>
            <Banknote size={18} /> {stats.payday?.days === 0 ? "It's payday — distribute salary" : 'Record a payday'}
          </Button>
        </Card>
      </div>

      {/* This month */}
      <Card className="p-5">
        <SectionTitle action={<Link to="/insights" className="text-sm font-medium text-accent">Insights</Link>}>
          {format(new Date(), 'MMMM')} at a glance
        </SectionTitle>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex-1 space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted">
                  <ArrowDownRight size={16} className="text-good" /> Income
                </span>
                <Money value={stats.month.income} className="font-semibold" />
              </div>
              <ProgressBar value={stats.month.income / maxBar} color="var(--good)" animate />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted">
                  <ArrowUpRight size={16} className="text-bad" /> Spending
                </span>
                <Money value={stats.month.expense} className="font-semibold" />
              </div>
              <ProgressBar value={stats.month.expense / maxBar} color="var(--bad)" animate />
            </div>
            <div className="text-sm text-muted">
              Net this month:{' '}
              <Money value={stats.month.net} sign className={stats.month.net >= 0 ? 'font-semibold text-good' : 'font-semibold text-bad'} />
            </div>
          </div>
          <div className="flex items-center gap-4 border-t border-line pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
            <ProgressRing value={budgetUsed} size={92} stroke={9} color={ringColor}>
              <span className="num text-lg font-bold">{Math.round(budgetUsed * 100)}%</span>
            </ProgressRing>
            <div>
              <div className="text-sm font-medium">Monthly budget</div>
              <div className="text-sm text-muted">
                <Money value={stats.month.expense} noCents /> of <Money value={monthlyBudget} noCents />
              </div>
              <div className="mt-1 text-xs text-faint">
                {monthlyBudget - stats.month.expense >= 0 ? (
                  <>
                    <Money value={monthlyBudget - stats.month.expense} noCents /> left
                  </>
                ) : (
                  <span className="text-bad">
                    Over by <Money value={stats.month.expense - monthlyBudget} noCents />
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {stats.alerts.length > 0 && (
        <Link to="/budgets" className="block">
          <Card className="flex items-center gap-3 border-warn/30 bg-warn-soft p-4">
            <AlertTriangle size={20} className="shrink-0 text-warn" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold">Budget alerts</div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {stats.alerts.map((a) => (
                  <StatusPill key={a.category.id} level={a.level}>
                    {a.category.emoji} {a.category.name} {Math.round(a.ratio * 100)}%{a.level === 'over' ? ' · over' : ''}
                  </StatusPill>
                ))}
              </div>
            </div>
            <ChevronRight size={18} className="text-faint" />
          </Card>
        </Link>
      )}

      {/* Pots */}
      <section>
        <SectionTitle action={<Link to="/pots" className="text-sm font-medium text-accent">All pots</Link>}>Your pots</SectionTitle>
        <div className="no-scrollbar -mx-4 flex snap-x scroll-pl-4 gap-3 sm:scroll-pl-6 lg:scroll-pl-0 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          {activePots.map((p) => (
            <PotCard key={p.id} pot={p} balance={stats.pots.get(p.id) ?? 0} compact />
          ))}
          <Link to="/pots?new=1" className="flex w-[140px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm font-medium text-muted transition hover:bg-elev">
            <Plus size={20} /> New pot
          </Link>
        </div>
      </section>

      {/* Recent */}
      <Card className="p-3 sm:p-4">
        <SectionTitle className="px-2 pt-1" action={<Link to="/transactions" className="text-sm font-medium text-accent">See all</Link>}>
          Recent transactions
        </SectionTitle>
        {stats.recent.length ? (
          <div>
            {stats.recent.map((t) => (
              <TransactionRow key={t.id} tx={t} {...maps} showDate={shortDate(t.date)} />
            ))}
          </div>
        ) : (
          <Empty icon="🧾" title="No transactions yet" action={<Button variant="primary" onClick={() => openTx()}><Plus size={16} />Add your first</Button>}>
            Add an expense or record a payday to get started.
          </Empty>
        )}
      </Card>
    </div>
  )
}
