import { AlertTriangle, Banknote, ChevronRight, Eye, EyeOff, Minus, Moon, Plus, Settings, Sun, Pencil, Timer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TransactionRow } from '../components/TransactionRow'
import { Button, Card, Empty, IconBadge, IconButton, Money, ProgressBar, cx } from '../components/ui'
import { currentMonthKey, format, shortDate } from '../lib/dates'
import { budgetStatuses, monthTotals, potBalances, setAsideTotal, totalBalance } from '../lib/ledger'
import { nextPaydayInfo } from '../lib/ops'
import { currentWeek } from '../lib/weeks'
import { WeekLines } from '../components/WeekLines'
import { WeeklyAmountsForm, WeeklyAmountsSheet, needsWeeklyAmounts } from '../components/WeeklyAmounts'
import { parseISO } from '../lib/dates'
import { CountdownText, useToday } from '../components/Countdown'
import { DebtsCard } from '../components/DebtsCard'
import { FundWeeklyCard } from '../components/WeeklyFunding'
import { useColor, useData, useIsDark } from '../store/hooks'
import { actions } from '../store/store'
import { useUI } from '../store/ui'
import { isRTL, t, tr } from '../lib/i18n'

function greeting() {
  const h = new Date().getHours()
  return t(h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening')
}

export default function Home() {
  const data = useData()
  const dark = useIsDark()
  const color = useColor()
  const nav = useNavigate()
  const openTx = useUI((s) => s.openTxForm)
  const { hideBalance, monthlyBudget } = data.settings
  const [amountsOpen, setAmountsOpen] = useState(false)
  const setup = needsWeeklyAmounts(data)
  const today = useToday()

  const stats = useMemo(() => {
    const balance = totalBalance(data)
    const pots = potBalances(data)
    const saved = setAsideTotal(data, pots)
    const month = monthTotals(data, currentMonthKey())
    const recent = [...data.transactions].sort((a, b) => (b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date))).slice(0, 5)
    const over = budgetStatuses(data).filter((b) => b.level === 'over')
    const week = currentWeek(data, today)
    return { balance, pots, canSpend: balance - saved, month, recent, payday: nextPaydayInfo(data), over, week }
  }, [data, today])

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
          <button
            type="button"
            onClick={() => actions.setLanguage(isRTL() ? 'en' : 'ar')}
            className="h-9 cursor-pointer rounded-xl px-2.5 text-sm font-semibold text-muted transition hover:bg-elev hover:text-ink"
            aria-label={isRTL() ? 'English' : 'العربية'}
          >
            {isRTL() ? 'EN' : 'ع'}
          </button>
          <IconButton label={t(dark ? 'Light mode' : 'Dark mode')} onClick={() => actions.updateSettings({ theme: dark ? 'light' : 'dark' })}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </IconButton>
          <Link to="/settings" className="lg:hidden" aria-label={t('Settings')}>
            <IconButton label="Settings"><Settings size={19} /></IconButton>
          </Link>
        </div>
      </header>

      {/* Balance */}
      <div className="rounded-3xl bg-gradient-to-br from-[#4f46e5] to-[#6d4ce6] p-5 text-white shadow-lg shadow-indigo-500/20 sm:p-6">
        <div className="flex items-center justify-between">
          <span className="text-sm text-white/80">{t('Total balance')}</span>
          <button
            onClick={() => actions.updateSettings({ hideBalance: !hideBalance })}
            className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium transition hover:bg-white/25"
            aria-pressed={hideBalance}
          >
            {hideBalance ? <Eye size={14} /> : <EyeOff size={14} />}
            {t(hideBalance ? 'Show' : 'Hide')}
          </button>
        </div>
        <Money value={stats.balance} className="mt-1 block text-[clamp(30px,9vw,44px)] leading-tight font-bold tracking-tight" />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {stats.week.total.amount > 0 && (
            <Link to="/weeks" className="block rounded-2xl bg-white/12 px-4 py-3 transition hover:bg-white/18">
              <div className="text-xs text-white/75">
                {t('Left this week')} · {t('Week {n}', { n: stats.week.index + 1 })}
              </div>
              <Money value={stats.week.total.left} className={cx('block text-xl font-semibold', stats.week.total.left < 0 && 'text-[#ffd1d1]')} />
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-white"
                  style={{ width: `${Math.min(100, Math.max(0, stats.week.total.amount ? (stats.week.total.spent / stats.week.total.amount) * 100 : 0))}%` }}
                />
              </div>
              <div className="mt-1 text-xs text-white/65">
                {tr('Spent {a} of {b}', { a: <Money value={stats.week.total.spent} />, b: <Money value={stats.week.total.amount} /> })}
              </div>
              <CountdownText end={stats.week.end} className="mt-1 block text-xs font-medium text-white/90" label="Week ends in {time}" />
            </Link>
          )}
          <div className="rounded-2xl bg-white/12 px-4 py-3">
            <div className="text-xs text-white/75">{t('You can spend')}</div>
            <Money value={stats.canSpend} className="block text-xl font-semibold" />
            <div className="text-xs text-white/65">{t('Your balance minus the money kept in bills and savings pots')}</div>
          </div>
        </div>
        {stats.payday && (
          <div className="mt-3 text-sm text-white/85">
            {stats.payday.days === 0 ? t('Payday is today') : stats.payday.days === 1 ? t('Payday is tomorrow') : t('Payday in {n} days', { n: stats.payday.days })} · {format(new Date(stats.payday.date + 'T00:00:00'), 'd MMMM')}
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
            {t(a.label)}
          </button>
        ))}
      </div>

      {/* This week */}
      {setup && (
        <Card className="p-5">
          <h2 className="font-semibold">{t('Set your weekly money')}</h2>
          <p className="mt-0.5 mb-4 text-sm text-muted">{t('Your weeks start on salary day. Choose how much you want to spend each week.')}</p>
          <WeeklyAmountsForm submitLabel="Start my weekly plan" />
        </Card>
      )}
      {!setup && stats.week.lines.length > 0 && (
        <Card className="p-5">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <div>
              <h2 className="font-semibold">{t('This week')}</h2>
              <p className="text-xs text-muted">
                {t('Week {n}', { n: stats.week.index + 1 })} · {format(parseISO(stats.week.start), stats.week.start.slice(0, 7) === stats.week.end.slice(0, 7) ? 'd' : 'd MMM')} – {format(parseISO(stats.week.end), 'd MMM')}
              </p>
            </div>
            <Link to="/weeks" className="text-sm font-medium text-accent">{t('All 4 weeks')}</Link>
          </div>
          <div className="-mt-2 mb-4 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
            <Timer size={13} />
            <CountdownText end={stats.week.end} />
          </div>
          <WeekLines lines={stats.week.lines} compact canBorrow lastWeek={stats.week.index === 3} />
          <Button size="sm" variant="ghost" className="mt-3 w-full" onClick={() => setAmountsOpen(true)}>
            <Pencil size={14} /> {t('Change amounts')}
          </Button>
        </Card>
      )}
      {!setup && <FundWeeklyCard />}

      <DebtsCard />

      <WeeklyAmountsSheet open={amountsOpen} onClose={() => setAmountsOpen(false)} />

      {/* This month */}
      <Card className="p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">{t('This month')}</h2>
          <Link to="/insights" className="text-sm font-medium text-accent">{t('Reports')}</Link>
        </div>
        <p className="mt-2 text-sm text-muted">
          {tr('You spent {a} of your {b} budget', { a: <Money value={stats.month.expense} noCents className="font-semibold text-ink" />, b: <Money value={monthlyBudget} noCents /> })}
        </p>
        <ProgressBar value={used} className="mt-2 h-2.5" color={used >= 1 ? 'var(--bad)' : used >= 0.8 ? 'var(--warn)' : 'var(--accent)'} />
        <div className="mt-2 flex justify-between text-xs text-faint">
          <span>{t('Income')} <Money value={stats.month.income} noCents /></span>
          <span>
            {monthlyBudget >= stats.month.expense ? tr('{a} left', { a: <Money value={monthlyBudget - stats.month.expense} noCents /> }) : <span className="text-bad">{t('Over by')} <Money value={stats.month.expense - monthlyBudget} noCents /></span>}
          </span>
        </div>
        {stats.over.length > 0 && (
          <Link to="/budgets" className="mt-3 flex items-center gap-2 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="flex-1">{t('Over budget: {list}', { list: stats.over.map((o) => o.category.name).join('، ') })}</span>
            <ChevronRight size={16} className="rtl:-scale-x-100" />
          </Link>
        )}
      </Card>

      {/* Pots */}
      <Card className="p-2">
        <div className="flex items-baseline justify-between px-3 pt-3 pb-1">
          <h2 className="font-semibold">{t('Pots')}</h2>
          <Link to="/pots" className="text-sm font-medium text-accent">{t('See all')}</Link>
        </div>
        {pots.slice(0, 5).map((p) => {
          const bal = stats.pots.get(p.id) ?? 0
          const c = color(p.color)
          return (
            <div key={p.id} className="flex items-center gap-1">
              <Link to={`/pots/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-elev">
                <IconBadge icon={p.icon} color={c} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[15px] font-medium">{p.name}</span>
                    <Money value={bal} className={cx('shrink-0 text-[15px] font-semibold', bal < 0 && 'text-bad')} />
                  </div>
                  {p.goal ? <ProgressBar value={bal / p.goal} color={c} className="mt-1.5 h-1.5" /> : null}
                </div>
              </Link>
              {p.type !== 'savings' && (
                <button
                  type="button"
                  onClick={() => openTx({ type: 'expense', potId: p.id })}
                  className="me-1 shrink-0 cursor-pointer rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent-ink transition hover:brightness-95"
                  aria-label={t('Spend from {name}', { name: p.name })}
                >
                  {t('Spend')}
                </button>
              )}
            </div>
          )
        })}
        {pots.length > 5 && <Link to="/pots" className="block px-3 py-2 text-center text-sm text-muted">{t('+ {n} more', { n: pots.length - 5 })}</Link>}
      </Card>

      {/* Recent */}
      <Card className="p-2">
        <div className="flex items-baseline justify-between px-3 pt-3 pb-1">
          <h2 className="font-semibold">{t('Recent')}</h2>
          <Link to="/transactions" className="text-sm font-medium text-accent">{t('See all')}</Link>
        </div>
        {stats.recent.length ? (
          stats.recent.map((t) => <TransactionRow key={t.id} tx={t} {...maps} showDate={shortDate(t.date)} />)
        ) : (
          <Empty title="No transactions yet" action={<Button variant="primary" onClick={() => openTx()}><Plus size={16} /> {t('Add your first')}</Button>}>
            {t('Add an expense or record a payday to get started.')}
          </Empty>
        )}
      </Card>
    </div>
  )
}
