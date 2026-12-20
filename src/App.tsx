import { lazy, Suspense, useEffect } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import Home from './pages/Home'
import { currencyDecimals, setInputDecimals } from './lib/money'
import { useStore } from './store/store'
import { setLang } from './lib/i18n'

const Transactions = lazy(() => import('./pages/Transactions'))
const Pots = lazy(() => import('./pages/Pots'))
const PotDetail = lazy(() => import('./pages/PotDetail'))
const Payday = lazy(() => import('./pages/Payday'))
const Paydays = lazy(() => import('./pages/Paydays'))
const Insights = lazy(() => import('./pages/Insights'))
const Budgets = lazy(() => import('./pages/Budgets'))
const Income = lazy(() => import('./pages/Income'))
const Settings = lazy(() => import('./pages/Settings'))
const More = lazy(() => import('./pages/More'))
const Weeks = lazy(() => import('./pages/Weeks'))
const Debts = lazy(() => import('./pages/Debts'))

function useThemeSync() {
  const theme = useStore((s) => s.data.settings.theme)
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0b0d12' : '#f5f6fa'))
    }
    apply()
    try {
      localStorage.setItem('pw-theme', theme)
    } catch {
      /* ignore */
    }
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function Loading() {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center">
      <div className="size-8 animate-spin rounded-full border-3 border-line border-t-accent" />
    </div>
  )
}

export default function App() {
  const ready = useStore((s) => s.ready)
  const currency = useStore((s) => s.data.settings.currency)
  const language = useStore((s) => s.data.settings.language ?? 'en')
  setInputDecimals(currencyDecimals(currency))
  setLang(language)
  useEffect(() => {
    void useStore.getState().init()
  }, [])
  useThemeSync()
  if (!ready) return <Loading />
  return (
    <HashRouter key={language}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="transactions" element={<Transactions />} />
            <Route path="weeks" element={<Weeks />} />
            <Route path="debts" element={<Debts />} />
            <Route path="pots" element={<Pots />} />
            <Route path="pots/:id" element={<PotDetail />} />
            <Route path="payday" element={<Payday />} />
            <Route path="paydays" element={<Paydays />} />
            <Route path="paydays/:id" element={<Paydays />} />
            <Route path="insights" element={<Insights />} />
            <Route path="budgets" element={<Budgets />} />
            <Route path="income" element={<Income />} />
            <Route path="settings" element={<Settings />} />
            <Route path="more" element={<More />} />
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </Suspense>
    </HashRouter>
  )
}
