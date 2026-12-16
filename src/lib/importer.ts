import { makeTransaction } from './ops'
import { parseMoney } from './money'
import type { AppData, Cents, ID, ISODate, Transaction } from './types'

export type DateFormat = 'auto' | 'ymd' | 'mdy' | 'dmy'

export interface Mapping {
  date: number
  description: number
  amount: number // -1 when using debit/credit
  debit: number
  credit: number
  flip: boolean // treat positive numbers as expenses
  dateFormat: DateFormat
  hasHeader: boolean
  accountId: ID
  expensePotId: string
}

export function guessMapping(rows: string[][], accountId: ID): Mapping {
  const header = (rows[0] ?? []).map((h) => h.toLowerCase())
  const find = (...keys: string[]) => header.findIndex((h) => keys.some((k) => h.includes(k)))
  const hasHeader = header.some((h) => /[a-z]/.test(h)) && !header.some((h) => /^\d{1,4}[-/.]\d{1,2}/.test(h))
  const amount = find('amount', 'betrag', 'montant', 'value')
  const debit = find('debit', 'withdrawal', 'paid out', 'money out')
  const credit = find('credit', 'deposit', 'paid in', 'money in')
  return {
    hasHeader,
    date: Math.max(0, find('date', 'posted', 'datum')),
    description: Math.max(0, find('description', 'payee', 'merchant', 'name', 'details', 'memo', 'narrative')),
    amount: amount >= 0 ? amount : debit >= 0 ? -1 : 2,
    debit,
    credit,
    flip: false,
    dateFormat: 'auto',
    accountId,
    expensePotId: '',
  }
}

export function parseDate(s: string, fmt: DateFormat): ISODate | null {
  const v = s.trim()
  if (!v) return null
  let y: number, m: number, d: number
  const iso = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  const other = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (iso && (fmt === 'auto' || fmt === 'ymd')) {
    ;[y, m, d] = [+iso[1], +iso[2], +iso[3]]
  } else if (other) {
    const a = +other[1]
    const b = +other[2]
    y = +other[3]
    if (y < 100) y += 2000
    if (fmt === 'dmy' || (fmt === 'auto' && a > 12)) [d, m] = [a, b]
    else [m, d] = [a, b]
  } else {
    const t = Date.parse(v)
    if (Number.isNaN(t)) return null
    const dt = new Date(t)
    ;[y, m, d] = [dt.getFullYear(), dt.getMonth() + 1, dt.getDate()]
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const KEYWORDS: [RegExp, ID][] = [
  [/uber|lyft|shell|chevron|bp |exxon|transit|metro|parking|clipper|train|taxi/i, 'cat_transport'],
  [/grocery|market|safeway|kroger|whole foods|trader joe|aldi|lidl|tesco|costco|walmart/i, 'cat_groceries'],
  [/restaurant|cafe|café|coffee|starbucks|pizza|burger|sushi|chipotle|doordash|ubereats|grubhub|bar /i, 'cat_dining'],
  [/netflix|spotify|hulu|disney|icloud|youtube|prime video|subscription|patreon/i, 'cat_subs'],
  [/amazon|target|ikea|uniqlo|zara|h&m|best buy|ebay|etsy/i, 'cat_shopping'],
  [/pharmacy|cvs|walgreens|doctor|dental|clinic|hospital|gym|fitness/i, 'cat_health'],
  [/rent|mortgage|landlord|apartments/i, 'cat_housing'],
  [/electric|water|gas bill|utility|internet|comcast|xfinity|verizon|at&t|t-mobile|mobile/i, 'cat_bills'],
  [/cinema|theatre|theater|steam|playstation|xbox|concert|ticket/i, 'cat_fun'],
  [/airline|airbnb|hotel|booking\.com|expedia/i, 'cat_travel'],
]

export interface ParsedRow {
  date: ISODate | null
  description: string
  amount: Cents | null // signed: negative = expense
  categoryId?: ID
  potId?: ID
  duplicate: boolean
  valid: boolean
}

export function parseRows(data: AppData, rows: string[][], m: Mapping): ParsedRow[] {
  const body = m.hasHeader ? rows.slice(1) : rows
  const known = new Map<string, Transaction>()
  for (const t of data.transactions) if (t.merchant) known.set(t.merchant.toLowerCase(), t)
  const existing = new Set(data.transactions.map((t) => `${t.date}|${t.type === 'expense' ? -t.amount : t.amount}|${(t.merchant ?? '').toLowerCase()}`))
  const catIds = new Set(data.categories.map((c) => c.id))
  return body
    .filter((r) => r.some((c) => c && c.trim()))
    .map((r) => {
      const date = parseDate(r[m.date] ?? '', m.dateFormat)
      const description = (r[m.description] ?? '').trim()
      let amount: Cents | null
      if (m.amount >= 0) {
        amount = parseMoney(r[m.amount] ?? '')
        if (amount != null && m.flip) amount = -amount
      } else {
        const deb = parseMoney(r[m.debit] ?? '')
        const cred = parseMoney(r[m.credit] ?? '')
        amount = deb ? -Math.abs(deb) : cred ? Math.abs(cred) : null
      }
      const prev = known.get(description.toLowerCase())
      let categoryId = prev?.categoryId
      let potId = prev?.potId
      if (!categoryId) {
        const hit = KEYWORDS.find(([re]) => re.test(description))
        categoryId = hit && catIds.has(hit[1]) ? hit[1] : undefined
      }
      if (amount != null && amount > 0) {
        if (!prev) categoryId = catIds.has('cat_other_income') ? 'cat_other_income' : undefined
        potId = undefined
      } else if (!potId) potId = m.expensePotId || undefined
      if (!categoryId && amount != null && amount < 0) categoryId = catIds.has('cat_other') ? 'cat_other' : undefined
      const duplicate = !!date && amount != null && existing.has(`${date}|${amount}|${description.toLowerCase()}`)
      return { date, description, amount, categoryId, potId, duplicate, valid: !!date && amount != null && amount !== 0 }
    })
}

export function toTransactions(rows: ParsedRow[], accountId: ID): Transaction[] {
  return rows
    .filter((r) => r.valid && !r.duplicate)
    .map((r) =>
      makeTransaction({
        type: r.amount! < 0 ? 'expense' : 'income',
        amount: Math.abs(r.amount!),
        date: r.date!,
        categoryId: r.categoryId,
        potId: r.potId,
        accountId,
        merchant: r.description || undefined,
        paymentMethod: 'card',
        note: 'Imported from CSV',
      }),
    )
}
