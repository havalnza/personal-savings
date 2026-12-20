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
  icon: string
  openingBalance: Cents
  /**
   * Whose card or money this is. Empty = yours. Someone else's card (e.g. "Wife")
   * is not counted in your balance or pots; it only records who paid.
   */
  holder?: string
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
  icon: string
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
  /**
   * Expenses: the weekly plan line this money comes from (e.g. personal cash).
   * '' = chosen not to come from weekly money (e.g. taken from a pot).
   * undefined = older records: counted by category unless taken from one of your own pots.
   */
  weeklyId?: ID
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
  icon: string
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
  icon: string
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

/** One line of the weekly plan, e.g. "Personal cash: 30,000 a week". */
export interface WeeklyBucket {
  id: ID
  name: string
  icon: string
  color: string
  amount: Cents // per week
  categoryIds: ID[] // expenses in these categories count towards this line
  /** The pot that holds this line's money (filled on payday; weekly spending comes out of it). */
  potId?: ID
}

export interface WeeklyPlan {
  buckets: WeeklyBucket[]
  /** Money left at the end of a week moves to the next week of the same month. */
  carryOver?: boolean
}

/**
 * Extra money for one week of a weekly line: borrowed from a later week of the same line
 * (that week gets less), or taken from another pot (moved into the line's pot).
 */
export interface WeekBorrow extends BaseRecord {
  bucketId: ID
  /** A day in the week that gets the money (its first day). */
  toWeek: ISODate
  /** A day in the week the money is borrowed from. */
  fromWeek?: ISODate
  /** Or: the pot the money came from. */
  fromPotId?: ID
  potTransferId?: ID
  amount: Cents
  date: ISODate
}

/** Money you lent to someone (they owe you) or borrowed from someone (you owe them). */
export interface DebtPayment {
  id: ID
  date: ISODate
  amount: Cents
  /** Your account the repayment came into (lent) or went out of (borrowed). Empty = balance not changed. */
  accountId?: ID
  /** Pot the repayment went back into (lent) or was paid from (borrowed). */
  potId?: ID
}

export interface Debt extends BaseRecord {
  person: string
  direction: 'lent' | 'borrowed'
  amount: Cents
  date: ISODate
  /** Your account the money left (lent) or went into (borrowed). Empty = balance not changed. */
  accountId?: ID
  /** Pot the money was taken from (lent) or put into (borrowed). Empty = no pot. */
  potId?: ID
  dueDate?: ISODate
  note?: string
  payments: DebtPayment[]
  createdAt: number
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
  weekly?: WeeklyPlan
  language?: 'en' | 'ar'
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
  debts: Debt[]
  weekBorrows: WeekBorrow[]
}

export const SCHEMA_VERSION = 7
