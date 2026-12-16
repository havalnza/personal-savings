import { ArrowDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { todayISO } from '../lib/dates'
import { uid } from '../lib/id'
import { centsToInput, parseMoney } from '../lib/money'
import { PALETTE } from '../lib/palette'
import type { Cents, ID, Pot, PotType } from '../lib/types'
import { useData, useMoney } from '../store/hooks'
import { actions } from '../store/store'
import { Button, ColorPicker, EmojiPicker, Field, Input, Segmented, Select, Sheet } from './ui'

export function PotForm({ open, onClose, pot }: { open: boolean; onClose: () => void; pot?: Pot }) {
  const data = useData()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🪙')
  const [color, setColor] = useState(PALETTE[0].light)
  const [type, setType] = useState<PotType>('savings')
  const [goal, setGoal] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(pot?.name ?? '')
    setEmoji(pot?.emoji ?? '🪙')
    setColor(pot?.color ?? PALETTE[data.pots.length % PALETTE.length].light)
    setType(pot?.type ?? 'savings')
    setGoal(centsToInput(pot?.goal))
    setTargetDate(pot?.targetDate ?? '')
    setError('')
  }, [open, pot]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    if (!name.trim()) return setError('Give your pot a name')
    const g = goal ? parseMoney(goal) : undefined
    if (goal && (!g || g <= 0)) return setError('Goal must be a positive amount')
    actions.savePot({
      id: pot?.id ?? uid('pot'),
      name: name.trim(),
      emoji,
      color,
      type,
      goal: g ?? undefined,
      targetDate: type === 'savings' && targetDate ? targetDate : undefined,
      order: pot?.order ?? data.pots.length,
      archived: pot?.archived,
      updatedAt: Date.now(),
    })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={pot ? 'Edit pot' : 'New pot'} footer={<Button variant="primary" size="lg" className="w-full" onClick={save}>{pot ? 'Save pot' : 'Create pot'}</Button>}>
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl text-3xl" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }}>{emoji}</span>
          <Field label="Name" className="flex-1">
            <Input value={name} onChange={(e) => { setName(e.target.value); setError('') }} placeholder="e.g. Holiday fund" autoFocus={!pot} />
          </Field>
        </div>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">Type</div>
          <Segmented
            className="w-full"
            value={type}
            onChange={setType}
            options={[
              { value: 'bills', label: '🧾 Bills' },
              { value: 'savings', label: '🎯 Savings' },
              { value: 'spending', label: '💳 Spending' },
            ]}
          />
          <p className="mt-2 text-xs text-faint">
            {type === 'bills' && 'Refilled every payday; leftovers go back to available when a new month starts.'}
            {type === 'savings' && 'Accumulates over time. Set a goal and a date to see how much to save each month.'}
            {type === 'spending' && 'A monthly budget you spend from (groceries, fun money). Counts as available to spend.'}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={type === 'savings' ? 'Goal amount (optional)' : 'Monthly target (optional)'}>
            <Input inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="0.00" />
          </Field>
          {type === 'savings' && (
            <Field label="Target date (optional)">
              <Input type="date" value={targetDate} min={todayISO()} onChange={(e) => setTargetDate(e.target.value)} />
            </Field>
          )}
        </div>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">Colour</div>
          <ColorPicker value={color} onChange={setColor} colors={PALETTE} />
        </div>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">Icon</div>
          <EmojiPicker value={emoji} onChange={setEmoji} />
        </div>
        {error && <p className="text-sm font-medium text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

export function MoveMoney({ open, onClose, from: initialFrom, to: initialTo, balances }: { open: boolean; onClose: () => void; from?: ID | null; to?: ID; balances: Map<ID, Cents> }) {
  const data = useData()
  const fmt = useMoney()
  const pots = data.pots.filter((p) => !p.archived)
  const [from, setFrom] = useState<string>('')
  const [to, setTo] = useState<string>('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const f = initialFrom === undefined ? pots[0]?.id ?? '' : initialFrom ?? 'available'
    setFrom(f)
    setTo(initialTo ?? (f === 'available' ? pots[0]?.id : 'available') ?? 'available')
    setAmount('')
    setNote('')
    setError('')
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const label = (id: string) => (id === 'available' ? 'Available (unallocated)' : pots.find((p) => p.id === id)?.name)
  const options = (
    <>
      <option value="available">💵 Available (unallocated money)</option>
      {pots.map((p) => (
        <option key={p.id} value={p.id}>
          {p.emoji} {p.name} · {fmt(balances.get(p.id) ?? 0)}
        </option>
      ))}
    </>
  )

  const save = () => {
    const c = parseMoney(amount)
    if (!c || c <= 0) return setError('Enter an amount')
    if (from === to) return setError('Pick two different places')
    const fromBal = from === 'available' ? Infinity : balances.get(from) ?? 0
    if (c > fromBal) return setError(`${label(from)} only has ${fmt(fromBal)}`)
    actions.movePotMoney(from === 'available' ? null : from, to === 'available' ? null : to, c, note.trim() || undefined)
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Move money" footer={<Button variant="primary" size="lg" className="w-full" onClick={save}>Move {amount && parseMoney(amount) ? fmt(parseMoney(amount)!) : 'money'}</Button>}>
      <div className="space-y-3">
        <Field label="From">
          <Select value={from} onChange={(e) => setFrom(e.target.value)}>{options}</Select>
        </Field>
        <div className="flex justify-center text-faint"><ArrowDown size={20} /></div>
        <Field label="To">
          <Select value={to} onChange={(e) => setTo(e.target.value)}>{options}</Select>
        </Field>
        <Field label="Amount">
          <Input inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError('') }} placeholder="0.00" className="num text-lg font-semibold" autoFocus />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        </Field>
        {error && <p className="text-sm font-medium text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}
