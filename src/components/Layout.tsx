import { ConfirmHost } from './Confirm'
import {
  ArrowLeftRight,
  BarChart3,
  Banknote,
  CalendarDays,
  Gauge,
  HandCoins,
  Home,
  LayoutGrid,
  Menu,
  PiggyBank,
  Plus,
  Settings as SettingsIcon,
  Workflow,
} from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { useUI } from '../store/ui'
import { cx } from './ui'
import { t } from '../lib/i18n'
import { Toaster } from './Toaster'
import { TransactionForm } from './TransactionForm'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/transactions', label: 'Transactions', short: 'Activity', icon: ArrowLeftRight },
  { to: '/weeks', label: 'Weekly plan', short: 'Weeks', icon: CalendarDays },
  { to: '/pots', label: 'Pots', icon: PiggyBank },
]
/** Less-used screens: under "More" on phones, a smaller group in the desktop sidebar. */
const MORE = [
  { to: '/debts', label: 'Debts', icon: HandCoins },
  { to: '/insights', label: 'Reports', icon: BarChart3 },
  { to: '/payday', label: 'Payday', icon: Banknote },
  { to: '/budgets', label: 'Budgets & bills', icon: Gauge },
  { to: '/income', label: 'Income & split rules', icon: Workflow },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]
const MOBILE = NAV

export function Layout() {
  const openTxForm = useUI((s) => s.openTxForm)
  const loc = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
    useUI.getState().closeTxForm()
  }, [loc.pathname])
  const moreActive = ['/debts', '/insights', '/payday', '/paydays', '/budgets', '/income', '/settings', '/more'].some((p) => loc.pathname.startsWith(p))

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-line bg-card/60 px-4 py-6 backdrop-blur lg:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <img src="./favicon.svg" alt="" className="size-8" />
          <span className="text-lg font-bold tracking-tight">{t('Pocketwise')}</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {[...NAV, null, ...MORE].map((n) =>
            n === null ? (
              <div key="sep" className="mt-5 mb-1 px-3 text-xs font-medium text-faint">{t('More')}</div>
            ) : (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                    isActive ? 'bg-accent-soft text-accent-ink' : 'text-muted hover:bg-elev hover:text-ink',
                  )
                }
              >
                <n.icon size={18} />
                {t(n.label)}
              </NavLink>
            ),
          )}
        </nav>
        <button
          onClick={() => openTxForm()}
          className="mt-4 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent font-medium text-white shadow-sm transition hover:brightness-110 dark:text-[#0b0d12]"
        >
          <Plus size={18} /> {t('Add transaction')}
        </button>
      </aside>

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pt-5 pb-32 sm:px-6 lg:px-10 lg:pt-8 lg:pb-12">
        <Outlet />
      </main>

      {/* Mobile FAB (hidden on the payday flow, which has its own actions) */}
      {!loc.pathname.startsWith('/payday') && (
      <button
        onClick={() => openTxForm()}
        aria-label={t('Add transaction')}
        className="fixed end-5 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex size-14 cursor-pointer items-center justify-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/30 transition active:scale-95 lg:hidden dark:text-[#0b0d12]"
      >
        <Plus size={26} />
      </button>
      )}

      {/* Mobile tab bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/90 backdrop-blur-lg lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                cx('flex flex-col items-center gap-0.5 pt-2.5 pb-2 text-[11px] font-medium', isActive ? 'text-accent' : 'text-faint')
              }
            >
              <n.icon size={22} />
              {t(('short' in n && n.short) || n.label)}
            </NavLink>
          ))}
          <NavLink to="/more" className={cx('flex flex-col items-center gap-0.5 pt-2.5 pb-2 text-[11px] font-medium', moreActive ? 'text-accent' : 'text-faint')}>
            {moreActive ? <LayoutGrid size={22} /> : <Menu size={22} />}
            {t('More')}
          </NavLink>
        </div>
      </nav>

      <TransactionForm />
      <ConfirmHost />
      <Toaster />
    </div>
  )
}

export { MORE, NAV }
