import { ChevronRight, History } from 'lucide-react'
import { Link } from 'react-router-dom'
import { NAV } from '../components/Layout'
import { Card, PageHeader } from '../components/ui'

export default function More() {
  const items = [
    ...NAV.filter((n) => ['/payday', '/budgets', '/income'].includes(n.to)),
    { to: '/paydays', label: 'Payday history', icon: History },
    ...NAV.filter((n) => n.to === '/settings'),
  ]
  return (
    <div>
      <PageHeader title="More" />
      <Card className="divide-y divide-line">
        {items.map((n) => (
          <Link key={n.to} to={n.to} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-elev">
            <span className="flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
              <n.icon size={18} />
            </span>
            <span className="flex-1 font-medium">{n.label}</span>
            <ChevronRight size={18} className="text-faint" />
          </Link>
        ))}
      </Card>
    </div>
  )
}
