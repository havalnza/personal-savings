/**
 * Realistic sample data, generated relative to today so the app always looks "live".
 * Deterministic (seeded PRNG) so the same day produces the same data.
 */
import { addMonths, toISO } from '../lib/dates'
import { uid } from '../lib/id'
import * as ops from '../lib/ops'
import { makeTransaction, processRecurring } from '../lib/ops'
import { NEUTRALS, PALETTE } from '../lib/palette'
import {
  SCHEMA_VERSION,
  type Account,
  type AppData,
  type Category,
  type IncomeSource,
  type PaymentMethod,
  type Pot,
  type Recurring,
  type Settings,
  type Transaction,
  type WeeklyPlan,
} from '../lib/types'

/**
 * Sample amounts are written in "dollar-sized" numbers and scaled to the chosen currency,
 * so IQD sample data looks like real dinar amounts (rounded to 250 IQD, the smallest note).
 */
const SCALE: Record<string, { factor: number; step: number }> = {
  IQD: { factor: 350, step: 250 },
}
let C = (n: number) => Math.round(n * 100)
function setCurrencyScale(currency: string) {
  const sc = SCALE[currency]
  C = sc ? (n: number) => Math.max(sc.step, Math.round((n * sc.factor) / sc.step) * sc.step) * 100 : (n: number) => Math.round(n * 100)
}
const P = (i: number) => PALETTE[i].light
const N = (i: number) => NEUTRALS[i].light

export const DEFAULT_CURRENCY = { currency: 'IQD', locale: 'en-US' }

export function defaultSettings(currency = DEFAULT_CURRENCY.currency, locale = DEFAULT_CURRENCY.locale): Settings {
  setCurrencyScale(currency)
  return { currency, locale, theme: 'system', hideBalance: false, monthlyBudget: C(3200), weekly: defaultWeeklyPlan() }
}

/** Personal cash and car gas lines; the user chooses the weekly amounts. */
export function defaultWeeklyPlan(): WeeklyPlan {
  return {
    buckets: [
      {
        id: 'wk_personal', name: 'Personal cash', icon: 'wallet', color: P(0), amount: 0,
        categoryIds: ['cat_dining', 'cat_coffee', 'cat_shopping', 'cat_clothes', 'cat_fun', 'cat_personal', 'cat_gifts', 'cat_transport', 'cat_other'],
      },
      { id: 'wk_gas', name: 'Car gas', icon: 'fuel', color: P(3), amount: 0, categoryIds: ['cat_fuel'] },
    ],
  }
}

/** Example family cards: spending on them is recorded but not taken from your balance. */
export function familyAccounts(): Account[] {
  const t = Date.now()
  return [
    { id: 'acc_wife', name: "Wife's card", type: 'credit', icon: 'heart', openingBalance: 0, holder: 'Wife', updatedAt: t },
    { id: 'acc_daughter', name: "Daughter's card", type: 'credit', icon: 'family', openingBalance: 0, holder: 'Daughter', updatedAt: t },
  ]
}

export function defaultCategories(): Category[] {
  const t = Date.now()
  const e = (id: string, name: string, icon: string, color: string, monthlyLimit?: number): Category => ({
    id, name, icon, color, kind: 'expense', builtin: true, updatedAt: t,
    monthlyLimit: monthlyLimit ? C(monthlyLimit) : undefined,
  })
  const i = (id: string, name: string, icon: string, color: string): Category => ({
    id, name, icon, color, kind: 'income', builtin: true, updatedAt: t,
  })
  return [
    e('cat_housing', 'Rent', 'home', P(0)),
    e('cat_groceries', 'Groceries', 'cart', P(1), 500),
    e('cat_dining', 'Eating out', 'food', P(2), 250),
    e('cat_transport', 'Transport', 'car', P(3), 200),
    e('cat_fuel', 'Car gas', 'fuel', P(3)),
    e('cat_shopping', 'Shopping', 'bag', P(4), 200),
    e('cat_bills', 'Bills', 'receipt', P(5)),
    e('cat_subs', 'Subscriptions', 'repeat', P(6), 60),
    e('cat_fun', 'Entertainment', 'film', P(7), 120),
    e('cat_health', 'Health', 'health', N(0)),
    e('cat_travel', 'Travel', 'plane', N(1)),
    e('cat_personal', 'Personal care', 'scissors', N(2)),
    e('cat_gifts', 'Gifts', 'gift', N(0)),
    e('cat_education', 'Education', 'school', N(1)),
    // Added in v8
    e('cat_coffee', 'Coffee & snacks', 'coffee', P(2)),
    e('cat_clothes', 'Clothes', 'shirt', P(4)),
    e('cat_phone', 'Phone & internet', 'phone', P(6)),
    e('cat_pharmacy', 'Pharmacy', 'pill', N(0)),
    e('cat_kids', 'Kids', 'baby', P(7)),
    e('cat_home', 'Home & furniture', 'sofa', P(0)),
    e('cat_car_repair', 'Car repair', 'tools', P(3)),
    e('cat_family', 'Family', 'family', P(1)),
    e('cat_sport', 'Sport & gym', 'gym', P(5)),
    e('cat_charity', 'Charity', 'heart', N(1)),
    e('cat_other', 'Other', 'other', N(2)),
    i('cat_salary', 'Salary', 'work', P(0)),
    i('cat_freelance', 'Freelance', 'laptop', P(1)),
    i('cat_bonus', 'Bonus', 'sparkles', P(2)),
    i('cat_interest', 'Interest', 'bank', P(3)),
    i('cat_refund', 'Refunds', 'refund', P(4)),
    i('cat_other_income', 'Other income', 'piggy', P(5)),
  ]
}

