import { useMemo } from 'react'
import { useSyncExternalStore } from 'react'
import { formatMoney } from '../lib/money'
import { themed } from '../lib/palette'
import type { Cents } from '../lib/types'
import { useStore } from './store'

export const useData = () => useStore((s) => s.data)
export const useSettings = () => useStore((s) => s.data.settings)

/** Money formatter bound to the user's currency + locale. */
export function useMoney() {
  const { currency, locale } = useSettings()
  return useMemo(() => {
    const f = (c: Cents, o?: { compact?: boolean; sign?: boolean; noCents?: boolean }) => formatMoney(c, currency, locale, o)
    return f
  }, [currency, locale])
}

function subscribeDark(cb: () => void) {
  const obs = new MutationObserver(cb)
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => obs.disconnect()
}
export function useIsDark() {
  return useSyncExternalStore(subscribeDark, () => document.documentElement.classList.contains('dark'))
}

export function useColor() {
  const dark = useIsDark()
  return (c: string) => themed(c, dark)
}
