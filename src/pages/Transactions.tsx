import { Download, FileSpreadsheet, FileText, Filter, Plus, Search, Upload, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ImportCsv } from '../components/ImportCsv'
import { TransactionRow } from '../components/TransactionRow'
import { Button, Card, Empty, Field, Input, Money, PageHeader, Segmented, Select, cx } from '../components/ui'
import { addMonths, format, friendlyDay, toISO, todayISO } from '../lib/dates'
import { download, toCSV, toXLSX } from '../lib/exporters'
import { parseMoney } from '../lib/money'
import type { Transaction } from '../lib/types'
import { useData } from '../store/hooks'
import { useUI } from '../store/ui'
import { t } from '../lib/i18n'

type Preset = 'all' | 'this' | 'last' | '3m' | 'year' | 'custom'

function rangeFor(p: Preset, from: string, to: string): [string, string] {
  const now = new Date()
  if (p === 'this') return [toISO(new Date(now.getFullYear(), now.getMonth(), 1)), '9999']
  if (p === 'last') return [toISO(new Date(now.getFullYear(), now.getMonth() - 1, 1)), toISO(new Date(now.getFullYear(), now.getMonth(), 0))]
  if (p === '3m') return [toISO(addMonths(now, -3)), '9999']
  if (p === 'year') return [`${now.getFullYear()}-01-01`, '9999']
  if (p === 'custom') return [from || '0000', to || '9999']
  return ['0000', '9999']
}

