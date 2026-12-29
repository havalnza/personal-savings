import { Camera, ChevronDown, MoreHorizontal, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { todayISO } from '../lib/dates'
import { iconFor } from '../lib/icons'
import { uid } from '../lib/id'
import { compressImage } from '../lib/image'
import { centsToInput, currencySymbol, parseMoney } from '../lib/money'
import { potBalances } from '../lib/ledger'
import { bucketOfCategory, bucketOfTx, currentWeek, weeklyPotMap } from '../lib/weeks'
import type { Frequency, PaymentMethod, Recurring, Transaction, TxType } from '../lib/types'
import { useColor, useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { toast } from '../store/toast'
import { useUI } from '../store/ui'
import { Button, Field, IconBadge, IconPicker, Input, Segmented, Select, Sheet, Textarea, Toggle, cx } from './ui'
import { PALETTE } from '../lib/palette'
import { t } from '../lib/i18n'

function AccountIcon({ icon }: { icon: string }) {
  const I = iconFor(icon)
  return <I size={15} className="shrink-0" />
}

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'card', label: 'Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'other', label: 'Other' },
]

interface FormState {
  type: TxType
  amount: string
  categoryId: string
  potId: string
  /** Weekly plan line the money comes from; '' = not weekly money */
  weeklyId: string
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
  const color = useColor()
  const editing = txForm.tx
  const [f, setF] = useState<FormState | null>(null)
  const [error, setError] = useState('')
  const [showAllCats, setShowAllCats] = useState(false)
  const [newCat, setNewCat] = useState(false)
  const [more, setMore] = useState(false)
  /** True once a pot was picked on purpose (or the form was opened from a pot), so category doesn't change it. */
  const [potPicked, setPotPicked] = useState(false)
  /** Editing: the user changed where the money comes from (otherwise keep it exactly as it was). */
  const [sourceChanged, setSourceChanged] = useState(false)

  useEffect(() => {
    if (!txForm.open) return
    const t = txForm.tx
    const plan = (data.settings.weekly?.buckets ?? []).filter((b) => b.amount > 0)
    const bucketIds = new Set(plan.map((b) => b.id))
    const txBucket = t ? bucketOfTx(t, bucketOfCategory(plan), bucketIds, weeklyPotMap(plan)) ?? '' : ''
    const defaultPot = data.pots.find((p) => (p.id === 'pot_free' || p.name.toLowerCase().includes('free')) && !p.archived) ?? data.pots.find((p) => p.type === 'spending')
    setF(
      t
        ? {
            type: t.type,
            amount: centsToInput(t.amount),
            categoryId: t.categoryId ?? '',
            potId: txBucket ? '' : t.potId ?? '',
            weeklyId: txBucket,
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
            // New expense: weekly money by default (if you have a plan), else the default pot
            potId: txForm.potId ?? (txForm.type === 'income' || plan.length ? '' : defaultPot?.id ?? ''),
            weeklyId: txForm.potId || txForm.type === 'income' ? '' : plan[0]?.id ?? '',
            accountId: (data.accounts.find((a) => !a.holder) ?? data.accounts[0])?.id ?? '',
            toAccountId: data.accounts.filter((a) => !a.holder)[1]?.id ?? data.accounts[1]?.id ?? '',
            date: todayISO(),
            merchant: '',
            note: '',
            paymentMethod: 'card',
            repeat: 'none',
          },
    )
    setError('')
    setShowAllCats(false)
    setMore(false)
    setPotPicked(!!txForm.potId || !!txForm.tx)
    setSourceChanged(false)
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
  /** The things you bought most recently, as quick picks. */
  const recentItems = useMemo(() => {
    const out: string[] = []
    for (let i = data.transactions.length - 1; i >= 0 && out.length < 6; i--) {
      const t = data.transactions[i]
      if (t.type === (f?.type ?? 'expense') && t.merchant && !out.includes(t.merchant)) out.push(t.merchant)
    }
    return out
  }, [data.transactions, f?.type])
  const week = useMemo(() => currentWeek(data, f?.date || todayISO()), [data, f?.date])
  const weekLines = week.lines.filter((l) => l.bucket.amount > 0)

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
      const src = potPicked ? {} : sourceFor(prev.categoryId ?? f.categoryId, prev)
      set({ merchant: v, categoryId: prev.categoryId ?? f.categoryId, paymentMethod: prev.paymentMethod ?? f.paymentMethod, ...src })
    } else set({ merchant: v })
  }

  const plan = (data.settings.weekly?.buckets ?? []).filter((b) => b.amount > 0)
  const planIds = new Set(plan.map((b) => b.id))
  const byCat = bucketOfCategory(plan)
  const potToBucket = weeklyPotMap(data.settings.weekly?.buckets ?? [])
  const potRank = { spending: 0, bills: 1, savings: 2 } as const
  const activePots = data.pots.filter((p) => !p.archived && !potToBucket.has(p.id)).sort((a, b) => potRank[a.type] - potRank[b.type] || a.order - b.order)
  const selectedPot = activePots.find((p) => p.id === f.potId)
  const amountCents = parseMoney(f.amount) ?? 0
  // When editing, this expense is already counted in the pot's balance
  const potBefore = (selectedPot ? balances.get(selectedPot.id) ?? 0 : 0) + (editing && editing.type === 'expense' && editing.potId === f.potId ? editing.amount : 0)
  const potAfter = potBefore - amountCents
  const selectedLine = weekLines.find((l) => l.bucket.id === f.weeklyId)
  // When editing, this expense is already counted in its week
  const lineBefore = selectedLine
    ? selectedLine.left + (editing && bucketOfTx(editing, byCat, planIds, potToBucket) === f.weeklyId && week.transactions.some((x) => x.id === editing.id) ? editing.amount : 0)
    : 0
  const lineAfter = lineBefore - amountCents
  const account = data.accounts.find((a) => a.id === f.accountId)
  const othersCard = !!account?.holder && f.type !== 'transfer'
  const payAccounts = data.accounts.filter((a) => a.id === f.accountId || (f.type === 'expense' ? a.type !== 'savings' : !a.holder))

  const onAccount = (id: string) => {
    const a = data.accounts.find((x) => x.id === id)
    set({
      accountId: id,
      ...(a?.holder ? { potId: '' } : {}),
      ...(a?.type === 'cash' ? { paymentMethod: 'cash' as const } : f.paymentMethod === 'cash' ? { paymentMethod: 'card' as const } : {}),
    })
  }

  /** Suggest where the money comes from for a category: its weekly line, else the pot last used with it. */
  function sourceFor(categoryId: string, prev?: Transaction): Partial<FormState> {
    if (prev) {
      const b = bucketOfTx(prev, byCat, planIds, potToBucket)
      if (b) return { weeklyId: b, potId: '' }
      if (prev.potId && !othersCard) return { weeklyId: '', potId: prev.potId }
    }
    const b = byCat.get(categoryId)
    if (b) return { weeklyId: b, potId: '' }
    if (othersCard) return {}
    const last = [...data.transactions].reverse().find((t) => t.categoryId === categoryId && t.potId)
    return last?.potId ? { weeklyId: '', potId: last.potId } : {}
  }

  const onCategory = (id: string) => {
    if (f.type === 'expense' && !editing && !potPicked) set({ categoryId: id, ...sourceFor(id) })
    else set({ categoryId: id })
  }

  const pickWeekly = (id: string) => {
    set({ weeklyId: id, potId: '' })
    setPotPicked(true)
    setSourceChanged(true)
  }
  const pickPot = (id: string) => {
    set({ potId: id, weeklyId: '' })
    setPotPicked(true)
    setSourceChanged(true)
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
      // Weekly money comes out of that line's own pot; someone else's card is not your money
      potId:
        f.type === 'transfer' || othersCard
          ? undefined
          : f.weeklyId
            ? plan.find((b) => b.id === f.weeklyId)?.potId
            : f.potId || undefined,
      weeklyId: f.type === 'expense' ? f.weeklyId : undefined,
      accountId: f.accountId,
      toAccountId: f.type === 'transfer' ? f.toAccountId : undefined,
      merchant: f.merchant.trim() || undefined,
      note: f.note.trim() || undefined,
      paymentMethod: f.paymentMethod,
      receipt: f.receipt,
      updatedAt: Date.now(),
    } as Transaction
    if (editing && !sourceChanged && editing.type === f.type && !othersCard) {
      tx.potId = editing.potId
      tx.weeklyId = editing.weeklyId
    }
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
        name: tx.merchant || data.categories.find((c) => c.id === tx.categoryId)?.name || t('Recurring'),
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

  const yesterday = (() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  })()
  const today = todayISO()
  const dateChoice = f.date === today ? 'today' : f.date === yesterday ? 'yesterday' : 'other'
  const chip = (active: boolean) =>
    cx('cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition', active ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line text-muted hover:bg-elev')

  return (
    <Sheet
      open={txForm.open}
      onClose={closeTxForm}
      title={
        editing
          ? 'Edit'
          : f.type === 'income'
            ? 'Add income'
            : f.type === 'transfer'
              ? 'Move between accounts'
              : txForm.potId && selectedPot
                ? t('Spend from {name}', { name: selectedPot.name })
                : 'Add expense'
      }
      footer={
        <div className="flex gap-2">
          {editing && (
            <Button variant="ghost" className="text-bad" onClick={remove} aria-label="Delete transaction">
              <Trash2 size={16} /> {t('Delete')}
            </Button>
          )}
          <Button variant="primary" size="lg" className="flex-1" onClick={save}>
            {t('Save')}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {editing?.paydayId && (
          <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs text-accent-ink">
            {t('This income came from a payday and was split into pots. Deleting it also removes that split.')}
          </p>
        )}
        {!editing?.paydayId && f.type !== 'transfer' && (
          <Segmented
            className="w-full"
            value={f.type}
            onChange={(type) => set({ type, categoryId: '', potId: type === 'expense' ? f.potId : '' })}
            options={[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
            ]}
          />
        )}

        <div className="py-1 text-center">
          <div className="flex items-baseline justify-center gap-2">
            <span className={cx('text-2xl font-semibold', typeColor)}>{sym}</span>
            <input
              autoFocus={!editing}
              inputMode="decimal"
              placeholder="0"
              aria-label="Amount"
              value={f.amount}
              onChange={(e) => {
                set({ amount: e.target.value.replace(/[^\d.,]/g, '') })
                setError('')
              }}
              onKeyDown={(e) => e.key === 'Enter' && save()}
              style={{ width: `${Math.max(1, f.amount.length) + 0.3}ch` }}
              className={cx('num max-w-full bg-transparent text-center text-5xl font-bold tracking-tight outline-none placeholder:text-line', typeColor)}
            />
          </div>
          {error && <p className="mt-1 text-sm font-medium text-bad">{t(error)}</p>}
        </div>

        {f.type !== 'transfer' && (
          <div>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">{t(f.type === 'expense' ? 'What did you buy?' : 'Where is it from?')}</span>
              <Input
                list="merchant-list"
                value={f.merchant}
                placeholder={f.type === 'expense' ? 'e.g. Shoes, lunch, phone credit' : 'e.g. Salary'}
                onChange={(e) => onMerchant(e.target.value)}
                className="text-[15px]"
              />
            </label>
            <datalist id="merchant-list">
              {[...merchants.keys()].slice(0, 200).map((m) => <option key={m} value={m} />)}
            </datalist>
            {!f.merchant && recentItems.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {recentItems.map((m) => (
                  <button key={m} type="button" onClick={() => onMerchant(m)} className="cursor-pointer rounded-full border border-line px-2.5 py-1 text-xs text-muted transition hover:bg-elev">
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {f.type !== 'transfer' && (
          <div>
            <div className="mb-2 text-[13px] font-medium text-muted">{t('Category')}</div>
            <div className="grid grid-cols-4 gap-2">
              {visibleCats.map((c) => {
                const active = f.categoryId === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onCategory(c.id)
                      setError('')
                    }}
                    className={cx(
                      'flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-center text-xs font-medium transition',
                      active ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line hover:bg-elev',
                    )}
                  >
                    <IconBadge icon={c.icon} color={color(c.color)} size={30} />
                    <span className="line-clamp-2 leading-tight break-words">{c.name}</span>
                  </button>
                )
              })}
              {cats.length > 11 && (
                <button
                  type="button"
                  onClick={() => setShowAllCats((v) => !v)}
                  className={cx('flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-2.5 text-xs font-medium text-muted hover:bg-elev', selectedHidden && 'border-accent text-accent-ink')}
                >
                  <MoreHorizontal size={22} />
                  {showAllCats ? t('Less') : selectedHidden ? data.categories.find((c) => c.id === f.categoryId)?.name : t('More')}
                </button>
              )}
              {(showAllCats || cats.length <= 11) && (
                <button
                  type="button"
                  onClick={() => setNewCat(true)}
                  className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-accent/50 py-2.5 text-xs font-medium text-accent-ink hover:bg-accent-soft"
                >
                  <Plus size={22} />
                  {t('New category')}
                </button>
              )}
            </div>
          </div>
        )}

        {f.type === 'expense' && (
          <div>
            <div className="mb-2 text-[13px] font-medium text-muted">{t('Which money is this from?')}</div>
            {weekLines.length > 0 && (
              <>
                <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-faint uppercase">{t('Weekly money (this week)')}</div>
                <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {weekLines.map(({ bucket, left }) => (
                    <SourceButton
                      key={bucket.id}
                      active={f.weeklyId === bucket.id}
                      onClick={() => pickWeekly(bucket.id)}
                      icon={bucket.icon}
                      color={color(bucket.color)}
                      name={bucket.name}
                      sub={t('{a} left', { a: fmt(left) })}
                      negative={left < 0}
                    />
                  ))}
                </div>
              </>
            )}
            {!othersCard && (
              <>
                {weekLines.length > 0 && <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-faint uppercase">{t('Pots')}</div>}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {activePots.map((p) => {
                    const bal = balances.get(p.id) ?? 0
                    return (
                      <SourceButton
                        key={p.id}
                        active={!f.weeklyId && f.potId === p.id}
                        onClick={() => pickPot(p.id)}
                        icon={p.icon}
                        color={color(p.color)}
                        name={p.name}
                        sub={fmt(bal)}
                        negative={bal < 0}
                      />
                    )
                  })}
                  <button
                    type="button"
                    aria-pressed={!f.potId && !f.weeklyId}
                    onClick={() => pickPot('')}
                    className={cx(
                      'flex cursor-pointer items-center justify-center rounded-xl border border-dashed px-2.5 py-2 text-[13px] font-medium transition',
                      !f.potId && !f.weeklyId ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line text-muted hover:bg-elev',
                    )}
                  >
                    {t('None of these')}
                  </button>
                </div>
              </>
            )}
            {amountCents > 0 && selectedLine && (
              <p className={cx('mt-2 text-xs', lineAfter < 0 ? 'font-medium text-bad' : 'text-muted')}>
                {lineAfter < 0
                  ? t('This is more than what is left in {name} this week ({a})', { name: selectedLine.bucket.name, a: fmt(lineBefore) })
                  : t('After this, {name} will have {a} left this week', { name: selectedLine.bucket.name, a: fmt(lineAfter) })}
              </p>
            )}
            {amountCents > 0 && !selectedLine && selectedPot && !othersCard && (
              <p className={cx('mt-2 text-xs', potAfter < 0 ? 'font-medium text-bad' : 'text-muted')}>
                {potAfter < 0
                  ? t('Not enough in {name}: only {a} left', { name: selectedPot.name, a: fmt(potBefore) })
                  : t('After this, {name} will have {a} left', { name: selectedPot.name, a: fmt(potAfter) })}
                {weekLines.length > 0 && ` ${t('Your weekly money is not touched.')}`}
              </p>
            )}
          </div>
        )}

        {f.type === 'transfer' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="From account">
              <Select value={f.accountId} onChange={(e) => set({ accountId: e.target.value })}>
                {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
            <Field label="To account">
              <Select value={f.toAccountId} onChange={(e) => set({ toAccountId: e.target.value })}>
                {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
          </div>
        )}

        {f.type !== 'transfer' && payAccounts.length > 1 && (
          <div>
            <div className="mb-2 text-[13px] font-medium text-muted">{t(f.type === 'expense' ? 'Paid with' : 'Received in')}</div>
            <div className="flex flex-wrap gap-2">
              {payAccounts.map((a) => (
                <button key={a.id} type="button" onClick={() => onAccount(a.id)} className={cx(chip(f.accountId === a.id), 'inline-flex items-center gap-1.5')}>
                  <AccountIcon icon={a.icon} />
                  {a.name}
                </button>
              ))}
            </div>
            {othersCard && (
              <p className="mt-2 text-xs text-muted">
                {t("{name}'s money: it still counts in your weekly plan, but it is not taken from your balance or pots.", { name: account!.holder! })}
              </p>
            )}
          </div>
        )}

        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">{t('Date')}</div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={chip(dateChoice === 'today')} onClick={() => set({ date: today })}>{t('Today')}</button>
            <button type="button" className={chip(dateChoice === 'yesterday')} onClick={() => set({ date: yesterday })}>{t('Yesterday')}</button>
            <Input type="date" aria-label={t('Pick a date')} value={f.date} onChange={(e) => set({ date: e.target.value })} className={cx('h-9 w-auto rounded-full text-sm', dateChoice === 'other' && 'border-accent')} />
          </div>
        </div>

        <button type="button" onClick={() => setMore((v) => !v)} className="flex w-full cursor-pointer items-center justify-between rounded-xl bg-elev px-4 py-3 text-sm font-medium" aria-expanded={more}>
          {t('More options')}
          <ChevronDown size={18} className={cx('transition', more && 'rotate-180')} />
        </button>

        {more && (
          <div className="space-y-5">
            {f.type === 'income' && (
              <Field label="Put it in pot">
                <Select value={f.potId} onChange={(e) => set({ potId: e.target.value })}>
                  <option value="">{t('No pot')}</option>
                  {data.pots.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({fmt(balances.get(p.id) ?? 0)})</option>
                  ))}
                </Select>
              </Field>
            )}
            <div>
              <div className="mb-2 text-[13px] font-medium text-muted">{t('Payment type')}</div>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <button key={m.value} type="button" onClick={() => set({ paymentMethod: m.value })} className={chip(f.paymentMethod === m.value)}>
                    {t(m.label)}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Note">
              <Textarea rows={2} value={f.note} placeholder="Optional" onChange={(e) => set({ note: e.target.value })} />
            </Field>
            <div className="flex flex-wrap items-start gap-4">
              <div>
                <div className="mb-2 text-[13px] font-medium text-muted">{t('Receipt photo')}</div>
                {f.receipt ? (
                  <div className="relative">
                    <a href={f.receipt} target="_blank" rel="noreferrer">
                      <img src={f.receipt} alt="Receipt" className="h-24 w-20 rounded-xl border border-line object-cover" />
                    </a>
                    <button type="button" aria-label={t('Remove receipt')} onClick={() => set({ receipt: undefined })} className="absolute -top-2 -end-2 flex size-6 cursor-pointer items-center justify-center rounded-full bg-ink text-card">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label className="flex h-24 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs text-muted hover:bg-elev">
                    <Camera size={20} />
                    {t('Add')}
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onReceipt(e.target.files?.[0])} />
                  </label>
                )}
              </div>
              {!editing && f.type !== 'transfer' && (
                <Field label="Repeat" className="min-w-40 flex-1">
                  <Select value={f.repeat} onChange={(e) => set({ repeat: e.target.value as FormState['repeat'] })}>
                    <option value="none">{t('Does not repeat')}</option>
                    <option value="weekly">{t('Every week')}</option>
                    <option value="monthly">{t('Every month')}</option>
                    <option value="yearly">{t('Every year')}</option>
                  </Select>
                </Field>
              )}
            </div>
            {!editing && data.accounts.length > 1 && (
              <Toggle
                checked={f.type === 'transfer'}
                onChange={(v) => set({ type: v ? 'transfer' : 'expense', categoryId: '' })}
                label="Move money between my accounts"
                description="Not spending or income, e.g. bank to cash"
              />
            )}
          </div>
        )}
      </div>
      <NewCategorySheet
        open={newCat}
        kind={f.type === 'income' ? 'income' : 'expense'}
        onClose={() => setNewCat(false)}
        onCreated={(id) => {
          setNewCat(false)
          onCategory(id)
          setShowAllCats(true)
        }}
      />
    </Sheet>
  )
}

/** Make your own category without leaving the form. */
function NewCategorySheet({ open, kind, onClose, onCreated }: { open: boolean; kind: 'expense' | 'income'; onClose: () => void; onCreated: (id: string) => void }) {
  const color = useColor()
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('other')
  const [error, setError] = useState('')
  useEffect(() => {
    if (open) {
      setName('')
      setIcon('other')
      setError('')
    }
  }, [open])
  const c = PALETTE[(name.length * 7) % PALETTE.length].light
  const save = () => {
    if (!name.trim()) return setError(t('Enter a name'))
    const id = uid('cat')
    actions.saveCategory({ id, name: name.trim(), icon, color: c, kind, updatedAt: Date.now() })
    onCreated(id)
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New category"
      footer={
        <div>
          {error && <p className="mb-2 text-sm font-medium text-bad">{error}</p>}
          <Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-end gap-3">
          <IconBadge icon={icon} color={color(c)} size={44} />
          <Field label="Name" className="flex-1">
            <Input autoFocus value={name} placeholder="e.g. Cigarettes, Hookah, Car wash" onChange={(e) => { setName(e.target.value); setError('') }} onKeyDown={(e) => e.key === 'Enter' && save()} />
          </Field>
        </div>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">{t('Icon')}</div>
          <IconPicker value={icon} onChange={setIcon} color={color(c)} />
        </div>
      </div>
    </Sheet>
  )
}

/** One choice in "Which money is this from?": a weekly line or a pot. */
function SourceButton({ active, onClick, icon, color, name, sub, negative }: { active: boolean; onClick: () => void; icon: string; color: string; name: string; sub: string; negative?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-start transition',
        active ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line hover:bg-elev',
      )}
    >
      <IconBadge icon={icon} color={color} size={30} />
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate text-[13px] font-medium', active && 'text-accent-ink')}>{name}</span>
        <span className={cx('block truncate text-[11px]', negative ? 'text-bad' : 'text-faint')}>{sub}</span>
      </span>
    </button>
  )
}
