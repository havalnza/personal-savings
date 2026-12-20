import { ArrowDownLeft, ArrowUpRight, Check, HandCoins, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ask } from '../components/Confirm'
import { DebtForm, PaymentForm } from '../components/DebtForms'
import { Button, Card, Empty, IconButton, Money, PageHeader, ProgressBar, Segmented, Sheet, cx } from '../components/ui'
import { format, parseISO, todayISO } from '../lib/dates'
import { debtLeft, debtPaid, debtTotals } from '../lib/debts'
import { t, tr } from '../lib/i18n'
import type { Debt } from '../lib/types'
import { useData } from '../store/hooks'
import { actions } from '../store/store'

const day = (d: string) => format(parseISO(d), 'd MMM yyyy')

export default function Debts() {
  const data = useData()
  const [tab, setTab] = useState<'open' | 'paid'>('open')
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const tot = debtTotals(data)
  const list = useMemo(
    () =>
      [...(data.debts ?? [])]
        .filter((d) => (tab === 'open' ? debtLeft(d) > 0 : debtLeft(d) === 0))
        .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date))),
    [data.debts, tab],
  )
  const current = data.debts.find((d) => d.id === openId)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Debts"
        subtitle="Money you lent to people or borrowed from them"
        actions={<Button size="sm" variant="primary" onClick={() => setAdding(true)}><Plus size={15} /> {t('Add a debt')}</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted"><ArrowUpRight size={14} className="text-good" /> {t('People owe you')}</div>
          <Money value={tot.owedToMe} className="mt-1 block text-xl font-bold text-good" />
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted"><ArrowDownLeft size={14} className="text-bad" /> {t('You owe')}</div>
          <Money value={tot.iOwe} className="mt-1 block text-xl font-bold text-bad" />
        </Card>
      </div>

      <Segmented
        className="mb-4 w-full"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'open', label: 'Not paid yet' },
          { value: 'paid', label: 'Paid back' },
        ]}
      />

      <Card className="p-2">
        {list.length ? (
          list.map((d) => <DebtRow key={d.id} debt={d} onClick={() => setOpenId(d.id)} />)
        ) : (
          <Empty
            icon={<HandCoins size={28} />}
            title={tab === 'open' ? 'No debts yet' : 'Nothing paid back yet'}
            action={tab === 'open' ? <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} /> {t('Add a debt')}</Button> : undefined}
          >
            {tab === 'open' ? t('Lent money to a friend or borrowed some? Write it here.') : undefined}
          </Empty>
        )}
      </Card>

      <DebtForm open={adding} onClose={() => setAdding(false)} />
      <DebtDetail debt={current} onClose={() => setOpenId(null)} />
    </div>
  )
}

function DebtRow({ debt, onClick }: { debt: Debt; onClick: () => void }) {
  const lent = debt.direction === 'lent'
  const left = debtLeft(debt)
  const paid = debtPaid(debt)
  const overdue = left > 0 && debt.dueDate && debt.dueDate < todayISO()
  const pot = useData().pots.find((p) => p.id === debt.potId)
  return (
    <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-start transition hover:bg-elev">
      <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-full', lent ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad')}>
        {lent ? <ArrowUpRight size={19} /> : <ArrowDownLeft size={19} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-medium">{debt.person}</span>
          <Money value={left || debt.amount} className={cx('shrink-0 text-[15px] font-semibold', left === 0 ? 'text-faint' : lent ? 'text-good' : 'text-bad')} />
        </span>
        <span className="mt-0.5 flex items-baseline justify-between gap-2 text-xs text-muted">
          <span className="truncate">
            {t(lent ? 'You lent' : 'You borrowed')} · {format(parseISO(debt.date), 'd MMM')}
            {pot && ` · ${t(lent ? 'from {pot}' : 'into {pot}', { pot: pot.name })}`}
            {left > 0 && debt.dueDate && (
              <span className={cx(overdue && 'font-medium text-bad')}> · {overdue ? t('Overdue') : t('Pay back by {date}', { date: format(parseISO(debt.dueDate), 'd MMM') })}</span>
            )}
          </span>
          {left === 0 ? (
            <span className="shrink-0 text-good">{t('Paid in full')}</span>
          ) : paid > 0 ? (
            <span className="shrink-0">{tr('left of {a}', { a: <Money value={debt.amount} /> })}</span>
          ) : null}
        </span>
        {paid > 0 && left > 0 && <ProgressBar value={paid / debt.amount} color={lent ? 'var(--good)' : 'var(--bad)'} className="mt-1.5 h-1.5" />}
      </span>
    </button>
  )
}

