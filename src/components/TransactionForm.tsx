import { Camera, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { todayISO } from '../lib/dates'
import { uid } from '../lib/id'
import { compressImage } from '../lib/image'
import { centsToInput, currencySymbol, parseMoney } from '../lib/money'
import { potBalances } from '../lib/ledger'
import type { Frequency, PaymentMethod, Recurring, Transaction, TxType } from '../lib/types'
import { useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { toast } from '../store/toast'
import { useUI } from '../store/ui'
import { Button, Field, Input, Segmented, Select, Sheet, Textarea, cx } from './ui'

export const PAYMENT_METHODS: { value: PaymentMethod; label: string; emoji: string }[] = [
  { value: 'card', label: 'Card', emoji: '💳' },
  { value: 'cash', label: 'Cash', emoji: '💵' },
  { value: 'bank', label: 'Bank', emoji: '🏦' },
  { value: 'mobile', label: 'Mobile', emoji: '📱' },
  { value: 'other', label: 'Other', emoji: '🔹' },
]

interface FormState {
  type: TxType
  amount: string
  categoryId: string
  potId: string
  accountId: string
  toAccountId: string
  date: string
  merchant: string
  note: string
  paymentMethod: PaymentMethod
  receipt?: string
  repeat: 'none' | Frequency
}

export function TransactionForm() {
  const { txForm, closeTxForm } = useUI()
  const data = useData()
  const fmt = useMoney()
  const editing = txForm.tx
  const [f, setF] = useState<FormState | null>(null)
  const [error, setError] = useState('')
  const [showAllCats, setShowAllCats] = useState(false)

  useEffect(() => {
    if (!txForm.open) return
    const t = txForm.tx
    const defaultPot = data.pots.find((p) => p.name.toLowerCase().includes('free') && !p.archived) ?? data.pots.find((p) => p.type === 'spending')
    setF(
      t
        ? {
            type: t.type,
            amount: centsToInput(t.amount),
            categoryId: t.categoryId ?? '',
            potId: t.potId ?? '',
            accountId: t.accountId,
            toAccountId: t.toAccountId ?? data.accounts.find((a) => a.id !== t.accountId)?.id ?? '',
            date: t.date,
            merchant: t.merchant ?? '',
            note: t.note ?? '',
            paymentMethod: t.paymentMethod ?? 'card',
            receipt: t.receipt,
            repeat: 'none',
          }
        : {
            type: txForm.type ?? 'expense',
            amount: '',
            categoryId: '',
            potId: txForm.potId ?? (txForm.type === 'income' ? '' : defaultPot?.id ?? ''),
            accountId: data.accounts[0]?.id ?? '',
            toAccountId: data.accounts[1]?.id ?? '',
            date: todayISO(),
            merchant: '',
            note: '',
            paymentMethod: 'card',
            repeat: 'none',
          },
    )
    setError('')
    setShowAllCats(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txForm.open, txForm.tx])

  const merchants = useMemo(() => {
    const m = new Map<string, Transaction>()
    for (let i = data.transactions.length - 1; i >= 0; i--) {
      const t = data.transactions[i]
      if (t.merchant && !m.has(t.merchant)) m.set(t.merchant, t)
    }
    return m
  }, [data.transactions])

  const balances = useMemo(() => potBalances(data), [data])

  if (!f) return null
  const set = (patch: Partial<FormState>) => setF((s) => (s ? { ...s, ...patch } : s))
  const sym = currencySymbol(data.settings.currency, data.settings.locale)
  const cats = data.categories.filter((c) => c.kind === (f.type === 'income' ? 'income' : 'expense'))
  const visibleCats = showAllCats ? cats : cats.slice(0, 11)
  const selectedHidden = !showAllCats && f.categoryId && !visibleCats.some((c) => c.id === f.categoryId)

  const onMerchant = (v: string) => {
    const prev = merchants.get(v)
    // Known payee → reuse its category, pot and method
    if (prev && !editing && prev.type === f.type) {
      set({ merchant: v, categoryId: prev.categoryId ?? f.categoryId, potId: prev.potId ?? f.potId, paymentMethod: prev.paymentMethod ?? f.paymentMethod })
    } else set({ merchant: v })
  }

  const onCategory = (id: string) => {
    if (f.type === 'expense' && !editing) {
      // Suggest the pot most recently used with this category
      const last = [...data.transactions].reverse().find((t) => t.categoryId === id && t.potId)
      set({ categoryId: id, potId: last?.potId ?? f.potId })
    } else set({ categoryId: id })
  }

  const onReceipt = async (file?: File) => {
    if (!file) return
    try {
      set({ receipt: await compressImage(file) })
    } catch {
      toast('Could not read that image', { tone: 'error' })
    }
  }

  const save = () => {
    const amount = parseMoney(f.amount)
    if (!amount || amount <= 0) return setError('Enter an amount greater than zero')
    if (f.type !== 'transfer' && !f.categoryId) return setError('Pick a category')
    if (f.type === 'transfer' && f.accountId === f.toAccountId) return setError('Choose two different accounts')
    const base = editing ?? { id: uid('tx'), createdAt: Date.now(), updatedAt: Date.now() }
    const tx: Transaction = {
      ...base,
      type: f.type,
      amount,
      date: f.date || todayISO(),
      categoryId: f.type === 'transfer' ? undefined : f.categoryId,
      potId: f.type === 'transfer' ? undefined : f.potId || undefined,
      accountId: f.accountId,
      toAccountId: f.type === 'transfer' ? f.toAccountId : undefined,
      merchant: f.merchant.trim() || undefined,
      note: f.note.trim() || undefined,
      paymentMethod: f.paymentMethod,
      receipt: f.receipt,
      updatedAt: Date.now(),
    } as Transaction
    let recurring: Recurring | null = null
    if (!editing && f.repeat !== 'none' && f.type !== 'transfer') {
      const rid = uid('rec')
      tx.recurringId = rid
      const next = new Date(tx.date + 'T00:00:00')
      if (f.repeat === 'weekly') next.setDate(next.getDate() + 7)
      else if (f.repeat === 'monthly') next.setMonth(next.getMonth() + 1)
      else next.setFullYear(next.getFullYear() + 1)
      const p = (n: number) => String(n).padStart(2, '0')
      recurring = {
        id: rid,
        name: tx.merchant || data.categories.find((c) => c.id === tx.categoryId)?.name || 'Recurring',
        type: f.type as 'expense' | 'income',
        amount,
        categoryId: tx.categoryId!,
        potId: tx.potId,
        accountId: tx.accountId,
        merchant: tx.merchant,
        paymentMethod: tx.paymentMethod,
        frequency: f.repeat,
        nextDate: `${next.getFullYear()}-${p(next.getMonth() + 1)}-${p(next.getDate())}`,
        active: true,
        updatedAt: Date.now(),
      }
    }
    actions.saveTransaction(tx, { recurring })
    closeTxForm()
  }

  const remove = () => {
    if (!editing) return
    actions.deleteTransaction(editing.id)
    closeTxForm()
  }

  const typeColor = f.type === 'income' ? 'text-good' : f.type === 'transfer' ? 'text-accent' : 'text-ink'

  return (
    <Sheet
      open={txForm.open}
      onClose={closeTxForm}
      title={editing ? 'Edit transaction' : 'New transaction'}
      footer={
        <div className="flex gap-2">
          {editing && (
            <Button variant="ghost" className="text-bad" onClick={remove} aria-label="Delete transaction">
              <Trash2 size={16} /> Delete
            </Button>
          )}
          <Button variant="primary" size="lg" className="flex-1" onClick={save}>
            {editing ? 'Save changes' : `Add ${f.type}`}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {editing?.paydayId ? (
          <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs text-accent-ink">
            This income was recorded by a payday and distributed to pots. Deleting it also removes that distribution.
          </p>
        ) : (
          <Segmented
            className="w-full"
            value={f.type}
            onChange={(type) => set({ type, categoryId: '', potId: type === 'expense' ? f.potId : '' })}
            options={[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
              { value: 'transfer', label: 'Transfer' },
            ]}
          />
        )}

        <div className="flex items-baseline justify-center gap-1 py-2">
          <span className={cx('text-3xl font-semibold', typeColor)}>{sym}</span>
          <input
            autoFocus={!editing}
            inputMode="decimal"
            placeholder="0.00"
            aria-label="Amount"
            value={f.amount}
            onChange={(e) => {
              set({ amount: e.target.value.replace(/[^\d.,]/g, '') })
              setError('')
            }}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            style={{ width: `${Math.max(4, f.amount.length) + 0.6}ch` }}
            className={cx('num max-w-full bg-transparent text-center text-5xl font-bold tracking-tight outline-none placeholder:text-line', typeColor)}
          />
        </div>
        {error && <p className="-mt-3 text-center text-sm font-medium text-bad">{error}</p>}

        {f.type !== 'transfer' && (
          <div>
            <div className="mb-2 text-[13px] font-medium text-muted">Category</div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {visibleCats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onCategory(c.id)
                    setError('')
                  }}
                  className={cx(
                    'flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-center text-xs font-medium transition',
                    f.categoryId === c.id ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line hover:bg-elev',
                  )}
                >
                  <span className="text-xl">{c.emoji}</span>
                  <span className="line-clamp-1">{c.name}</span>
                </button>
              ))}
              {cats.length > 11 && (
                <button type="button" onClick={() => setShowAllCats((v) => !v)} className={cx('flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line py-2.5 text-xs font-medium text-muted hover:bg-elev', selectedHidden && 'border-accent text-accent-ink')}>
                  <span className="text-xl">{showAllCats ? '–' : '⋯'}</span>
                  {showAllCats ? 'Less' : selectedHidden ? data.categories.find((c) => c.id === f.categoryId)?.name : 'More'}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {f.type === 'transfer' ? (
            <>
              <Field label="From account">
                <Select value={f.accountId} onChange={(e) => set({ accountId: e.target.value })}>
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="To account">
                <Select value={f.toAccountId} onChange={(e) => set({ toAccountId: e.target.value })}>
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>
                  ))}
                </Select>
              </Field>
            </>
          ) : (
            <>
              <Field label={f.type === 'expense' ? 'Paid from pot' : 'Add to pot (optional)'}>
                <Select value={f.potId} onChange={(e) => set({ potId: e.target.value })}>
                  <option value="">{f.type === 'expense' ? 'No pot (unallocated money)' : 'None — keep as available'}</option>
                  {data.pots.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.emoji} {p.name} · {fmt(balances.get(p.id) ?? 0)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Account">
                <Select value={f.accountId} onChange={(e) => set({ accountId: e.target.value })}>
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>
                  ))}
                </Select>
              </Field>
            </>
          )}
          <Field label={f.type === 'income' ? 'From (payer)' : f.type === 'transfer' ? 'Description' : 'Merchant / place'}>
            <Input list="merchant-list" value={f.merchant} placeholder={f.type === 'expense' ? 'e.g. Trader Joe’s' : ''} onChange={(e) => onMerchant(e.target.value)} />
            <datalist id="merchant-list">
              {[...merchants.keys()].slice(0, 200).map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Field>
          <Field label="Date">
            <Input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
        </div>

        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">Payment method</div>
          <div className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => set({ paymentMethod: m.value })}
                className={cx('cursor-pointer rounded-full border px-3 py-1.5 text-sm transition', f.paymentMethod === m.value ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line text-muted hover:bg-elev')}
              >
                {m.emoji} {m.label}
              </button>
            ))}
          </div>
        </div>

        <Field label="Note">
          <Textarea rows={2} value={f.note} placeholder="Optional" onChange={(e) => set({ note: e.target.value })} />
        </Field>

        <div className="flex flex-wrap items-start gap-4">
          <div>
            <div className="mb-2 text-[13px] font-medium text-muted">Receipt</div>
            {f.receipt ? (
              <div className="relative">
                <a href={f.receipt} target="_blank" rel="noreferrer">
                  <img src={f.receipt} alt="Receipt" className="h-24 w-20 rounded-xl border border-line object-cover" />
                </a>
                <button type="button" aria-label="Remove receipt" onClick={() => set({ receipt: undefined })} className="absolute -top-2 -right-2 flex size-6 cursor-pointer items-center justify-center rounded-full bg-ink text-card">
                  <X size={14} />
                </button>
              </div>
            ) : (
              <label className="flex h-24 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs text-muted hover:bg-elev">
                <Camera size={20} />
                Add
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onReceipt(e.target.files?.[0])} />
              </label>
            )}
          </div>
          {!editing && f.type !== 'transfer' && (
            <Field label="Repeat" className="min-w-40 flex-1">
              <Select value={f.repeat} onChange={(e) => set({ repeat: e.target.value as FormState['repeat'] })}>
                <option value="none">Doesn’t repeat</option>
                <option value="weekly">Every week</option>
                <option value="monthly">Every month</option>
                <option value="yearly">Every year</option>
              </Select>
            </Field>
          )}
        </div>
      </div>
    </Sheet>
  )
}
