import Papa from 'papaparse'
import { FileUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { guessMapping, parseRows, toTransactions, type Mapping } from '../lib/importer'
import { useData } from '../store/hooks'
import { actions } from '../store/store'
import { toast } from '../store/toast'
import { Button, Field, Money, Select, Sheet, Toggle, cx } from './ui'
import { t } from '../lib/i18n'

export function ImportCsv({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData()
  const [rows, setRows] = useState<string[][] | null>(null)
  const [fileName, setFileName] = useState('')
  const [m, setM] = useState<Mapping | null>(null)

  const parsed = useMemo(() => (rows && m ? parseRows(data, rows, m) : []), [rows, m, data])
  const ok = parsed.filter((r) => r.valid && !r.duplicate)
  const cats = new Map(data.categories.map((c) => [c.id, c]))

  const reset = () => {
    setRows(null)
    setM(null)
    setFileName('')
  }
  const close = () => {
    reset()
    onClose()
  }

  const onFile = (file?: File) => {
    if (!file) return
    setFileName(file.name)
    Papa.parse<string[]>(file, {
      skipEmptyLines: true,
      complete: (res) => {
        const r = res.data.filter((x) => Array.isArray(x))
        if (!r.length) return toast('That file looks empty', { tone: 'error' })
        setRows(r)
        setM(guessMapping(r, data.accounts[0]?.id ?? ''))
      },
      error: () => toast('Could not read that CSV', { tone: 'error' }),
    })
  }

  const doImport = () => {
    if (!m) return
    const txs = toTransactions(parsed, m.accountId)
    if (!txs.length) return toast('Nothing new to import')
    actions.importTransactions(txs)
    close()
  }

  const header = rows && m ? (m.hasHeader ? rows[0] : rows[0].map((_, i) => `Column ${i + 1}`)) : []
  const colOptions = header.map((h, i) => (
    <option key={i} value={i}>
      {h || `Column ${i + 1}`}
    </option>
  ))
  const set = (p: Partial<Mapping>) => setM((s) => (s ? { ...s, ...p } : s))

  return (
    <Sheet
      open={open}
      onClose={close}
      wide
      title="Import bank statement (CSV)"
      footer={
        rows && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted">
              {t('{n} to import', { n: ok.length })}
              {parsed.some((r) => r.duplicate) && ` · ${t('{n} duplicates skipped', { n: parsed.filter((r) => r.duplicate).length })}`}
              {parsed.some((r) => !r.valid) && ` · ${t('{n} unreadable', { n: parsed.filter((r) => !r.valid).length })}`}
            </span>
            <Button variant="primary" onClick={doImport} disabled={!ok.length}>
              {t('Import {n}', { n: ok.length })}
            </Button>
          </div>
        )
      }
    >
      {!rows || !m ? (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line px-6 py-14 text-center transition hover:bg-elev">
          <FileUp size={32} className="text-accent" />
          <div className="font-semibold">{t('Choose a CSV file')}</div>
          <div className="max-w-sm text-sm text-muted">Export a statement from your bank as CSV. You’ll match the columns on the next step; duplicates are skipped automatically.</div>
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-sm">
            <span className="truncate font-medium">{fileName}</span>
            <Button size="sm" variant="ghost" onClick={reset}>
              {t('Choose another')}
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Date column">
              <Select value={m.date} onChange={(e) => set({ date: +e.target.value })}>{colOptions}</Select>
            </Field>
            <Field label="Description column">
              <Select value={m.description} onChange={(e) => set({ description: +e.target.value })}>{colOptions}</Select>
            </Field>
            <Field label="Date format">
              <Select value={m.dateFormat} onChange={(e) => set({ dateFormat: e.target.value as Mapping['dateFormat'] })}>
                <option value="auto">{t('Detect automatically')}</option>
                <option value="ymd">{t('YYYY-MM-DD')}</option>
                <option value="mdy">{t('MM/DD/YYYY')}</option>
                <option value="dmy">{t('DD/MM/YYYY')}</option>
              </Select>
            </Field>
            <Field label="Amount">
              <Select value={m.amount} onChange={(e) => set({ amount: +e.target.value })}>
                <option value={-1}>{t('Separate debit / credit columns')}</option>
                {colOptions}
              </Select>
            </Field>
            {m.amount < 0 && (
              <>
                <Field label="Debit (money out)">
                  <Select value={m.debit} onChange={(e) => set({ debit: +e.target.value })}>{colOptions}</Select>
                </Field>
                <Field label="Credit (money in)">
                  <Select value={m.credit} onChange={(e) => set({ credit: +e.target.value })}>{colOptions}</Select>
                </Field>
              </>
            )}
            <Field label="Into account">
              <Select value={m.accountId} onChange={(e) => set({ accountId: e.target.value })}>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Default pot for expenses">
              <Select value={m.expensePotId} onChange={(e) => set({ expensePotId: e.target.value })}>
                <option value="">{t('No pot')}</option>
                {data.pots.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="space-y-1 rounded-xl bg-elev px-3 py-2">
            <Toggle checked={m.hasHeader} onChange={(v) => set({ hasHeader: v })} label="First row is a header" />
            {m.amount >= 0 && <Toggle checked={m.flip} onChange={(v) => set({ flip: v })} label="Flip signs" description="Use if your bank lists spending as positive numbers" />}
          </div>
          <div>
            <div className="mb-2 text-[13px] font-medium text-muted">{t('Preview')}</div>
            <div className="overflow-hidden rounded-xl border border-line">
              <table className="w-full text-sm">
                <tbody>
                  {parsed.slice(0, 8).map((r, i) => (
                    <tr key={i} className={cx('border-b border-line last:border-0', (!r.valid || r.duplicate) && 'opacity-45')}>
                      <td className="px-3 py-2 whitespace-nowrap text-muted">{r.date ?? '—'}</td>
                      <td className="max-w-[160px] truncate px-3 py-2">{r.description || '—'}</td>
                      <td className="hidden px-3 py-2 text-muted sm:table-cell">{r.categoryId ? cats.get(r.categoryId)?.name : ''}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {r.amount != null ? <Money value={r.amount} always className={r.amount > 0 ? 'text-good' : ''} /> : '—'}
                        {r.duplicate && <span className="ms-1 text-xs">(dup)</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {parsed.length > 8 && <p className="mt-2 text-xs text-faint">…and {parsed.length - 8} more rows</p>}
          </div>
        </div>
      )}
    </Sheet>
  )
}
