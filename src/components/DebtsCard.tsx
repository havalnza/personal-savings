import { ChevronRight, HandCoins, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { debtTotals } from '../lib/debts'
import { t } from '../lib/i18n'
import { useData } from '../store/hooks'
import { DebtForm } from './DebtForms'
import { Button, Card, Money } from './ui'

/** Home card: what people owe you and what you owe, or a prompt to add the first debt. */
export function DebtsCard() {
  const data = useData()
  const [adding, setAdding] = useState(false)
  const tot = debtTotals(data)
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><HandCoins size={18} className="text-accent" /> {t('Debts')}</h2>
        {tot.open > 0 && (
          <Link to="/debts" className="flex items-center gap-0.5 text-sm font-medium text-accent">
            {t('See all')} <ChevronRight size={15} className="rtl:-scale-x-100" />
          </Link>
        )}
      </div>
      {tot.open > 0 ? (
        <Link to="/debts" className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-good-soft px-3 py-2.5">
            <div className="text-xs text-muted">{t('People owe you')}</div>
            <Money value={tot.owedToMe} className="block text-lg font-semibold text-good" />
          </div>
          <div className="rounded-xl bg-bad-soft px-3 py-2.5">
            <div className="text-xs text-muted">{t('You owe')}</div>
            <Money value={tot.iOwe} className="block text-lg font-semibold text-bad" />
          </div>
        </Link>
      ) : (
        <p className="mt-1 text-sm text-muted">{t('Lent money to a friend or borrowed some? Write it here.')}</p>
      )}
      <Button size="sm" className="mt-3 w-full" onClick={() => setAdding(true)}>
        <Plus size={15} /> {t('Add a debt')}
      </Button>
      <DebtForm open={adding} onClose={() => setAdding(false)} />
    </Card>
  )
}