export function emptyData(currency = DEFAULT_CURRENCY.currency, locale = DEFAULT_CURRENCY.locale): AppData {
  const settings = defaultSettings(currency, locale)
  const t = Date.now()
  const checking: Account = { id: 'acc_checking', name: 'Main account', type: 'checking', icon: 'bank', openingBalance: 0, updatedAt: t }
  const free: Pot = { id: 'pot_free', name: 'Free Spending', icon: 'sparkles', color: P(7), type: 'spending', order: 0, updatedAt: t }
  const salary: IncomeSource = {
    id: 'inc_salary', name: 'Salary', icon: 'work', categoryId: 'cat_salary', accountId: checking.id,
    payDay: 28, resetPots: true, autoDeposit: false,
    rules: [{ id: uid('rule'), potId: free.id, kind: 'remainder', value: 0 }], updatedAt: t,
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...settings, primaryIncomeSourceId: salary.id, onboarded: true },
    accounts: [checking],
    pots: [free],
    categories: defaultCategories(),
    transactions: [],
    incomeSources: [salary],
    paydays: [],
    potTransfers: [],
    recurring: [],
    debts: [],
    weekBorrows: [],
  }
}

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export function sampleData(today = new Date(), currency = DEFAULT_CURRENCY.currency, locale = DEFAULT_CURRENCY.locale): AppData {
  const settings = defaultSettings(currency, locale) // also sets the amount scale for C()
  const rand = rng(20261216)
  const between = (a: number, b: number) => C(a + rand() * (b - a))
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]
  const t = Date.now()
  const todayISO = toISO(today)
  const start = new Date(today.getFullYear(), today.getMonth() - 6, 1)
  const startISO = toISO(start)
  const iso = (y: number, m: number, d: number) => toISO(new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate())))

  const accounts: Account[] = [
    { id: 'acc_checking', name: 'My bank card', type: 'checking', icon: 'bank', openingBalance: C(1850), updatedAt: t },
    { id: 'acc_savings', name: 'Savings account', type: 'savings', icon: 'piggy', openingBalance: C(7400), updatedAt: t },
    { id: 'acc_cash', name: 'My cash', type: 'cash', icon: 'cash', openingBalance: C(260), updatedAt: t },
    ...familyAccounts(),
  ]

  const pot = (id: string, name: string, icon: string, ci: number, type: Pot['type'], order: number, goal?: number, targetDate?: string): Pot => ({
    id, name, icon, color: P(ci), type, order, goal: goal ? C(goal) : undefined, targetDate, updatedAt: t,
  })
  const pots: Pot[] = [
    pot('pot_rent', 'Rent', 'home', 0, 'bills', 0, 1400),
    pot('pot_utils', 'Utilities & Internet', 'zap', 3, 'bills', 1, 220),
    pot('pot_groceries', 'Groceries', 'cart', 1, 'spending', 2, 450),
    pot('pot_emergency', 'Emergency Fund', 'shield', 2, 'savings', 3, 12000),
    pot('pot_invest', 'Investments', 'growth', 5, 'savings', 4),
    pot('pot_japan', 'Japan Trip', 'plane', 4, 'savings', 5, 4000, toISO(addMonths(today, 10))),
    pot('pot_laptop', 'New Laptop', 'laptop', 6, 'savings', 6, 1800, toISO(addMonths(today, 4))),
    pot('pot_free', 'Free Spending', 'sparkles', 7, 'spending', 7, 720),
  ]

  const rule = (potId: string, kind: 'fixed' | 'percent' | 'remainder', value: number) => ({ id: uid('rule'), potId, kind, value })
  const incomeSources: IncomeSource[] = [
    {
      id: 'inc_salary', name: 'Salary — Northwind Labs', icon: 'work', categoryId: 'cat_salary', accountId: 'acc_checking',
      expectedAmount: C(4200), payDay: 28, autoDeposit: false, resetPots: true, updatedAt: t,
      rules: [
        rule('pot_rent', 'fixed', C(1400)),
        rule('pot_utils', 'fixed', C(220)),
        rule('pot_groceries', 'fixed', C(450)),
        rule('pot_emergency', 'percent', 1000),
        rule('pot_invest', 'percent', 1500),
        rule('pot_japan', 'percent', 500),
        rule('pot_laptop', 'fixed', C(150)),
        rule('pot_free', 'remainder', 0),
      ],
    },
    {
      id: 'inc_freelance', name: 'Freelance design', icon: 'art', categoryId: 'cat_freelance', accountId: 'acc_checking',
      resetPots: false, updatedAt: t,
      rules: [rule('pot_invest', 'percent', 3000), rule('pot_japan', 'percent', 2000), rule('pot_free', 'remainder', 0)],
    },
    {
      id: 'inc_bonus', name: 'Bonus', icon: 'sparkles', categoryId: 'cat_bonus', accountId: 'acc_checking', resetPots: false,
      rules: [], updatedAt: t,
    },
  ]

  let data: AppData = {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...settings, primaryIncomeSourceId: 'inc_salary', onboarded: true },
    accounts,
    pots,
    categories: defaultCategories(),
    transactions: [],
    incomeSources,
    paydays: [],
    potTransfers: [
      // Opening pot balances (as if the previous payday had already been distributed)
      ...([
        ['pot_emergency', 6000], ['pot_invest', 1200], ['pot_japan', 300], ['pot_laptop', 200],
        ['pot_rent', 1400], ['pot_utils', 220], ['pot_groceries', 450], ['pot_free', 720],
      ] as const).map(([potId, amt]) => ({
        id: uid('pt'), date: startISO, fromPotId: null, toPotId: potId, amount: C(amt), note: 'Opening balance', updatedAt: t,
      })),
    ],
    recurring: [],
    debts: [],
    weekBorrows: [],
  }

  const firstOn = (day: number) => {
    const d = new Date(start.getFullYear(), start.getMonth(), day)
    return toISO(d)
  }
  const rec = (name: string, amount: number, categoryId: string, potId: string, day: number, merchant: string, pm: PaymentMethod = 'card'): Recurring => ({
    id: uid('rec'), name, type: 'expense', amount: C(amount), categoryId, potId, accountId: 'acc_checking', merchant,
    paymentMethod: pm, frequency: 'monthly', nextDate: firstOn(day), active: true, updatedAt: t,
  })
  data.recurring = [
    rec('Rent', 1400, 'cat_housing', 'pot_rent', 1, 'Maple Court Apartments', 'bank'),
    rec('Internet', 59.99, 'cat_bills', 'pot_utils', 12, 'Xfinity'),
    rec('Phone plan', 35, 'cat_bills', 'pot_utils', 20, 'Mint Mobile'),
    rec('Netflix', 15.49, 'cat_subs', 'pot_free', 5, 'Netflix'),
    rec('Spotify', 11.99, 'cat_subs', 'pot_free', 9, 'Spotify'),
    rec('iCloud+', 2.99, 'cat_subs', 'pot_free', 14, 'Apple iCloud'),
    rec('Gym membership', 24.99, 'cat_health', 'pot_free', 18, 'Planet Fitness'),
  ]

  // Variable spending, month by month
  const tx: Transaction[] = []
  const add = (date: string, amount: number, categoryId: string, potId: string, merchant: string, pm: PaymentMethod = 'card', note?: string, accountId?: string) => {
    if (date > todayISO || date < startISO) return
    tx.push(makeTransaction({
      type: 'expense', amount, date, categoryId, potId: accountId ? undefined : potId,
      accountId: accountId ?? (pm === 'cash' ? 'acc_cash' : 'acc_checking'), merchant, paymentMethod: pm, note,
    }))
  }
  for (let m = 0; m <= 6; m++) {
    const y = start.getFullYear()
    const mo = start.getMonth() + m
    const isCurrent = m === 6
    // Groceries: weekly shop + monthly bulk run
    for (const d of [3, 10, 17, 24]) add(iso(y, mo, d + Math.floor(rand() * 2)), between(42, 105), 'cat_groceries', 'pot_groceries', pick(["Trader Joe's", 'Whole Foods Market', 'Safeway']))
    add(iso(y, mo, 7), between(95, 160), 'cat_groceries', 'pot_groceries', 'Costco')
    // Coffee & dining
    const coffees = 3 + Math.floor(rand() * 3)
    for (let i = 0; i < coffees; i++) add(iso(y, mo, 1 + Math.floor(rand() * 28)), between(4.5, 7.8), 'cat_dining', 'pot_free', pick(['Blue Bottle Coffee', 'Starbucks', 'Ritual Coffee']), pick(['card', 'mobile']))
    const meals = 2 + Math.floor(rand() * 3)
    for (let i = 0; i < meals; i++) add(iso(y, mo, 1 + Math.floor(rand() * 28)), between(9, 24), 'cat_dining', 'pot_free', pick(['Chipotle', 'Sweetgreen', 'Pho Saigon', 'Tacos El Gordo', 'Shake Shack', 'Sushi Ran']))
    if (rand() > 0.6) add(iso(y, mo, 12 + Math.floor(rand() * 10)), between(40, 70), 'cat_dining', 'pot_free', pick(['Nopa', 'State Bird Provisions', 'Zuni Café']), 'card', 'Dinner with friends')
    // Transport
    for (let i = 0; i < 1 + Math.floor(rand() * 2); i++) add(iso(y, mo, 1 + Math.floor(rand() * 28)), between(8, 18), 'cat_transport', 'pot_free', pick(['Uber', 'Lyft']), 'mobile')
    // Car gas: one or two fill-ups a week
    for (const d of [2, 9, 16, 23]) {
      add(iso(y, mo, d + Math.floor(rand() * 3)), between(30, 46), 'cat_fuel', '', pick(['Shell', 'Total station', 'City fuel station']), 'card')
      if (rand() > 0.75) add(iso(y, mo, d + 4), between(12, 22), 'cat_fuel', '', 'Shell', 'card')
    }
    // Sometimes the family's cards pay
    if (rand() > 0.3) add(iso(y, mo, 4 + Math.floor(rand() * 20)), between(20, 60), 'cat_dining', '', pick(['Pizza place', 'Family dinner']), 'card', undefined, 'acc_wife')
    if (rand() > 0.5) add(iso(y, mo, 4 + Math.floor(rand() * 20)), between(15, 45), 'cat_shopping', '', pick(['Mall', 'Bookshop']), 'card', undefined, 'acc_daughter')
    // Shopping
    for (let i = 0; i < 1 + Math.floor(rand() * 2); i++) add(iso(y, mo, 1 + Math.floor(rand() * 28)), between(10, 40), 'cat_shopping', 'pot_free', pick(['Amazon', 'Target', 'Uniqlo', 'IKEA']))
    // Entertainment
    if (rand() > 0.3) add(iso(y, mo, 1 + Math.floor(rand() * 28)), between(16, 34), 'cat_fun', 'pot_free', pick(['AMC Theatres', 'Alamo Drafthouse']))
    if (rand() > 0.5) add(iso(y, mo, 1 + Math.floor(rand() * 28)), between(9, 59), 'cat_fun', 'pot_free', 'Steam')
    // Health, personal care, cash
    if (rand() > 0.5) add(iso(y, mo, 1 + Math.floor(rand() * 28)), between(8, 42), 'cat_health', 'pot_free', 'CVS Pharmacy')
    add(iso(y, mo, 21), C(35), 'cat_personal', 'pot_free', 'Fade Masters Barbershop', 'cash')
    add(iso(y, mo, 6 + Math.floor(rand() * 20)), between(6, 14), 'cat_dining', 'pot_free', 'Farmers Market', 'cash')
    // Utilities
    add(iso(y, mo, 22), between(62, 118), 'cat_bills', 'pot_utils', 'PG&E', 'bank', 'Electricity & gas')
    if (mo % 2 === 0) add(iso(y, mo, 25), between(38, 52), 'cat_bills', 'pot_utils', 'SF Water Dept', 'bank')

    if (isCurrent) {
      // December: holiday shopping pushes some budgets over the line
      add(iso(y, mo, 9), C(30), 'cat_gifts', 'pot_free', 'Gift shop', 'card', 'Gifts for the family')
      add(iso(y, mo, 10), C(28), 'cat_dining', '', 'Family dinner', 'card', 'Paid with wife\'s card', 'acc_wife')
      add(iso(y, mo, 15), C(22), 'cat_fuel', '', 'Shell', 'card', undefined, 'acc_wife')
    }
  }
  // One-off bigger moments
  add(iso(start.getFullYear(), start.getMonth() + 2, 19), C(120), 'cat_health', 'pot_free', 'Bright Smile Dental', 'card', 'Check-up co-pay')
  add(iso(start.getFullYear(), start.getMonth() + 3, 8), C(389), 'cat_travel', 'pot_japan', 'United Airlines', 'card', 'Deposit for Tokyo flights')
  add(iso(start.getFullYear(), start.getMonth() + 4, 16), C(129), 'cat_education', 'pot_free', 'Coursera', 'card', 'UX research course')
  data.transactions = tx

  // Recurring bills up to today
  data = processRecurring(data, todayISO).data

  // Monthly savings interest
  for (let m = 0; m <= 6; m++) {
    const date = iso(start.getFullYear(), start.getMonth() + m, 30)
    if (date > todayISO) break
    data.transactions.push(makeTransaction({ type: 'income', amount: between(24, 31), date, categoryId: 'cat_interest', accountId: 'acc_savings', merchant: 'High-Yield Savings', paymentMethod: 'bank' }))
  }
  // A refund and a couple of transfers between accounts
  const refundDate = iso(today.getFullYear(), today.getMonth() - 1, 18)
  data.transactions.push(makeTransaction({ type: 'income', amount: C(42.5), date: refundDate, categoryId: 'cat_refund', accountId: 'acc_checking', merchant: 'Amazon', potId: 'pot_free', paymentMethod: 'card', note: 'Returned headphones' }))
  for (let m = 1; m <= 6; m++) {
    const date = iso(start.getFullYear(), start.getMonth() + m, 2)
    if (date > todayISO) break
    data.transactions.push(makeTransaction({ type: 'transfer', amount: C(600), date, accountId: 'acc_checking', toAccountId: 'acc_savings', paymentMethod: 'bank', note: 'Move savings to HYSA' }))
  }
  const atm = iso(today.getFullYear(), today.getMonth() - 2, 5)
  data.transactions.push(makeTransaction({ type: 'transfer', amount: C(100), date: atm, accountId: 'acc_checking', toAccountId: 'acc_cash', paymentMethod: 'cash', note: 'ATM withdrawal' }))

  // Paydays (salary on the 28th, freelance gigs, a bonus) applied in date order so each
  // payday's pot reset sees everything that happened before it.
  const inputs: ops.PaydayInput[] = []
  for (let m = 0; m <= 6; m++) {
    const date = iso(start.getFullYear(), start.getMonth() + m, 28)
    // Last salaries were a little higher (raise)
    inputs.push({ incomeSourceId: 'inc_salary', amount: m >= 4 ? C(4350) : C(4200), date })
  }
  inputs.push({ incomeSourceId: 'inc_freelance', amount: C(850), date: iso(start.getFullYear(), start.getMonth() + 2, 14), note: 'Logo project — Brightside Bakery' })
  inputs.push({ incomeSourceId: 'inc_freelance', amount: C(1200), date: iso(start.getFullYear(), start.getMonth() + 4, 22), note: 'Website redesign' })
  const bonus = iso(start.getFullYear(), start.getMonth() + 3, 30)
  inputs.push({ incomeSourceId: 'inc_bonus', amount: C(1500), date: bonus, note: 'Q3 performance bonus' })
  if (bonus <= todayISO) data.potTransfers.push({ id: uid('pt'), date: bonus, fromPotId: null, toPotId: 'pot_japan', amount: C(1000), note: 'Bonus → Japan', updatedAt: t })
  for (const input of inputs.sort((x, y) => x.date.localeCompare(y.date))) {
    if (input.date <= todayISO) data = ops.recordPayday(data, input).data
  }
  data = {
    ...data,
    incomeSources: data.incomeSources.map((s) => (s.id === 'inc_salary' ? { ...s, expectedAmount: C(4350) } : s)),
  }

  data.transactions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
  return data
}
