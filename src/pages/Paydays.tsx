import { ArrowLeft, Banknote, ChevronRight, Trash2, Zap } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Donut } from '../components/AllocationDonut'
import { Button, Card, IconBadge, Empty, Money, PageHeader } from '../components/ui'
import { format, parseISO } from '../lib/dates'
import { OTHER_COLOR } from '../lib/palette'
import { useColor, useData, useIsDark } from '../store/hooks'
import { actions } from '../store/store'
import { t, tr } from '../lib/i18n'

export default function Paydays() {
  const { id } = useParams()
  return id ? <PaydayDetail id={id} /> : <PaydayList />
}

function PaydayList() {
  const data = useData()
  const nav = useNavigate()
  const sources = new Map(data.incomeSources.map((s) => [s.id, s]))
  const list = [...data.paydays].sort((a, b) => b.date.localeCompare(a.date))
  const byYear = useMemo(() => {
    const total = list.reduce((t, p) => t + p.amount, 0)
    return total
  }, [list])
  return (
    <div>
      <PageHeader
        title="Payday history"
        subtitle={list.length ? tr('{n} paydays · {a} received', { n: list.length, a: <Money value={byYear} /> }) : undefined}
        actions={<Button variant="primary" size="sm" onClick={() => nav('/payday')}><Banknote size={15} /> {t('New payday')}</Button>}
      />
      {list.length === 0 ? (
        <Card><Empty title="No paydays yet" action={<Button variant="primary" onClick={() => nav('/payday')}>{t('Record your first payday')}</Button>}>{t('When you record income through Payday, the split is saved here.')}</Empty></Card>
      ) : (
        <Card className="p-1.5">
          {list.map((p) => {
            const s = sources.get(p.incomeSourceId)
            return (
              <Link key={p.id} to={`/paydays/${p.id}`} className="flex items-center gap-3 rounded-xl px-2.5 py-3 transition hover:bg-elev">
                <IconBadge icon={s?.icon} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate font-medium">
                    {s?.name ?? t('Income')}
                    {p.auto && <Zap size={12} className="text-accent" aria-label="Automatic" />}
                  </div>
                  <div className="truncate text-[13px] text-faint">
                    {format(parseISO(p.date), 'd MMM yyyy')} · {p.allocations.length ? t('split into {n} pots', { n: p.allocations.length }) : t('not split')}
                    {p.note ? ` · ${p.note}` : ''}
                  </div>
                </div>
                <Money value={p.amount} sign className="font-semibold text-good" />
                <ChevronRight size={16} className="text-faint rtl:-scale-x-100" />
              </Link>
            )
          })}
        </Card>
      )}
    </div>
  )
}

function PaydayDetail({ id }: { id: string }) {
  const data = useData()
  const nav = useNavigate()
  const color = useColor()
  const dark = useIsDark()
  const pd = data.paydays.find((p) => p.id === id)
  if (!pd) return <Card><Empty title="Payday not found" action={<Button onClick={() => nav('/paydays')}>{t('Back to history')}</Button>} /></Card>
  const src = data.incomeSources.find((s) => s.id === pd.incomeSourceId)
  const pots = new Map(data.pots.map((p) => [p.id, p]))
  const allocated = pd.allocations.reduce((t, a) => t + a.amount, 0)
  const items = [
    ...pd.allocations.map((a) => {
      const p = pots.get(a.potId)
      return { key: a.potId, name: p?.name ?? t('Deleted pot'), icon: p?.icon, color: color(p?.color ?? '#888'), value: a.amount }
    }),
    ...(pd.amount - allocated > 0 ? [{ key: 'u', name: t('Not split'), icon: undefined as string | undefined, color: dark ? OTHER_COLOR.dark : OTHER_COLOR.light, value: pd.amount - allocated }] : []),
  ]
  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-2">{src?.name ?? t('Payday')}</span>}
        subtitle={<>{format(parseISO(pd.date), 'EEEE, d MMMM yyyy')}{pd.auto ? ` · ${t('recorded automatically')}` : ''}</>}
        actions={<Button size="sm" variant="ghost" onClick={() => nav('/paydays')}><ArrowLeft size={15} className="rtl:-scale-x-100" /> {t('History')}</Button>}
      />
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-2">
          <Donut items={items} center={<Money value={pd.amount} compact className="text-xl font-bold" />} sub={t('received')} />
          {pd.note && <p className="mt-4 text-center text-sm text-muted">“{pd.note}”</p>}
        </Card>
        <div className="space-y-4 lg:col-span-3">
          <Card className="p-2">
            {items.map((i) => (
              <div key={i.key} className="flex items-center gap-3 px-2 py-2.5">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{i.name}</span>
                <span className="num text-xs text-faint">{Math.round((i.value / pd.amount) * 100)}%</span>
                <Money value={i.value} className="shrink-0 text-right text-sm font-semibold whitespace-nowrap" />
              </div>
            ))}
          </Card>
          {pd.resets.length > 0 && (
            <Card className="p-4 text-sm">
              <div className="mb-2 font-semibold">{t('Leftovers swept before splitting')}</div>
              {pd.resets.map((r) => (
                <div key={r.potId} className="flex justify-between py-0.5 text-muted">
                  <span>{pots.get(r.potId)?.name}</span>
                  <Money value={r.amount} />
                </div>
              ))}
            </Card>
          )}
          <Button
            variant="ghost"
            className="text-bad"
            onClick={() => {
              actions.deletePayday(pd.id)
              nav('/paydays')
            }}
          >
            <Trash2 size={16} /> Delete payday (removes income and its split)
          </Button>
        </div>
      </div>
    </div>
  )
}
