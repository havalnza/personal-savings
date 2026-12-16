/**
 * Core domain model.
 *
 * All money values are stored as integer minor units ("cents") in the `Cents` type.
 * Dates are stored as ISO calendar dates (`yyyy-MM-dd`) so they're timezone-safe.
 * Every record has a string `id` plus `updatedAt`, which makes it straightforward to
 * sync collections to a backend (Supabase / Firebase) later — see src/store/storage.ts.
 */

export type ID = string
export type Cents = number
export type ISODate = string // yyyy-MM-dd

export interface BaseRecord {
  id: ID
  updatedAt: number // epoch ms, for future conflict resolution in sync
}

export type AccountType = 'checking' | 'savings' | 'cash' | 'credit'

export interface Account extends BaseRecord {
  name: string
  type: AccountType
  emoji: string
  openingBalance: Cents
}

/**
 * Pot types:
 * - bills:    refilled every payday; leftover is swept back to "available" when the next
 *             payday's distribution runs (that is how it "resets monthly").
 * - savings:  accumulates over time towards an optional goal + target date.
 * - spending: a monthly spending budget; also swept/refilled on payday.
 */
export type PotType = 'bills' | 'savings' | 'spending'

export interface Pot extends BaseRecord {
  name: string
  emoji: string
  color: string
  type: PotType
  goal?: Cents
  targetDate?: ISODate
  archived?: boolean
  order: number
}

export type TxType = 'expense' | 'income' | 'transfer'
export type PaymentMethod = 'card' | 'cash' | 'bank' | 'mobile' | 'other'

export interface Transaction extends BaseRecord {
  type: TxType
  amount: Cents // always positive; the type gives the direction
  date: ISODate
  categoryId?: ID // not used for transfers
  potId?: ID // expense: which pot it comes out of; income: optional pot to add to
  accountId: ID
  toAccountId?: ID // transfers only
  merchant?: string
  note?: string
  paymentMethod?: PaymentMethod
  receipt?: string // compressed JPEG data URL
  recurringId?: ID
  paydayId?: ID // set on the income transaction created by a payday
  createdAt: number
}

export interface Category extends BaseRecord {
  name: string
  emoji: string
  color: string
  kind: 'expense' | 'income'
  monthlyLimit?: Cents // budget; undefined = no budget
  builtin?: boolean
}

export type RuleKind = 'fixed' | 'percent' | 'remainder'

export interface AllocationRule {
  id: ID
  potId: ID
  kind: RuleKind
  /** fixed: cents. percent: basis points (10% = 1000). remainder: ignored. */
  value: number
}

export interface IncomeSource extends BaseRecord {
  name: string
  emoji: string
  categoryId: ID
  accountId: ID
  expectedAmount?: Cents
  /** Day of month the money normally arrives (1-31; clamps to month length). */
  payDay?: number
  /** Automatically record the payday on the scheduled date using expectedAmount. */
  autoDeposit?: boolean
  /** Sweep Bills & Spending pots back to "available" before distributing. */
  resetPots?: boolean
  /** Rules run top to bottom (priority order). A remainder rule always runs last. */
  rules: AllocationRule[]
  lastAutoDate?: ISODate
}

export interface Allocation {
  potId: ID
  amount: Cents
  ruleId?: ID
}

export interface Payday extends BaseRecord {
  date: ISODate
  incomeSourceId: ID
  amount: Cents
  transactionId: ID
  allocations: Allocation[]
  /** Leftovers swept out of bills/spending pots before allocating. */
  resets: Allocation[]
  note?: string
  auto?: boolean
}

/** Manual money movement between pots (or between a pot and "available" when id is null). */
export interface PotTransfer extends BaseRecord {
  date: ISODate
  fromPotId: ID | null
  toPotId: ID | null
  amount: Cents
  note?: string
}

export type Frequency = 'weekly' | 'monthly' | 'yearly'

export interface Recurring extends BaseRecord {
  name: string
  type: 'expense' | 'income'
  amount: Cents
  categoryId: ID
  potId?: ID
  accountId: ID
  merchant?: string
  paymentMethod?: PaymentMethod
  frequency: Frequency
  nextDate: ISODate
  endDate?: ISODate
  active: boolean
}

export type ThemeMode = 'light' | 'dark' | 'system'

export interface Settings {
  currency: string // ISO 4217, e.g. USD
  locale: string // e.g. en-US
  theme: ThemeMode
  hideBalance: boolean
  monthlyBudget: Cents
  primaryIncomeSourceId?: ID
  onboarded?: boolean
}

export interface AppData {
  schemaVersion: number
  settings: Settings
  accounts: Account[]
  pots: Pot[]
  categories: Category[]
  transactions: Transaction[]
  incomeSources: IncomeSource[]
  paydays: Payday[]
  potTransfers: PotTransfer[]
  recurring: Recurring[]
}

export const SCHEMA_VERSION = 1
