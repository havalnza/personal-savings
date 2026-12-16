import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts'
import { type DonutItem } from '../components/AllocationDonut'
import { Button, Card, IconBadge, Empty, IconButton, Money, PageHeader, ProgressBar, SectionTitle, Segmented, cx } from '../components/ui'
import { currentMonthKey, monthKeyOffset, monthLabel } from '../lib/dates'
import { monthTotals, monthlySeries, spendingByCategory, topMerchants } from '../lib/ledger'
import { OTHER_COLOR, PALETTE, isPaletteColor } from '../lib/palette'
import { useColor, useData, useIsDark, useMoney, useSettings } from '../store/hooks'
import { t, tr } from '../lib/i18n'

function ChartTip({ active, payload, label, fmt, hide, pct }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: Record<string, unknown> }[]; label?: string; fmt: (c: number) => string; hide: boolean; pct?: boolean }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-lg">
      <div className="mb-1 text-xs font-medium text-muted">{label ? monthLabel(label, 'long') : ''}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="num ms-auto ps-3 font-semibold">{p.value == null ? '—' : pct ? `${Math.round(p.value)}%` : hide ? '••••' : fmt(Math.round(p.value * 100))}</span>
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
  const [showMore, setShowMore] = useState(false)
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
        shown.push({ key: id, name: c.name, icon: c.icon, color: color(c.color), value: v })
      } else other += v
    }
    if (other > 0) shown.push({ key: 'other', name: t('Other'), icon: 'other', color: otherColor, value: other })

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
      .slice(0, 3)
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
  const totalChange = view.prevTotals.expense > 0 ? (view.totals.expense - view.prevTotals.expense) / view.prevTotals.expense : null
  const axis = { tick: { fontSize: 11, fill: 'var(--faint)' }, axisLine: false, tickLine: false }
  const money = (v: number) => (hideBalance ? '' : fmt(v * 100, { compact: true, noCents: true }))

  return (
    <div className="space-y-5">
      <PageHeader title="Reports" />

      <div className="flex items-center justify-between">
        <IconButton label="Previous month" onClick={() => setMonth((m) => monthKeyOffset(m, -1))}><ChevronLeft size={20} className="rtl:-scale-x-100" /></IconButton>
        <div className="text-center">
          <div className="text-lg font-semibold">{monthLabel(month, 'long')}</div>
          {isCurrent && <div className="text-xs text-faint">{t('Month to date')}</div>}
        </div>
        <IconButton label="Next month" onClick={() => setMonth((m) => monthKeyOffset(m, 1))} disabled={isCurrent} className="disabled:opacity-30"><ChevronRight size={20} className="rtl:-scale-x-100" /></IconButton>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        <Card className="col-span-2 p-4 sm:col-span-1">
          <div className="text-xs text-muted">{t('Spent')}</div>
          <Money value={view.totals.expense} noCents className="block text-[clamp(17px,5vw,20px)] font-bold whitespace-nowrap" />
          {totalChange != null && (
            <div className={cx('mt-0.5 flex items-center gap-1 text-xs', totalChange > 0 ? 'text-bad' : 'text-good')}>
              {totalChange > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
              {t('{n}% vs last month', { n: Math.abs(Math.round(totalChange * 100)) })}
            </div>
          )}
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted">{t('Income')}</div>
          <Money value={view.totals.income} noCents className="block text-[clamp(17px,5vw,20px)] font-bold whitespace-nowrap" />
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted">{t('Saved')}</div>
          <Money value={saved} noCents className={cx('block text-[clamp(17px,5vw,20px)] font-bold whitespace-nowrap', saved < 0 && 'text-bad')} />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>{t('Where your money went')}</SectionTitle>
          {view.byCat.length === 0 ? (
            <Empty title="No spending this month" />
          ) : (
            <ul className="space-y-3.5">
              {view.byCat.slice(0, 8).map(([id, v]) => {
                const c = cats.get(id)
                const col = c && isPaletteColor(c.color) ? color(c.color) : otherColor
                return (
                  <li key={id}>
                    <Link to={`/transactions?category=${id}`} className="block rounded-lg hover:bg-elev">
                      <div className="flex items-center gap-2.5 text-sm">
                        <IconBadge icon={c?.icon} color={col} size={28} />
                        <span className="min-w-0 flex-1 truncate font-medium">{c?.name ?? t('Other')}</span>
                        <span className="num text-xs text-faint">{Math.round((v / view.totals.expense) * 100)}%</span>
                        <Money value={v} noCents className="shrink-0 font-semibold whitespace-nowrap" />
                      </div>
                      <div className="mt-1.5 ms-[38px] h-2 overflow-hidden rounded-full bg-elev">
                        <div className="anim-grow h-full rounded-full" style={{ width: `${(v / view.byCat[0][1]) * 100}%`, background: col }} />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionTitle>{t('Compared with last month')}</SectionTitle>
          {view.changes.length === 0 ? (
            <p className="text-sm text-muted">{t('No big changes in your spending versus {month}.', { month: monthLabel(monthKeyOffset(month, -1), 'long') })}</p>
          ) : (
            <ul className="space-y-3">
              {view.changes.map((c) => {
                const cat = cats.get(c.id)
                const up = c.diff > 0
                return (
                  <li key={c.id} className="flex items-start gap-3">
                    <IconBadge icon={cat?.icon} color={cat ? color(cat.color) : undefined} size={36} />
                    <div className="min-w-0 flex-1 text-sm">
                      <div>
                        {c.pct == null ? (
                          tr('New this month: {a} on {name}', { a: <Money value={c.cur} className="font-semibold" />, name: <b>{cat?.name}</b> })
                        ) : (
                          tr(up ? 'You spent {p} more on {name} than last month' : 'You spent {p} less on {name} than last month', {
                            p: <b className={up ? 'text-bad' : 'text-good'}>{Math.abs(Math.round(c.pct * 100))}%</b>,
                            name: <b>{cat?.name}</b>,
                          })
                        )}
                      </div>
                      <div className="text-xs text-faint">
                        {tr(isCurrent ? '{a} vs {b} at this point last month' : '{a} vs {b}', { a: <Money value={c.cur} />, b: <Money value={c.prev} /> })}
                      </div>
                    </div>
                    {up ? <TrendingUp size={18} className="shrink-0 text-bad" aria-label={t('Up')} /> : <TrendingDown size={18} className="shrink-0 text-good" aria-label={t('Down')} />}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle action={<Segmented size="sm" value={range} onChange={setRange} options={[{ value: '6', label: '6 months' }, { value: '12', label: '12 months' }]} />}>
          {t('Money in and out')}
        </SectionTitle>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="key" tickFormatter={(k) => monthLabel(k)} {...axis} />
              <YAxis tickFormatter={money} width={hideBalance ? 8 : 76} {...axis} />
              <Tooltip content={<ChartTip fmt={fmt} hide={hideBalance} />} cursor={{ stroke: 'var(--line)' }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
              <Line type="monotone" dataKey="Income" name={t('Income')} stroke={series1} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'var(--card)' }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="Spending" name={t('Spending')} stroke={series2} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'var(--card)' }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-faint">{t('{month} is month to date, so it will look low until payday.', { month: monthLabel(currentMonthKey(), 'long') })}</p>
      </Card>

      {!showMore ? (
        <Button className="w-full" onClick={() => setShowMore(true)}>{t('Show more reports')}</Button>
      ) : (
      <>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>{t('Total money over time')}</SectionTitle>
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
                <Area type="monotone" dataKey="Net worth" name={t('Total money')} stroke={series1} strokeWidth={2} fill="url(#nw)" dot={{ r: 3, strokeWidth: 2, fill: 'var(--card)' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle>How much you saved (% of income)</SectionTitle>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="key" tickFormatter={(k) => monthLabel(k)} {...axis} />
                <YAxis tickFormatter={(v) => `${v}%`} width={40} {...axis} />
                <Tooltip content={<ChartTip fmt={fmt} hide={hideBalance} pct />} cursor={{ fill: 'var(--elev)' }} />
                <Bar dataKey="rate" name={t('Saved')} radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {trend.map((t) => (
                    <Cell key={t.key} fill={series1} fillOpacity={t.key === month ? 1 : 0.55} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-faint">{t('Share of income left after spending. The selected month is highlighted.')}</p>
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle>{t('Top places you spend')} {isCurrent ? <span className="font-normal text-faint">· {t('last 3 months')}</span> : null}</SectionTitle>
        {merchants.length === 0 ? (
          <p className="text-sm text-muted">{t('No merchants recorded.')}</p>
        ) : (
          <ul className="space-y-3">
            {merchants.map((m, i) => {
              const cat = m.categoryId ? cats.get(m.categoryId) : undefined
              return (
                <li key={m.name} className="flex items-center gap-3">
                  <span className="num w-5 text-center text-sm font-semibold text-faint">{i + 1}</span>
                  <IconBadge icon={cat?.icon} color={cat ? color(cat.color) : undefined} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{m.name}</span>
                      <Money value={m.total} className="font-semibold" />
                    </div>
                    <ProgressBar value={m.total / merchantMax} color={series1} className="mt-1 h-1.5" />
                    <div className="mt-0.5 text-xs text-faint">{t(m.count > 1 ? '{n} visits' : '1 visit', { n: m.count })}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      </>
      )}
    </div>
  )
}
