import type { Cents } from './types'

let fmtCache: { key: string; fmt: Intl.NumberFormat; compact: Intl.NumberFormat } | null = null

function getFmt(currency: string, locale: string) {
  const key = currency + '|' + locale
  if (!fmtCache || fmtCache.key !== key) {
    let fmt: Intl.NumberFormat
    let compact: Intl.NumberFormat
    try {
      fmt = new Intl.NumberFormat(locale, { style: 'currency', currency })
      compact = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        notation: 'compact',
        maximumFractionDigits: 1,
      })
    } catch {
      fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
      compact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact' })
    }
    fmtCache = { key, fmt, compact }
  }
  return fmtCache
}

/** Format integer cents for display. Money is always ×100 internally regardless of currency. */
export function formatMoney(
  cents: Cents,
  currency: string,
  locale: string,
  opts: { compact?: boolean; sign?: boolean; noCents?: boolean } = {},
): string {
  const { fmt, compact } = getFmt(currency, locale)
  const value = cents / 100
  let out: string
  if (opts.compact && Math.abs(value) >= 10000) out = compact.format(value)
  else if (opts.noCents) {
    out = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(Math.round(value))
  } else out = fmt.format(value)
  if (opts.sign && cents > 0) out = '+' + out
  return out
}

export function currencySymbol(currency: string, locale: string): string {
  try {
    const parts = new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? currency
  } catch {
    return currency
  }
}

export function currencyDecimals(currency: string): number {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

/**
 * Parse user-entered money text into integer cents without floating point drift.
 * Accepts "1,234.56", "1.234,56", "$12", "-3.5", "(4.00)".
 */
let inputDecimals = 2
/** Called when the currency changes: zero-decimal currencies (IQD, JPY…) treat "." and "," as thousands separators. */
export function setInputDecimals(n: number) {
  inputDecimals = n
}

export function parseMoney(input: string): Cents | null {
  if (input == null) return null
  let s = String(input).trim()
  if (!s) return null
  let negative = false
  if (/^\(.*\)$/.test(s)) {
    negative = true
    s = s.slice(1, -1)
  }
  if (s.includes('-')) negative = true
  s = s.replace(/[^\d.,]/g, '')
  if (!s) return null
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  let decimalSep: string | null = null
  if (inputDecimals === 0) decimalSep = null
  else if (lastDot >= 0 && lastComma >= 0) decimalSep = lastDot > lastComma ? '.' : ','
  else if (lastDot >= 0) decimalSep = s.split('.').length > 2 ? null : '.'
  else if (lastComma >= 0)
    decimalSep = s.split(',').length > 2 || s.length - lastComma - 1 === 3 ? null : ','
  let intPart = s
  let fracPart = ''
  if (decimalSep) {
    const idx = s.lastIndexOf(decimalSep)
    intPart = s.slice(0, idx)
    fracPart = s.slice(idx + 1)
  }
  intPart = intPart.replace(/[.,]/g, '') || '0'
  fracPart = (fracPart.replace(/[.,]/g, '') + '00').slice(0, 2)
  const cents = parseInt(intPart, 10) * 100 + parseInt(fracPart, 10)
  if (!Number.isFinite(cents)) return null
  return negative ? -cents : cents
}

/** Cents → plain editable string, e.g. 123456 → "1234.56" */
export function centsToInput(cents: Cents | undefined): string {
  if (cents == null) return ''
  const neg = cents < 0
  const abs = Math.abs(cents)
  const s = `${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`
  return (neg ? '-' : '') + s.replace(/\.00$/, '')
}

/** Integer percentage of cents using basis points; rounds half away from zero. */
export function percentOf(cents: Cents, basisPoints: number): Cents {
  return Math.round((cents * basisPoints) / 10000)
}

export function sum(values: Cents[]): Cents {
  let t = 0
  for (const v of values) t += v
  return t
}

export const CURRENCIES: { code: string; name: string; locale: string }[] = [
  { code: 'IQD', name: 'Iraqi Dinar', locale: 'en-US' },
  { code: 'USD', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', name: 'Euro', locale: 'de-DE' },
  { code: 'GBP', name: 'British Pound', locale: 'en-GB' },
  { code: 'CAD', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'AUD', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'NZD', name: 'New Zealand Dollar', locale: 'en-NZ' },
  { code: 'CHF', name: 'Swiss Franc', locale: 'de-CH' },
  { code: 'JPY', name: 'Japanese Yen', locale: 'ja-JP' },
  { code: 'CNY', name: 'Chinese Yuan', locale: 'zh-CN' },
  { code: 'INR', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'SGD', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'VND', name: 'Vietnamese Dong', locale: 'vi-VN' },
  { code: 'BRL', name: 'Brazilian Real', locale: 'pt-BR' },
  { code: 'MXN', name: 'Mexican Peso', locale: 'es-MX' },
  { code: 'ZAR', name: 'South African Rand', locale: 'en-ZA' },
  { code: 'SEK', name: 'Swedish Krona', locale: 'sv-SE' },
]

export const LOCALES = [
  'en-US', 'ar-IQ-u-nu-latn', 'ar-IQ', 'en-GB', 'en-CA', 'en-AU', 'en-IN', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'nl-NL',
  'pt-BR', 'sv-SE', 'ja-JP', 'zh-CN', 'vi-VN', 'es-MX',
]
