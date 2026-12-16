import { ChevronRight, History } from 'lucide-react'
import { Link } from 'react-router-dom'
import { MORE } from '../components/Layout'
import { Card, PageHeader } from '../components/ui'
import { t } from '../lib/i18n'

export default function More() {
  const i = MORE.findIndex((m) => m.to === '/payday') + 1
  const items = [...MORE.slice(0, i), { to: '/paydays', label: 'Past paydays', icon: History }, ...MORE.slice(i)]
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="More" />
      <Card className="divide-y divide-line">
        {items.map((n) => (
          <Link key={n.to} to={n.to} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-elev">
            <span className="flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
              <n.icon size={18} />
            </span>
            <span className="flex-1 font-medium">{t(n.label)}</span>
            <ChevronRight size={18} className="text-faint rtl:-scale-x-100" />
          </Link>
        ))}
      </Card>
    </div>
  )
}
