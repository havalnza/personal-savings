import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { todayISO } from '../lib/dates'
import { uid } from '../lib/id'
import { centsToInput, parseMoney } from '../lib/money'
import type { Frequency, Recurring } from '../lib/types'
import { useData } from '../store/hooks'
import { actions } from '../store/store'
import { Button, Field, Input, Segmented, Select, Sheet } from './ui'
import { t } from '../lib/i18n'

export function RecurringForm({ open, onClose, item }: { open: boolean; onClose: () => void; item?: Recurring }) {
  const data = useData()
  const [type, setType] = useState<'expense' | 'income'>('expense')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [potId, setPotId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [nextDate, setNextDate] = useState(todayISO())
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setType(item?.type ?? 'expense')
    setName(item?.name ?? '')
    setAmount(centsToInput(item?.amount))
    setCategoryId(item?.categoryId ?? 'cat_subs')
    setPotId(item?.potId ?? '')
    setAccountId(item?.accountId ?? data.accounts[0]?.id ?? '')
    setFrequency(item?.frequency ?? 'monthly')
    setNextDate(item?.nextDate ?? todayISO())
    setError('')
  }, [open, item]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    const c = parseMoney(amount)
    if (!name.trim()) return setError('Add a name')
    if (!c || c <= 0) return setError('Enter an amount')
    if (!categoryId) return setError('Pick a category')
    actions.saveRecurring({
      id: item?.id ?? uid('rec'),
      name: name.trim(),
      type,
      amount: c,
      categoryId,
      potId: potId || undefined,
      accountId,
      merchant: item?.merchant ?? name.trim(),
      paymentMethod: item?.paymentMethod ?? 'card',
      frequency,
      nextDate,
      active: item?.active ?? true,
      updatedAt: Date.now(),
    })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={item ? 'Edit recurring' : 'New recurring transaction'} footer={
        <div className="flex gap-2">
          {item && (
            <Button variant="ghost" className="text-bad" onClick={() => { actions.deleteRecurring(item.id); onClose() }}>
              <Trash2 size={16} /> {t('Delete')}
            </Button>
          )}
          <Button variant="primary" size="lg" className="flex-1" onClick={save}>{t('Save')}</Button>
        </div>
      }>
      <div className="space-y-4">
        <Segmented className="w-full" value={type} onChange={(t) => { setType(t); setCategoryId(t === 'income' ? 'cat_other_income' : 'cat_subs') }} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Netflix" /></Field>
          <Field label="Amount"><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
          <Field label="Category">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {data.categories.filter((c) => c.kind === type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label={type === 'expense' ? 'Paid from pot' : 'Add to pot'}>
            <Select value={potId} onChange={(e) => setPotId(e.target.value)}>
              <option value="">{t('No pot')}</option>
              {data.pots.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Repeats">
            <Select value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
              <option value="weekly">{t('Every week')}</option>
              <option value="monthly">{t('Every month')}</option>
              <option value="yearly">{t('Every year')}</option>
            </Select>
          </Field>
          <Field label="Next date" hint="It’s added automatically on this date.">
            <Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
          </Field>
          <Field label="Account">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        </div>
        {error && <p className="text-sm font-medium text-bad">{t(error)}</p>}
      </div>
    </Sheet>
  )
}
