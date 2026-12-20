import { useEffect, useMemo, useState } from 'react'
import { potBalances } from '../lib/ledger'
import { todayISO } from '../lib/dates'
import { debtLeft, debtPeople } from '../lib/debts'
import { t } from '../lib/i18n'
import { iconFor } from '../lib/icons'
import { uid } from '../lib/id'
import { centsToInput, currencySymbol, parseMoney } from '../lib/money'
import type { Debt } from '../lib/types'
import { useColor, useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { Button, Field, IconBadge, Input, Segmented, Sheet, cx } from './ui'

const chip = (active: boolean) =>
  cx('inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition', active ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line text-muted hover:bg-elev')

/** Your own accounts (not family cards), plus "don't change my balance". */
function AccountChips({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const data = useData()
  const accounts = data.accounts.filter((a) => !a.holder)
  return (
    <div className="flex flex-wrap gap-2">
      {accounts.map((a) => {
        const I = iconFor(a.icon)
        return (
          <button key={a.id} type="button" className={chip(value === a.id)} onClick={() => onChange(a.id)}>
            <I size={15} className="shrink-0" /> {a.name}
          </button>
        )
      })}
      <button type="button" className={chip(value === '')} onClick={() => onChange('')}>{t("Don't change my balance")}</button>
    </div>
  )
}

/** Pick the pot the money comes out of or goes into (or no pot). */
function PotChips({ value, onChange, label, amount, out }: { value: string; onChange: (id: string) => void; label: string; amount: number; out: boolean }) {
  const data = useData()
  const fmt = useMoney()
  const color = useColor()
  const balances = useMemo(() => potBalances(data), [data])
  const rank = { spending: 0, bills: 1, savings: 2 } as const
  const pots = data.pots.filter((p) => !p.archived).sort((a, b) => rank[a.type] - rank[b.type] || a.order - b.order)
  const sel = pots.find((p) => p.id === value)
  const before = sel ? balances.get(sel.id) ?? 0 : 0
  const after = before + (out ? -amount : amount)
  return (
    <div>
      <div className="mb-2 text-[13px] font-medium text-muted">{t(label)}</div>
      <div className="grid grid-cols-2 gap-2">
        {pots.map((p) => {
          const active = value === p.id
          const bal = balances.get(p.id) ?? 0
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(p.id)}
              className={cx('flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-start transition', active ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line hover:bg-elev')}
            >
              <IconBadge icon={p.icon} color={color(p.color)} size={30} />
              <span className="min-w-0 flex-1">
                <span className={cx('block truncate text-[13px] font-medium', active && 'text-accent-ink')}>{p.name}</span>
                <span className={cx('block truncate text-[11px]', bal < 0 ? 'text-bad' : 'text-faint')}>{fmt(bal)}</span>
              </span>
            </button>
          )
        })}
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange('')}
          className={cx('flex cursor-pointer items-center justify-center rounded-xl border border-dashed px-2.5 py-2 text-[13px] font-medium transition', !value ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line text-muted hover:bg-elev')}
        >
          {t('No pot')}
        </button>
      </div>
      {sel && amount > 0 && (
        <p className={cx('mt-2 text-xs', after < 0 ? 'font-medium text-bad' : 'text-muted')}>
          {after < 0 && out
            ? t('Not enough in {name}: only {a} left', { name: sel.name, a: fmt(before) })
            : t('After this, {name} will have {a} left', { name: sel.name, a: fmt(after) })}
        </p>
      )}
    </div>
  )
}

function AmountInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const s = useData().settings
  return (
    <span className="flex items-center gap-2">
      <Input
        inputMode="decimal"
        autoFocus={autoFocus}
        value={value}
        placeholder="0"
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
        className="num text-lg font-semibold"
      />
      <span className="shrink-0 text-sm text-muted">{currencySymbol(s.currency, s.locale)}</span>
    </span>
  )
}

/** Add or edit a debt: "I lent money" or "I borrowed money". */
export function DebtForm({ open, onClose, debt }: { open: boolean; onClose: () => void; debt?: Debt }) {
  const data = useData()
  const defaultAccount = data.accounts.find((a) => !a.holder && a.type === 'cash')?.id ?? data.accounts.find((a) => !a.holder)?.id ?? ''
  const [f, setF] = useState({ direction: 'lent' as Debt['direction'], person: '', amount: '', date: todayISO(), accountId: defaultAccount, potId: '', dueDate: '', note: '' })
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    setError('')
    setF(
      debt
        ? { direction: debt.direction, person: debt.person, amount: centsToInput(debt.amount), date: debt.date, accountId: debt.accountId ?? '', potId: debt.potId ?? '', dueDate: debt.dueDate ?? '', note: debt.note ?? '' }
        : { direction: 'lent', person: '', amount: '', date: todayISO(), accountId: defaultAccount, potId: '', dueDate: '', note: '' },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const set = (patch: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...patch }))
    setError('')
  }
  const lent = f.direction === 'lent'

  const save = () => {
    const person = f.person.trim()
    if (!person) return setError(t('Enter a name'))
    const amount = parseMoney(f.amount)
    if (!amount || amount <= 0) return setError(t('Enter an amount'))
    if (debt && amount < debt.amount - debtLeft(debt)) return setError(t('That is less than what was already paid back'))
    actions.saveDebt({
      id: debt?.id ?? uid('debt'),
      person,
      direction: f.direction,
      amount,
      date: f.date || todayISO(),
      accountId: f.accountId || undefined,
      potId: f.potId || undefined,
      dueDate: f.dueDate || undefined,
      note: f.note.trim() || undefined,
      payments: debt?.payments ?? [],
      createdAt: debt?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    })
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={debt ? 'Edit debt' : 'Add a debt'}
      footer={
        <div>
          {error && <p className="mb-2 text-sm font-medium text-bad">{error}</p>}
          <Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Segmented
          className="w-full"
          value={f.direction}
          onChange={(direction) => set({ direction })}
          options={[
            { value: 'lent', label: 'I gave money (lent)' },
            { value: 'borrowed', label: 'I took money (borrowed)' },
          ]}
        />
        <p className="text-sm text-muted">{t(lent ? 'Someone will pay you back.' : 'You will pay someone back.')}</p>
        <Field label={lent ? 'Who did you give it to?' : 'Who did you take it from?'}>
          <Input list="debt-people" value={f.person} placeholder="e.g. Ahmed" autoFocus={!debt} onChange={(e) => set({ person: e.target.value })} />
          <datalist id="debt-people">
            {debtPeople(data).map((p) => <option key={p} value={p} />)}
          </datalist>
        </Field>
        <Field label="How much?">
          <AmountInput value={f.amount} onChange={(amount) => set({ amount })} />
        </Field>
        <Field label="Date">
          <Input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">{t(lent ? 'The money came from' : 'The money went into')}</div>
          <AccountChips value={f.accountId} onChange={(accountId) => set({ accountId })} />
          <p className="mt-2 text-xs text-faint">{t('This is not counted as spending or income. It only changes the balance of the account you pick.')}</p>
        </div>
        <PotChips
          label={lent ? 'Which pot is this money from?' : 'Which pot should this money go into?'}
          value={f.potId}
          onChange={(potId) => set({ potId })}
          amount={parseMoney(f.amount) ?? 0}
          out={lent}
        />
        <Field label="Pay back by (optional)">
          <Input type="date" value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
        </Field>
        <Field label="Note (optional)">
          <Input value={f.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
      </div>
    </Sheet>
  )
}

/** Record money paid back on a debt (part or all of it). */
export function PaymentForm({ open, onClose, debt }: { open: boolean; onClose: () => void; debt?: Debt }) {
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [accountId, setAccountId] = useState('')
  const [potId, setPotId] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open || !debt) return
    setPotId(debt.potId ?? '')
    setAmount(centsToInput(debtLeft(debt)))
    setDate(todayISO())
    setAccountId(debt.accountId ?? '')
    setError('')
  }, [open, debt])
  if (!debt) return null
  const left = debtLeft(debt)
  const lent = debt.direction === 'lent'

  const save = () => {
    const v = parseMoney(amount)
    if (!v || v <= 0) return setError(t('Enter an amount'))
    if (v > left) return setError(t('That is more than what is left'))
    actions.addDebtPayment(debt.id, { id: uid('dp'), date: date || todayISO(), amount: v, accountId: accountId || undefined, potId: potId || undefined })
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={lent ? t('{name} paid you back', { name: debt.person }) : t('You paid {name} back', { name: debt.person })}
      footer={
        <div>
          {error && <p className="mb-2 text-sm font-medium text-bad">{error}</p>}
          <Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="How much?">
          <AmountInput value={amount} autoFocus onChange={(v) => { setAmount(v); setError('') }} />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">{t(lent ? 'The money went into' : 'The money came from')}</div>
          <AccountChips value={accountId} onChange={setAccountId} />
        </div>
        <PotChips
          label={lent ? 'Which pot should this money go into?' : 'Which pot is this money from?'}
          value={potId}
          onChange={setPotId}
          amount={parseMoney(amount) ?? 0}
          out={!lent}
        />
      </div>
    </Sheet>
  )
}
