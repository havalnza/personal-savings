import { iconFromLegacy } from '../lib/icons'
import { ask } from '../components/Confirm'
import { AlertTriangle, ArrowDown, ArrowUp, Banknote, Pencil, Plus, Star, Trash2, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, IconBadge, IconPicker, Field, IconButton, Input, Money, PageHeader, Select, Sheet, Toggle, cx } from '../components/ui'
import { computeDistribution } from '../lib/distribution'
import { uid } from '../lib/id'
import { centsToInput, parseMoney } from '../lib/money'
import type { AllocationRule, IncomeSource, RuleKind } from '../lib/types'
import { useColor, useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { t, tr } from '../lib/i18n'
import { shortDate } from '../lib/dates'

interface RuleDraft {
  id: string
  potId: string
  kind: RuleKind
  value: string
}

function SourceEditor({ source, open, onClose }: { source?: IncomeSource; open: boolean; onClose: () => void }) {
  const data = useData()
  const fmt = useMoney()
  const color = useColor()
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('work')
  const [categoryId, setCategoryId] = useState('cat_salary')
  const [accountId, setAccountId] = useState('')
  const [expected, setExpected] = useState('')
  const [payDay, setPayDay] = useState('')
  const [auto, setAuto] = useState(false)
  const [resetPots, setResetPots] = useState(false)
  const [primary, setPrimary] = useState(false)
  const [rules, setRules] = useState<RuleDraft[]>([])
  const [showEmoji, setShowEmoji] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(source?.name ?? '')
    setIcon(iconFromLegacy(source?.icon, 'work'))
    setCategoryId(source?.categoryId ?? 'cat_salary')
    setAccountId(source?.accountId ?? data.accounts[0]?.id ?? '')
    setExpected(centsToInput(source?.expectedAmount))
    setPayDay(source?.payDay ? String(source.payDay) : '')
    setAuto(!!source?.autoDeposit)
    setResetPots(source ? !!source.resetPots : true)
    setPrimary(source ? data.settings.primaryIncomeSourceId === source.id : !data.incomeSources.length)
    setRules(
      (source?.rules ?? []).map((r) => ({ id: r.id, potId: r.potId, kind: r.kind, value: r.kind === 'fixed' ? centsToInput(r.value) : r.kind === 'percent' ? String(r.value / 100) : '' })),
    )
    setShowEmoji(false)
    setError('')
  }, [open, source]) // eslint-disable-line react-hooks/exhaustive-deps

  const parsedRules: AllocationRule[] = rules
    .filter((r) => r.potId)
    .map((r) => ({
      id: r.id,
      potId: r.potId,
      kind: r.kind,
      value: r.kind === 'fixed' ? Math.max(0, parseMoney(r.value) ?? 0) : r.kind === 'percent' ? Math.round(Math.max(0, parseFloat(r.value.replace(',', '.')) || 0) * 100) : 0,
    }))
  // Remainder rules always run last
  const ordered = [...parsedRules.filter((r) => r.kind !== 'remainder'), ...parsedRules.filter((r) => r.kind === 'remainder')]
  const expectedC = parseMoney(expected) ?? 0
  const preview = useMemo(() => computeDistribution(expectedC, ordered), [expectedC, JSON.stringify(ordered)]) // eslint-disable-line react-hooks/exhaustive-deps
  const pctTotal = ordered.filter((r) => r.kind === 'percent').reduce((t, r) => t + r.value, 0)

  const move = (i: number, d: -1 | 1) =>
    setRules((rs) => {
      const n = [...rs]
      const j = i + d
      if (j < 0 || j >= n.length) return rs
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })

  const save = () => {
    if (!name.trim()) return setError('Give this income a name')
    const day = payDay ? parseInt(payDay, 10) : undefined
    if (day != null && (day < 1 || day > 31)) return setError('Pay day must be between 1 and 31')
    if (auto && (!day || !expectedC)) return setError('Automatic paydays need a pay day and an expected amount')
    if (pctTotal > 10000) return setError('Percentages add up to more than 100%')
    const id = source?.id ?? uid('inc')
    actions.saveIncomeSource({
      id,
      name: name.trim(),
      icon,
      categoryId,
      accountId,
      expectedAmount: expectedC || undefined,
      payDay: day,
      autoDeposit: auto,
      resetPots,
      rules: ordered,
      lastAutoDate: source?.lastAutoDate,
      updatedAt: Date.now(),
    })
    if (primary && data.settings.primaryIncomeSourceId !== id) actions.updateSettings({ primaryIncomeSourceId: id })
    onClose()
  }

  const pots = data.pots.filter((p) => !p.archived)
  return (
    <Sheet open={open} onClose={onClose} wide title={source ? 'Edit income source' : 'New income source'} footer={<Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Save income source')}</Button>}>
      <div className="space-y-5">
        <div className="flex items-end gap-3">
          <button className="shrink-0 cursor-pointer" onClick={() => setShowEmoji((v) => !v)} aria-label={t('Choose icon')}><IconBadge icon={icon} size={44} /></button>
          <Field label="Name" className="flex-1"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Salary" /></Field>
        </div>
        {showEmoji && <IconPicker value={icon} onChange={(e) => { setIcon(e); setShowEmoji(false) }} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Usual amount"><Input inputMode="decimal" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="0" /></Field>
          <Field label="Pay day (day of month)" hint="Leave empty if irregular"><Input inputMode="numeric" value={payDay} onChange={(e) => setPayDay(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 28" /></Field>
          <Field label="Category">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {data.categories.filter((c) => c.kind === 'income').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Paid into">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="space-y-2 rounded-xl bg-elev px-3 py-2">
          <Toggle checked={primary} onChange={setPrimary} label="Main income" description="Used for the payday countdown on Home" />
          <Toggle checked={resetPots} onChange={setResetPots} label="Start a fresh month on this payday" description="Sweep leftovers in Bills & Spending pots back to available before refilling" />
          <Toggle checked={auto} onChange={setAuto} label="Record automatically on pay day" description="Uses the usual amount and these rules; you can edit or delete it afterwards" />
        </div>

        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <div className="text-sm font-semibold">{t('Distribution rules')}</div>
            <div className="text-xs text-faint">{t('Run top to bottom · remainder runs last')}</div>
          </div>
          <div className="space-y-2">
            {rules.map((r, i) => {
              const line = preview.lines.find((l) => l.ruleId === r.id)
              return (
                <div key={r.id} className="rounded-xl border border-line p-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col">
                      <button aria-label={t('Move up')} className="cursor-pointer rounded p-0.5 text-faint hover:text-ink disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
                      <button aria-label={t('Move down')} className="cursor-pointer rounded p-0.5 text-faint hover:text-ink disabled:opacity-30" disabled={i === rules.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
                    </div>
                    <Select className="h-10 min-w-0 flex-1 text-sm" value={r.potId} onChange={(e) => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, potId: e.target.value } : x)))} aria-label={t('Pot')}>
                      <option value="">{t('Choose pot…')}</option>
                      {pots.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                    <IconButton label="Remove rule" className="hover:text-bad" onClick={() => setRules((rs) => rs.filter((x) => x.id !== r.id))}><Trash2 size={15} /></IconButton>
                  </div>
                  <div className="mt-2 flex items-center gap-2 ps-7">
                    <Select className="h-9 w-36 text-sm" value={r.kind} onChange={(e) => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, kind: e.target.value as RuleKind } : x)))} aria-label={t('Rule type')}>
                      <option value="fixed">{t('Fixed amount')}</option>
                      <option value="percent">{t('Percentage')}</option>
                      <option value="remainder">{t('Remainder')}</option>
                    </Select>
                    {r.kind !== 'remainder' && (
                      <div className="relative w-28">
                        <Input inputMode="decimal" className="h-9 pe-7 text-sm" value={r.value} onChange={(e) => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, value: e.target.value } : x)))} placeholder="0" aria-label={t('Value')} />
                        <span className="pointer-events-none absolute top-1/2 end-2.5 -translate-y-1/2 text-xs text-faint">{r.kind === 'percent' ? '%' : ''}</span>
                      </div>
                    )}
                    {line && expectedC > 0 && (
                      <span className={cx('num ms-auto text-sm font-medium', line.capped ? 'text-warn' : 'text-muted')}>
                        → {fmt(line.amount)}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
            <Button size="sm" variant="soft" onClick={() => setRules((rs) => [...rs, { id: uid('rule'), potId: '', kind: rs.some((x) => x.kind === 'remainder') ? 'fixed' : 'fixed', value: '' }])}>
              <Plus size={15} /> {t('Add rule')}
            </Button>
          </div>
        </div>

        {expectedC > 0 && ordered.length > 0 && (
          <div className="rounded-xl bg-elev p-3 text-sm">
            <div className="mb-2 font-medium">{tr('With {a}:', { a: <Money value={expectedC} always /> })}</div>
            <div className="mb-3 flex h-2.5 gap-[2px] overflow-hidden rounded-full">
              {preview.lines.filter((l) => l.amount > 0).map((l) => {
                const p = data.pots.find((x) => x.id === l.potId)
                return <div key={l.ruleId} style={{ flex: l.amount, background: color(p?.color ?? '#999') }} title={p?.name} />
              })}
              {preview.unallocated > 0 && <div style={{ flex: preview.unallocated }} className="bg-line" title="Unallocated" />}
            </div>
            <div className="flex justify-between text-muted"><span>{t('Into pots')}</span><Money value={preview.allocated} always /></div>
            <div className="flex justify-between text-muted"><span>{t('Left unallocated')}</span><Money value={preview.unallocated} always /></div>
            {preview.overBy > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-warn">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                {tr('Rules ask for {a}, which is {b} more than the usual amount. Lower rules get reduced.', { a: <Money value={preview.requested} always />, b: <Money value={preview.overBy} always /> })}
              </p>
            )}
          </div>
        )}
        {error && <p className="text-sm font-medium text-bad">{t(error)}</p>}
      </div>
    </Sheet>
  )
}

