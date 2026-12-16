import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { centsToInput, currencySymbol, parseMoney } from '../lib/money'
import { useColor, useData } from '../store/hooks'
import { actions } from '../store/store'
import { Button, IconBadge, Input, Sheet } from './ui'

/** The question shown for each plan line. */
function question(id: string, name: string) {
  if (id === 'wk_personal') return t('How much do you want to spend on yourself each week?')
  if (id === 'wk_gas') return t('How much do you want to spend on the car each week?')
  return t('How much for {name} each week?', { name })
}

/** True when the user has not chosen any weekly amounts yet. */
export function needsWeeklyAmounts(data: ReturnType<typeof useData>) {
  const b = data.settings.weekly?.buckets ?? []
  return b.length > 0 && b.every((x) => !x.amount)
}

/** One amount box per plan line, e.g. "spend on yourself" and "spend on the car". */
export function WeeklyAmountsForm({ onDone, submitLabel = 'Save' }: { onDone?: () => void; submitLabel?: string }) {
  const data = useData()
  const color = useColor()
  const buckets = data.settings.weekly?.buckets ?? []
  const sym = currencySymbol(data.settings.currency, data.settings.locale)
  const [values, setValues] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  useEffect(() => {
    setValues(Object.fromEntries(buckets.map((b) => [b.id, b.amount ? centsToInput(b.amount) : ''])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.settings.weekly])

  const save = () => {
    const next = buckets.map((b) => ({ ...b, amount: parseMoney(values[b.id] ?? '') ?? 0 }))
    if (next.some((b) => b.amount < 0)) return setError(t('Enter an amount'))
    if (next.every((b) => !b.amount)) return setError(t('Enter at least one amount'))
    actions.saveWeeklyPlan({ buckets: next })
    setError('')
    onDone?.()
  }

  return (
    <div className="space-y-4">
      {buckets.map((b, i) => (
        <label key={b.id} className="flex items-center gap-3">
          <IconBadge icon={b.icon} color={color(b.color)} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{question(b.id, b.name)}</span>
            <span className="mt-1.5 flex items-center gap-2">
              <Input
                inputMode="decimal"
                autoFocus={i === 0}
                value={values[b.id] ?? ''}
                placeholder="0"
                onChange={(e) => {
                  setValues((v) => ({ ...v, [b.id]: e.target.value.replace(/[^\d.,]/g, '') }))
                  setError('')
                }}
                onKeyDown={(e) => e.key === 'Enter' && save()}
                className="num text-lg font-semibold"
                aria-label={b.name}
              />
              <span className="shrink-0 text-sm text-muted">{sym}</span>
            </span>
          </span>
        </label>
      ))}
      {error && <p className="text-sm font-medium text-bad">{error}</p>}
      <Button variant="primary" size="lg" className="w-full" onClick={save}>{t(submitLabel)}</Button>
    </div>
  )
}

export function WeeklyAmountsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Weekly amounts">
      <p className="mb-4 text-sm text-muted">{t('Choose how much you want to spend each week. You can change it any time.')}</p>
      {open && <WeeklyAmountsForm onDone={onClose} />}
    </Sheet>
  )
}