function DebtDetail({ debt, onClose }: { debt?: Debt; onClose: () => void }) {
  const data = useData()
  const [editing, setEditing] = useState(false)
  const [paying, setPaying] = useState(false)
  if (!debt) return null
  const lent = debt.direction === 'lent'
  const left = debtLeft(debt)
  const paid = debtPaid(debt)
  const potName = (id?: string) => (id ? data.pots.find((p) => p.id === id)?.name : undefined) ?? t('No pot')
  const account = (id?: string) => (id ? data.accounts.find((a) => a.id === id)?.name : undefined) ?? t('Not from my accounts')

  const remove = async () => {
    if (await ask({ title: 'Delete this debt?', message: 'Its payments are deleted too.', confirmLabel: 'Delete', danger: true })) {
      actions.deleteDebt(debt.id)
      onClose()
    }
  }
  const settle = () => actions.addDebtPayment(debt.id, { id: `dp_${Date.now()}`, date: todayISO(), amount: left, accountId: debt.accountId, potId: debt.potId })

  return (
    <>
      <Sheet open={!editing && !paying} onClose={onClose} title={lent ? t('{name} owes you', { name: debt.person }) : t('You owe {name}', { name: debt.person })}>
        <div className="space-y-4">
          <div className="rounded-2xl bg-elev p-4 text-center">
            <div className="text-xs text-muted">{t(left ? 'Left to pay' : 'Paid in full')}</div>
            <Money value={left} className={cx('block text-3xl font-bold', left === 0 ? 'text-good' : lent ? 'text-good' : 'text-bad')} />
            <div className="mt-1 text-xs text-muted">
              {tr('Paid {a} of {b}', { a: <Money value={paid} />, b: <Money value={debt.amount} /> })}
            </div>
            <ProgressBar value={debt.amount ? paid / debt.amount : 0} color="var(--good)" className="mt-2 h-2" />
          </div>

          <dl className="space-y-2 text-sm">
            <Row label={lent ? 'You lent' : 'You borrowed'}>{day(debt.date)}</Row>
            <Row label={lent ? 'The money came from' : 'The money went into'}>{account(debt.accountId)}</Row>
            <Row label={lent ? 'Taken from pot' : 'Put in pot'}>{potName(debt.potId)}</Row>
            {debt.dueDate && <Row label="Pay back by">{day(debt.dueDate)}</Row>}
            {debt.note && <Row label="Note">{debt.note}</Row>}
          </dl>

          {left > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="primary" onClick={() => setPaying(true)}><Plus size={16} /> {t('Record payment')}</Button>
              <Button onClick={settle}><Check size={16} /> {t('Paid in full')}</Button>
            </div>
          )}

          <div>
            <div className="mb-1 text-[13px] font-medium text-muted">{t('Payments')}</div>
            {debt.payments.length === 0 ? (
              <p className="text-sm text-faint">{t('No payments yet')}</p>
            ) : (
              <div className="divide-y divide-line rounded-xl border border-line">
                {[...debt.payments].sort((a, b) => b.date.localeCompare(a.date)).map((p) => (
                  <div key={p.id} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <Money value={p.amount} className="text-sm font-semibold" />
                      <div className="text-xs text-muted">{day(p.date)} · {account(p.accountId)}{p.potId ? ` · ${potName(p.potId)}` : ''}</div>
                    </div>
                    <IconButton label={t('Delete')} className="hover:text-bad" onClick={() => actions.deleteDebtPayment(debt.id, p.id)}>
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-2 border-t border-line pt-4">
            <Button className="flex-1" onClick={() => setEditing(true)}><Pencil size={15} /> {t('Edit')}</Button>
            <Button className="flex-1 text-bad" onClick={remove}><Trash2 size={15} /> {t('Delete')}</Button>
          </div>
        </div>
      </Sheet>
      <DebtForm open={editing} debt={debt} onClose={() => setEditing(false)} />
      <PaymentForm open={paying} debt={debt} onClose={() => setPaying(false)} />
    </>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{t(label)}</dt>
      <dd className="text-end font-medium">{children}</dd>
    </div>
  )
}