export default function Income() {
  const data = useData()
  const nav = useNavigate()
  const fmt = useMoney()
  const color = useColor()
  const [params, setParams] = useSearchParams()
  const editId = params.get('edit')
  const editing = editId && editId !== 'new' ? data.incomeSources.find((s) => s.id === editId) : undefined
  const pots = new Map(data.pots.map((p) => [p.id, p]))

  return (
    <div>
      <PageHeader
        title="Income & rules"
        subtitle="Where your money comes from, and how each payment gets split"
        actions={<Button size="sm" variant="primary" onClick={() => setParams({ edit: 'new' })}><Plus size={15} /> {t('Add income')}</Button>}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {data.incomeSources.map((s) => {
          const isPrimary = data.settings.primaryIncomeSourceId === s.id
          const ordered = [...s.rules.filter((r) => r.kind !== 'remainder'), ...s.rules.filter((r) => r.kind === 'remainder')]
          const last = [...data.paydays].filter((p) => p.incomeSourceId === s.id).sort((a, b) => b.date.localeCompare(a.date))[0]
          return (
            <Card key={s.id} className="flex flex-col p-5">
              <div className="flex items-start gap-3">
                <IconBadge icon={s.icon} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-semibold">{s.name}</h3>
                    {isPrimary && <span className="flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink"><Star size={11} /> {t('Main')}</span>}
                    {s.autoDeposit && <span className="flex items-center gap-1 rounded-full bg-elev px-2 py-0.5 text-[11px] font-semibold text-muted"><Zap size={11} /> {t('Auto')}</span>}
                  </div>
                  <div className="text-sm text-muted">
                    {s.expectedAmount ? <Money value={s.expectedAmount} always /> : t('Variable amount')}
                    {s.payDay ? ` · ${t('day {n} of each month', { n: s.payDay })}` : ` · ${t('irregular')}`}
                  </div>
                  {last && <div className="text-xs text-faint">{t('Last received {date}', { date: shortDate(last.date) })}</div>}
                </div>
                <IconButton label="Edit" onClick={() => setParams({ edit: s.id })}><Pencil size={16} /></IconButton>
              </div>
              <div className="mt-4 flex-1">
                {ordered.length ? (
                  <ol className="space-y-1.5">
                    {ordered.map((r, i) => {
                      const p = pots.get(r.potId)
                      return (
                        <li key={r.id} className="flex items-center gap-2 text-sm">
                          <span className="num w-4 text-xs text-faint">{i + 1}</span>
                          <IconBadge icon={p?.icon} color={p ? color(p.color) : undefined} size={24} />
                          <span className="flex-1 truncate">{p?.name ?? t('Deleted pot')}</span>
                          <span className="num rounded-md bg-elev px-1.5 py-0.5 text-xs font-medium text-muted">
                            {r.kind === 'fixed' ? fmt(r.value) : r.kind === 'percent' ? `${r.value / 100}%` : t('Remainder')}
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <p className="text-sm text-muted">{t('No split rules. All of this income stays in your balance.')}</p>
                )}
              </div>
              <div className="mt-4 flex gap-2">
                <Button size="sm" variant="soft" onClick={() => nav(`/payday?source=${s.id}`)}><Banknote size={15} /> {t('Record payday')}</Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ms-auto text-bad"
                  onClick={async () => {
                    if (await ask({ title: t('Delete “{name}”?', { name: s.name }), message: 'Past paydays stay in your history.', confirmLabel: 'Delete', danger: true })) actions.deleteIncomeSource(s.id)
                  }}
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            </Card>
          )
        })}
      </div>
      <Card className="mt-6 p-5 text-sm text-muted">
        <div className="mb-1 font-semibold text-ink">{t('How rules work')}</div>
        {t('Rules run in order. Fixed amounts and percentages (of the full payment) are taken first, top to bottom, so put bills first, then savings. If the money runs out, the lower rules get less and you will be warned. A remainder rule takes whatever is left. You can always change the split before saving a payday.')}
      </Card>
      <SourceEditor open={!!editId} source={editing} onClose={() => setParams({})} />
    </div>
  )
}
