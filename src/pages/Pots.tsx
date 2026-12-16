import { ArrowLeftRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PotCard } from '../components/PotCard'
import { MoveMoney, PotForm } from '../components/PotForms'
import { Button, Card, Money, PageHeader } from '../components/ui'
import { potBalances, setAsideTotal, totalBalance } from '../lib/ledger'
import type { PotType } from '../lib/types'
import { useData } from '../store/hooks'

const GROUPS: { type: PotType; title: string; blurb: string }[] = [
  { type: 'bills', title: 'Bills', blurb: 'Refilled each payday' },
  { type: 'savings', title: 'Savings goals', blurb: 'Growing over time' },
  { type: 'spending', title: 'Spending', blurb: 'This month’s budgets' },
]

export default function Pots() {
  const data = useData()
  const [params, setParams] = useSearchParams()
  const [moving, setMoving] = useState(false)
  const creating = params.get('new') === '1'
  const balances = useMemo(() => potBalances(data), [data])
  const total = totalBalance(data)
  const inPots = [...balances.values()].reduce((t, v) => t + v, 0)
  const aside = setAsideTotal(data, balances)
  const pots = data.pots.filter((p) => !p.archived).sort((a, b) => a.order - b.order)

  return (
    <div>
      <PageHeader
        title="Pots"
        subtitle="Envelopes for every purpose"
        actions={
          <>
            <Button size="sm" onClick={() => setMoving(true)}><ArrowLeftRight size={15} /> Move money</Button>
            <Button size="sm" variant="primary" onClick={() => setParams({ new: '1' })}><Plus size={15} /> New pot</Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Card className="p-4">
          <div className="text-xs text-muted">In all pots</div>
          <Money value={inPots} className="text-lg font-bold sm:text-xl" />
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted">Set aside</div>
          <Money value={aside} className="text-lg font-bold sm:text-xl" />
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted">Unallocated</div>
          <Money value={total - inPots} className="text-lg font-bold sm:text-xl" />
        </Card>
      </div>
      <div className="space-y-7">
        {GROUPS.map((g) => {
          const list = pots.filter((p) => p.type === g.type)
          if (!list.length) return null
          const sum = list.reduce((t, p) => t + (balances.get(p.id) ?? 0), 0)
          return (
            <section key={g.type}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-[15px] font-semibold">
                  {g.title} <span className="ml-1 text-sm font-normal text-faint">{g.blurb}</span>
                </h2>
                <Money value={sum} className="text-sm font-semibold text-muted" />
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {list.map((p) => (
                  <PotCard key={p.id} pot={p} balance={balances.get(p.id) ?? 0} />
                ))}
              </div>
            </section>
          )
        })}
        {!pots.length && (
          <Card className="p-8 text-center text-muted">No pots yet. Create one to start setting money aside.</Card>
        )}
      </div>
      <PotForm open={creating} onClose={() => setParams({})} />
      <MoveMoney open={moving} onClose={() => setMoving(false)} balances={balances} />
    </div>
  )
}
