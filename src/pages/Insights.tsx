import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts'
import { Donut, type DonutItem } from '../components/AllocationDonut'
import { Card, EmojiBadge, Empty, IconButton, Money, PageHeader, ProgressBar, SectionTitle, Segmented, cx } from '../components/ui'
import { currentMonthKey, monthKeyOffset, monthLabel } from '../lib/dates'
import { monthTotals, monthlySeries, spendingByCategory, topMerchants } from '../lib/ledger'
import { OTHER_COLOR, PALETTE, isPaletteColor } from '../lib/palette'
import { useColor, useData, useIsDark, useMoney, useSettings } from '../store/hooks'

function ChartTip({ active, payload, label, fmt, hide, pct }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: Record<string, unknown> }[]; label?: string; fmt: (c: number) => string; hide: boolean; pct?: boolean }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-lg">
      <div className="mb-1 text-xs font-medium text-muted">{label ? monthLabel(label, 'long') : ''}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="num ml-auto pl-3 font-semibold">{p.value == null ? '—' : pct ? `${Math.round(p.value)}%` : hide ? '••••' : fmt(Math.round(p.value * 100))}</span>
        </div>
      ))}
    </div>
  )
}

export default function Insights() {
  const data = useData()
  const fmt = useMoney()
  const color = useColor()
  const dark = useIsDark()
  const { hideBalance } = useSettings()
  const [month, setMonth] = useState(currentMonthKey())
  const [range, setRange] = useState<'6' | '12'>('6')
  const isCurrent = month === currentMonthKey()
  const cats = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories])
  const series1 = dark ? PALETTE[0].dark : PALETTE[0].light
  const series2 = dark ? PALETTE[1].dark : PALETTE[1].light
  const otherColor = dark ? OTHER_COLOR.dark : OTHER_COLOR.light

  const view = useMemo(() => {
    const today = new Date().getDate()
    const totals = monthTotals(data, month)
    const byCat = [...spendingByCategory(data, month).entries()].sort((a, b) => b[1] - a[1])
    // Fold minor (neutral-coloured) categories, and anything past 7 slices, into "Other"
    const shown: DonutItem[] = []
    const used = new Set<string>()
    let other = 0
    for (const [id, v] of byCat) {
      const c = cats.get(id)
      if (c && shown.length < 7 && isPaletteColor(c.color) && !used.has(c.color)) {
        used.add(c.color)
        shown.push({ key: id, name: c.name, emoji: c.emoji, color: color(c.color), value: v })
      } else other += v
    }
    if (other > 0) shown.push({ key: 'other', name: 'Other', emoji: '📦', color: otherColor, value: other })

    // Month-over-month: for the current month compare against the same point last month
    const prevKey = monthKeyOffset(month, -1)
    const cur = spendingByCategory(data, month)
    const prev = spendingByCategory(data, prevKey, isCurrent ? today : undefined)
    const prevTotals = monthTotals(data, prevKey, isCurrent ? today : undefined)
    const changes = [...new Set([...cur.keys(), ...prev.keys()])]
      .map((id) => {
        const a = cur.get(id) ?? 0
        const b = prev.get(id) ?? 0
        return { id, cur: a, prev: b, diff: a - b, pct: b > 0 ? (a - b) / b : null }
      })
      // Ignore tiny categories/changes, relative to this month's spending so it works in any currency
      .filter((c) => Math.max(c.cur, c.prev) >= totals.expense * 0.02 && Math.abs(c.diff) >= totals.expense * 0.01)
      .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff))
      .slice(0, 5)
    return { totals, byCat, donut: shown, changes, prevTotals }
  }, [data, month, cats, color, otherColor, isCurrent])

  const trend = useMemo(
    () =>
      monthlySeries(data, Number(range)).map((p) => ({
        key: p.key,
        Income: p.income / 100,
        Spending: p.expense / 100,
        'Net worth': p.netWorth / 100,
        rate: p.savingsRate == null ? null : Math.round(p.savingsRate * 1000) / 10,
      })),
    [data, range],
  )
  const merchants = useMemo(() => topMerchants(data, isCurrent ? monthKeyOffset(month, -2) : month, month, 6), [data, month, isCurrent])
  const merchantMax = merchants[0]?.total ?? 1

  const saved = view.totals.income - view.totals.expense
  const rate = view.totals.income > 0 ? saved / view.totals.income : null
  const totalChange = view.prevTotals.expense > 0 ? (view.totals.expense - view.prevTotals.expense) / view.prevTotals.expense : null
  const axis = { tick: { fontSize: 11, fill: 'var(--faint)' }, axisLine: false, tickLine: false }
  const money = (v: number) => (hideBalance ? '' : fmt(v * 100, { compact: true, noCents: true }))

  return (
    <div className="space-y-5">
      <PageHeader title="Insights" subtitle="Where your money goes" />

      <div className="flex items-center justify-between">
        <IconButton label="Previous month" onClick={() => setMonth((m) => monthKeyOffset(m, -1))}><ChevronLeft size={20} /></IconButton>
        <div className="text-center">
          <div className="text-lg font-semibold">{monthLabel(month, 'long')}</div>
          {isCurrent && <div className="text-xs text-faint">Month to date</div>}
        </div>
        <IconButton label="Next month" onClick={() => setMonth((m) => monthKeyOffset(m, 1))} disabled={isCurrent} className="disabled:opacity-30"><ChevronRight size={20} /></IconButton>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-muted">Spent</div>
          <Money value={view.totals.expense} className="text-xl font-bold" />
          {totalChange != null && (
            <div className={cx('mt-0.5 flex items-center gap-1 text-xs', totalChange > 0 ? 'text-bad' : 'text-good')}>
              {totalChange > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
              {Math.abs(Math.round(totalChange * 100))}% vs {isCurrent ? 'same point last month' : monthLabel(monthKeyOffset(month, -1))}
            </div>
          )}
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted">Income</div>
          <Money value={view.totals.income} className="text-xl font-bold" />
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted">Saved</div>
          <Money value={saved} className={cx('text-xl font-bold', saved < 0 && 'text-bad')} />
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted">Savings rate</div>
          <div className={cx('num text-xl font-bold', rate != null && rate < 0 && 'text-bad')}>{rate == null ? '—' : `${Math.round(rate * 100)}%`}</div>
          {rate == null && <div className="text-xs text-faint">No income yet{isCurrent ? ' this month' : ''}</div>}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Spending by category</SectionTitle>
          {view.byCat.length === 0 ? (
            <Empty icon="📊" title="No spending this month" />
          ) : (
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start lg:flex-col lg:items-center 2xl:flex-row 2xl:items-start">
              <Donut items={view.donut} size={190} center={<Money value={view.totals.expense} compact noCents className="text-lg font-bold" />} sub="spent" />
              <ul className="w-full min-w-0 flex-1 space-y-2">
                {view.donut.map((d) => (
                  <li key={d.key}>
                    <Link to={d.key === 'other' ? '/transactions' : `/transactions?category=${d.key}`} className="flex items-center gap-2 rounded-lg px-1 py-0.5 text-sm hover:bg-elev">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
                      <span className="min-w-0 flex-1 truncate">{d.emoji} {d.name}</span>
                      <span className="num text-xs text-faint">{Math.round((d.value / view.totals.expense) * 100)}%</span>
                      <Money value={d.value} className="shrink-0 text-right font-medium whitespace-nowrap" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <SectionTitle>Compared with last month</SectionTitle>
          {view.changes.length === 0 ? (
            <p className="text-sm text-muted">No big changes in your spending versus {monthLabel(monthKeyOffset(month, -1), 'long')}.</p>
          ) : (
            <ul className="space-y-3">
              {view.changes.map((c) => {
                const cat = cats.get(c.id)
                const up = c.diff > 0
                return (
                  <li key={c.id} className="flex items-start gap-3">
                    <EmojiBadge emoji={cat?.emoji ?? '📦'} color={cat ? color(cat.color) : undefined} size={36} />
                    <div className="min-w-0 flex-1 text-sm">
                      <div>
                        {c.pct == null ? (
                          <>New this month: <Money value={c.cur} className="font-semibold" /> on <b>{cat?.name}</b></>
                        ) : (
                          <>
                            You spent <b className={up ? 'text-bad' : 'text-good'}>{Math.abs(Math.round(c.pct * 100))}% {up ? 'more' : 'less'}</b> on <b>{cat?.name}</b> than last month
                          </>
                        )}
                      </div>
                      <div className="text-xs text-faint">
                        <Money value={c.cur} /> vs <Money value={c.prev} />
                        {isCurrent ? ' at this point last month' : ''}
                      </div>
                    </div>
                    {up ? <TrendingUp size={18} className="shrink-0 text-bad" aria-label="Up" /> : <TrendingDown size={18} className="shrink-0 text-good" aria-label="Down" />}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle action={<Segmented size="sm" value={range} onChange={setRange} options={[{ value: '6', label: '6 months' }, { value: '12', label: '12 months' }]} />}>
          Income vs spending
        </SectionTitle>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="key" tickFormatter={(k) => monthLabel(k)} {...axis} />
              <YAxis tickFormatter={money} width={hideBalance ? 8 : 76} {...axis} />
              <Tooltip content={<ChartTip fmt={fmt} hide={hideBalance} />} cursor={{ stroke: 'var(--line)' }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
              <Line type="monotone" dataKey="Income" stroke={series1} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'var(--card)' }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="Spending" stroke={series2} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'var(--card)' }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-faint">{monthLabel(currentMonthKey(), 'long')} is month to date, so it will look low until payday.</p>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Net worth</SectionTitle>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="nw" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={series1} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={series1} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="key" tickFormatter={(k) => monthLabel(k)} {...axis} />
                <YAxis tickFormatter={money} width={hideBalance ? 8 : 76} domain={['auto', 'auto']} {...axis} />
                <Tooltip content={<ChartTip fmt={fmt} hide={hideBalance} />} cursor={{ stroke: 'var(--line)' }} />
                <Area type="monotone" dataKey="Net worth" stroke={series1} strokeWidth={2} fill="url(#nw)" dot={{ r: 3, strokeWidth: 2, fill: 'var(--card)' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle>Savings rate</SectionTitle>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="key" tickFormatter={(k) => monthLabel(k)} {...axis} />
                <YAxis tickFormatter={(v) => `${v}%`} width={40} {...axis} />
                <Tooltip content={<ChartTip fmt={fmt} hide={hideBalance} pct />} cursor={{ fill: 'var(--elev)' }} />
                <Bar dataKey="rate" name="Savings rate" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {trend.map((t) => (
                    <Cell key={t.key} fill={series1} fillOpacity={t.key === month ? 1 : 0.55} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-faint">Share of income left after spending. The selected month is highlighted.</p>
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle>Top places you spend {isCurrent ? <span className="font-normal text-faint">· last 3 months</span> : null}</SectionTitle>
        {merchants.length === 0 ? (
          <p className="text-sm text-muted">No merchants recorded.</p>
        ) : (
          <ul className="space-y-3">
            {merchants.map((m, i) => {
              const cat = m.categoryId ? cats.get(m.categoryId) : undefined
              return (
                <li key={m.name} className="flex items-center gap-3">
                  <span className="num w-5 text-center text-sm font-semibold text-faint">{i + 1}</span>
                  <EmojiBadge emoji={cat?.emoji ?? '🏪'} color={cat ? color(cat.color) : undefined} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{m.name}</span>
                      <Money value={m.total} className="font-semibold" />
                    </div>
                    <ProgressBar value={m.total / merchantMax} color={series1} className="mt-1 h-1.5" />
                    <div className="mt-0.5 text-xs text-faint">{m.count} visit{m.count > 1 ? 's' : ''}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
