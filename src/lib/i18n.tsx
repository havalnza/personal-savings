/**
 * Tiny translation layer. English text is the key; `AR` maps it to Arabic.
 *   t('Total balance')                      → plain string
 *   t('Payday in {n} days', { n: 3 })       → with values
 *   tr('You spent {a} of {b}', { a: <Money/> }) → with React elements
 * The whole app remounts when the language changes (see App.tsx), so no hook is needed.
 */
import { Fragment, type ReactNode } from 'react'
import { AR } from './ar'

export type Lang = 'en' | 'ar'

let lang: Lang = 'en'
export const getLang = () => lang
export const isRTL = () => lang === 'ar'

export function setLang(l: Lang) {
  lang = l
  if (typeof document !== 'undefined') {
    document.documentElement.lang = l
    document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem('pw-lang', l)
    } catch {
      /* ignore */
    }
  }
}

const missing = new Set<string>()

function lookup(s: string): string {
  if (lang !== 'ar' || /[\u0600-\u06FF]/.test(s)) return s
  const v = AR[s]
  if (v === undefined && import.meta.env.DEV && !missing.has(s)) {
    missing.add(s)
    ;(window as unknown as { __missing: string[] }).__missing = [...missing]
  }
  return v ?? s
}

export function t(s: string, vars?: Record<string, string | number>): string {
  let out = lookup(s)
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
  return out
}

/** Like t(), but values can be React elements (e.g. formatted money). */
export function tr(s: string, vars: Record<string, ReactNode>): ReactNode {
  const parts = lookup(s).split(/(\{\w+\})/)
  return parts.map((p, i) => {
    const m = /^\{(\w+)\}$/.exec(p)
    return <Fragment key={i}>{m && m[1] in vars ? vars[m[1]] : p}</Fragment>
  })
}

/** English ↔ Arabic for the names of built-in categories, pots, accounts and plan lines. */
export function translateName(name: string, to: Lang): string {
  if (to === 'ar') return AR[name] ?? name
  for (const [en, ar] of Object.entries(AR)) if (ar === name) return en
  return name
}

/** Translate a node if it is plain text (or an array with plain text pieces); leave elements alone. */
export function tt(node: ReactNode): ReactNode {
  if (typeof node === 'string') return t(node.trim()) === node.trim() ? node : t(node.trim())
  if (Array.isArray(node)) return node.map((n, i) => (typeof n === 'string' ? <Fragment key={'t' + i}>{tt(n)}</Fragment> : n))
  return node
}