export default function Transactions() {
  const data = useData()
  const openTx = useUI((s) => s.openTxForm)
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [type, setType] = useState<'all' | Transaction['type']>('all')
  const [preset, setPreset] = useState<Preset>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState(todayISO())
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [pot, setPot] = useState(params.get('pot') ?? '')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [showFilters, setShowFilters] = useState(!!(params.get('category') || params.get('pot')))
  const [limit, setLimit] = useState(40)
  const [importing, setImporting] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)

  const maps = useMemo(
    () => ({
      cats: new Map(data.categories.map((c) => [c.id, c])),
      pots: new Map(data.pots.map((p) => [p.id, p])),
      accounts: new Map(data.accounts.map((a) => [a.id, a])),
    }),
    [data.categories, data.pots, data.accounts],
  )

  const filtered = useMemo(() => {
    const [start, end] = rangeFor(preset, from, to)
    const needle = q.trim().toLowerCase()
    const minC = parseMoney(min)
    const maxC = parseMoney(max)
    return data.transactions
      .filter((t) => {
        if (type !== 'all' && t.type !== type) return false
        if (t.date < start || t.date > end) return false
        if (category && t.categoryId !== category) return false
        if (pot && t.potId !== pot) return false
        if (minC != null && t.amount < minC) return false
        if (maxC != null && t.amount > maxC) return false
        if (needle) {
          const cat = t.categoryId ? maps.cats.get(t.categoryId)?.name ?? '' : ''
          const hay = `${t.merchant ?? ''} ${t.note ?? ''} ${cat}`.toLowerCase()
          if (!hay.includes(needle)) return false
        }
        return true
      })
      .sort((a, b) => (b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)))
  }, [data.transactions, q, type, preset, from, to, category, pot, min, max, maps.cats])

  const groups = useMemo(() => {
    const out: { date: string; items: Transaction[]; net: number }[] = []
    for (const t of filtered) {
      let g = out[out.length - 1]
      if (!g || g.date !== t.date) {
        g = { date: t.date, items: [], net: 0 }
        out.push(g)
      }
      g.items.push(t)
      g.net += t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0
    }
    return out
  }, [filtered])

  const totals = useMemo(() => {
    let inc = 0
    let out = 0
    for (const t of filtered) {
      if (t.type === 'income') inc += t.amount
      else if (t.type === 'expense') out += t.amount
    }
    return { inc, out }
  }, [filtered])

  const activeFilters = [preset !== 'all', category, pot, min, max].filter(Boolean).length
  const clearFilters = () => {
    setPreset('all')
    setCategory('')
    setPot('')
    setMin('')
    setMax('')
  }

  const stamp = format(new Date(), 'yyyy-MM-dd')
  const exportCsv = () => {
    download(`pocketwise-transactions-${stamp}.csv`, '﻿' + toCSV(data, filtered), 'text/csv;charset=utf-8')
    setExportOpen(false)
  }
  const exportXlsx = () => {
    download(`pocketwise-transactions-${stamp}.xlsx`, toXLSX(data, filtered) as BlobPart, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    setExportOpen(false)
  }

  let shown = 0
  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle={t('{n} transactions', { n: filtered.length })}
        actions={
          <>
            <Button size="sm" onClick={() => setImporting(true)}>
              <Upload size={15} /> {t('Import')}
            </Button>
            <div className={cx('relative', exportOpen && 'z-30')}>
              <Button size="sm" onClick={() => setExportOpen((v) => !v)} aria-expanded={exportOpen}>
                <Download size={15} /> {t('Export')}
              </Button>
              {exportOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setExportOpen(false)} />
                  <div className="anim-pop absolute end-0 z-20 mt-2 w-52 rounded-xl border border-line bg-card p-1 shadow-xl">
                    <button onClick={exportCsv} className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-elev">
                      <FileText size={16} /> CSV (.csv)
                    </button>
                    <button onClick={exportXlsx} className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-elev">
                      <FileSpreadsheet size={16} /> Excel (.xlsx)
                    </button>
                    <div className="px-3 pt-1 pb-2 text-[11px] text-faint">{t('Exports the {n} transactions matching your filters.', { n: filtered.length })}</div>
                  </div>
                </>
              )}
            </div>
            <Button size="sm" variant="primary" className="hidden sm:inline-flex" onClick={() => openTx()}>
              <Plus size={15} /> {t('Add')}
            </Button>
          </>
        }
      />

      <div className="sticky top-0 z-20 -mx-4 space-y-3 bg-surface/90 px-4 pt-1 pb-3 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={17} className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-faint" />
            <Input className="ps-9" placeholder="Search merchant, note or category" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search transactions')} />
            {q && (
              <button aria-label={t('Clear search')} className="absolute top-1/2 end-2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-faint hover:text-ink" onClick={() => setQ('')}>
                <X size={16} />
              </button>
            )}
          </div>
          <Button className={cx('h-11', showFilters && 'border-accent text-accent-ink')} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
            <Filter size={16} />
            <span className="hidden sm:inline">{t('Filters')}</span>
            {activeFilters > 0 && <span className="num rounded-full bg-accent px-1.5 text-[11px] text-white dark:text-[#0b0d12]">{activeFilters}</span>}
          </Button>
        </div>
        <div className="no-scrollbar overflow-x-auto">
          <Segmented
            size="sm"
            value={type}
            onChange={setType}
            options={[
              { value: 'all', label: 'All' },
              { value: 'expense', label: 'Expenses' },
              { value: 'income', label: 'Income' },
              { value: 'transfer', label: 'Transfers' },
            ]}
          />
        </div>
        {showFilters && (
          <Card className="anim-pop grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Date range">
              <Select value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
                <option value="all">{t('All time')}</option>
                <option value="this">{t('This month')}</option>
                <option value="last">{t('Last month')}</option>
                <option value="3m">{t('Last 3 months')}</option>
                <option value="year">{t('This year')}</option>
                <option value="custom">{t('Custom…')}</option>
              </Select>
            </Field>
            {preset === 'custom' && (
              <>
                <Field label="From">
                  <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label="To">
                  <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </Field>
              </>
            )}
            <Field label="Category">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t('All categories')}</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Pot">
              <Select value={pot} onChange={(e) => setPot(e.target.value)}>
                <option value="">{t('All pots')}</option>
                {data.pots.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Min amount">
                <Input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="0" />
              </Field>
              <Field label="Max amount">
                <Input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder="Any" />
              </Field>
            </div>
            {activeFilters > 0 && (
              <div className="flex items-end">
                <Button variant="ghost" onClick={clearFilters}>
                  <X size={15} /> {t('Clear filters')}
                </Button>
              </div>
            )}
          </Card>
        )}
        <div className="flex gap-4 text-sm text-muted">
          <span>
            {t('In')} <Money value={totals.inc} className="font-semibold text-good" />
          </span>
          <span>
            {t('Out')} <Money value={totals.out} className="font-semibold text-ink" />
          </span>
        </div>
      </div>

      {groups.length === 0 ? (
        <Card>
          <Empty title="No transactions found" action={activeFilters || q ? <Button onClick={() => { clearFilters(); setQ('') }}>{t('Reset search')}</Button> : <Button variant="primary" onClick={() => openTx()}>{t('Add transaction')}</Button>}>
            {activeFilters || q ? 'Try a different search or loosen the filters.' : 'Transactions you add or import will appear here.'}
          </Empty>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => {
            if (shown >= limit) return null
            shown += g.items.length
            return (
              <section key={g.date}>
                <div className="flex items-center justify-between px-2 pb-1 text-[13px] font-semibold text-muted">
                  <span>{friendlyDay(g.date)}</span>
                  {g.net !== 0 && <Money value={g.net} sign className={g.net > 0 ? 'text-good' : ''} />}
                </div>
                <Card className="p-1.5">
                  {g.items.map((t) => (
                    <TransactionRow key={t.id} tx={t} {...maps} />
                  ))}
                </Card>
              </section>
            )
          })}
          {shown < filtered.length && (
            <div className="flex justify-center">
              <Button onClick={() => setLimit((l) => l + 60)}>{t('Show more')}</Button>
            </div>
          )}
        </div>
      )}
      <ImportCsv open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}
