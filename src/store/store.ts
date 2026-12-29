import { create } from 'zustand'
import { emptyData, familyAccounts, sampleData } from '../data/seed'
import { todayISO } from '../lib/dates'
import { uid } from '../lib/id'
import * as ops from '../lib/ops'
import type {
  Account,
  AppData,
  Category,
  Debt,
  DebtPayment,
  ID,
  IncomeSource,
  Pot,
  PotTransfer,
  Recurring,
  Settings,
  Transaction,
  WeeklyPlan,
} from '../lib/types'
import { SCHEMA_VERSION } from '../lib/types'
import { t, translateName } from '../lib/i18n'
import { iconFromLegacy } from '../lib/icons'
import { storage } from './storage'
import { toast } from './toast'

interface UndoEntry {
  label: string
  data: AppData
}

interface StoreState {
  data: AppData
  ready: boolean
  undoStack: UndoEntry[]
  init: () => Promise<void>
  /** Apply a change. If `undo` is given, the previous state can be restored from a toast. */
  commit: (fn: (d: AppData) => AppData, undo?: string) => void
  undo: () => void
}

let initStarted = false
let saveTimer: ReturnType<typeof setTimeout> | undefined
function scheduleSave(data: AppData) {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    storage.save(data).catch((e) => console.error('Save failed', e))
  }, 250)
}
if (typeof window !== 'undefined') {
  // Flush pending writes when the tab is hidden/closed
  const flush = () => {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = undefined
      storage.save(useStore.getState().data)
    }
  }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
}

type Legacy = { icon?: string; emoji?: string }
function withIcon<T extends Legacy>(x: T, fallback: string): T {
  const { emoji, ...rest } = x
  return { ...rest, icon: iconFromLegacy(x.icon ?? emoji, fallback) } as T
}

/** Rename built-in records (whose names are in the dictionary) into the given language. */
function translateData(d: AppData, to: 'en' | 'ar'): AppData {
  const tn = <T extends { name: string }>(x: T): T => {
    const name = translateName(x.name, to)
    return name === x.name ? x : { ...x, name }
  }
  return {
    ...d,
    categories: d.categories.map(tn),
    pots: d.pots.map(tn),
    accounts: d.accounts.map((a) => ({ ...tn(a), holder: a.holder ? translateName(a.holder, to) : a.holder })),
    incomeSources: d.incomeSources.map(tn),
    recurring: d.recurring.map(tn),
    settings: { ...d.settings, weekly: d.settings.weekly && { ...d.settings.weekly, buckets: d.settings.weekly.buckets.map(tn) } },
  }
}

/**
 * Every weekly plan line gets its own spending pot with the same name, icon and colour.
 * Payday can then send money to it, and weekly spending comes out of it.
 */
export function withWeeklyPots(d: AppData): AppData {
  const buckets = d.settings.weekly?.buckets ?? []
  if (!buckets.length) return d
  let pots = d.pots
  let changed = false
  const next = buckets.map((b) => {
    const pot = b.potId ? pots.find((p) => p.id === b.potId) : undefined
    if (pot) {
      if (pot.name !== b.name || pot.icon !== b.icon || pot.color !== b.color || pot.archived) {
        pots = pots.map((p) => (p.id === pot.id ? { ...p, name: b.name, icon: b.icon, color: b.color, archived: false, updatedAt: Date.now() } : p))
        changed = true
      }
      return b
    }
    const id = pots.some((p) => p.id === `pot_${b.id}`) ? uid('pot') : `pot_${b.id}`
    pots = [...pots, { id, name: b.name, icon: b.icon, color: b.color, type: 'spending', order: pots.length, updatedAt: Date.now() }]
    changed = true
    return { ...b, potId: id }
  })
  if (!changed) return d
  return { ...d, pots, settings: { ...d.settings, weekly: { ...d.settings.weekly, buckets: next } } }
}

const RENAMED: Record<string, string> = {
  'Rent & Housing': 'Rent',
  'Food & Dining': 'Eating out',
  'Bills & Utilities': 'Bills',
}

function migrate(d: AppData): AppData {
  const base = emptyData(d.settings?.currency, d.settings?.locale)
  // v3: weekly plan, a Car gas category and family cards
  if ((d.schemaVersion ?? 1) < 3) {
    const cats = d.categories ?? base.categories
    const fuel = base.categories.find((c) => c.id === 'cat_fuel')!
    const accounts = d.accounts ?? base.accounts
    d = {
      ...d,
      categories: cats.some((c) => c.id === 'cat_fuel') ? cats : [...cats.slice(0, 4), fuel, ...cats.slice(4)],
      accounts: accounts.some((a) => a.holder) ? accounts : [...accounts, ...familyAccounts()],
      settings: { ...d.settings, weekly: d.settings?.weekly ?? base.settings.weekly },
    }
  }
  // v4: weekly amounts are chosen by the user; clear the old example amounts (30,000 / 25,000 IQD)
  if ((d.schemaVersion ?? 1) < 4 && d.settings?.weekly) {
    const old: Record<string, number> = { wk_personal: 3_000_000, wk_gas: 2_500_000 }
    d = {
      ...d,
      settings: {
        ...d.settings,
        weekly: { buckets: d.settings.weekly.buckets.map((b) => (old[b.id] === b.amount ? { ...b, amount: 0 } : b)) },
      },
    }
  }
  // v8: more built-in spending categories (added before "Other"); coffee and clothes count as personal cash
  if ((d.schemaVersion ?? 1) < 8 && d.categories) {
    const have = new Set(d.categories.map((c) => c.id))
    const added = base.categories.filter((c) => c.kind === 'expense' && !have.has(c.id))
    if (added.length) {
      const lang = d.settings?.language ?? 'en'
      const named = added.map((c) => ({ ...c, name: translateName(c.name, lang) }))
      const i = d.categories.findIndex((c) => c.id === 'cat_other')
      const categories = i >= 0 ? [...d.categories.slice(0, i), ...named, ...d.categories.slice(i)] : [...d.categories, ...named]
      const weekly = d.settings?.weekly && {
        ...d.settings.weekly,
        buckets: d.settings.weekly.buckets.map((b) => {
          if (b.id !== 'wk_personal') return b
          const extra = ['cat_coffee', 'cat_clothes'].filter((id) => !have.has(id) && !b.categoryIds.includes(id))
          return { ...b, categoryIds: [...b.categoryIds, ...extra] }
        }),
      }
      d = { ...d, categories, settings: { ...d.settings, weekly } }
    }
  }
  // v1 stored emojis; v2 stores simple icon keys
  return {
    ...base,
    ...d,
    schemaVersion: SCHEMA_VERSION,
    settings: { ...base.settings, ...d.settings },
    categories: (d.categories ?? base.categories).map((c) => {
      const x = withIcon(c, 'other')
      const name = RENAMED[x.name]
      return name ? { ...x, name } : x
    }),
    pots: (d.pots ?? base.pots).map((p) => withIcon(p, 'piggy')),
    accounts: (d.accounts ?? base.accounts).map((a) => withIcon(a, 'bank')),
    incomeSources: (d.incomeSources ?? base.incomeSources).map((s) => withIcon(s, 'work')),
    // v5: debts (money lent and borrowed)
    debts: d.debts ?? [],
    // v7: borrowing between weeks
    weekBorrows: d.weekBorrows ?? [],
  }
}

/** Run automations that depend on the calendar: recurring transactions and auto paydays. */
function runAutomations(d: AppData): { data: AppData; messages: string[] } {
  const today = todayISO()
  const messages: string[] = []
  const r = ops.processRecurring(d, today)
  if (r.created) messages.push(t('Added {n} recurring transactions', { n: r.created }))
  const p = ops.processAutoPaydays(r.data, today)
  if (p.created.length) messages.push(`Payday recorded and distributed automatically`)
  return { data: p.data, messages }
}

export const useStore = create<StoreState>((set, get) => ({
  data: emptyData(),
  ready: false,
  undoStack: [],
  async init() {
    if (initStarted) return
    initStarted = true
    let loaded: AppData | null = null
    try {
      loaded = await storage.load()
    } catch (e) {
      console.error('Load failed', e)
    }
    let data = withWeeklyPots(loaded ? migrate(loaded) : sampleData())
    const auto = runAutomations(data)
    data = auto.data
    set({ data, ready: true })
    scheduleSave(data)
    auto.messages.forEach((m) => toast(m))
  },
  commit(fn, undo) {
    const prev = get().data
    const next = fn(prev)
    if (next === prev) return
    set((s) => ({ data: next, undoStack: undo ? [...s.undoStack.slice(-19), { label: undo, data: prev }] : s.undoStack }))
    scheduleSave(next)
    if (undo) toast(undo, { action: { label: 'Undo', onClick: () => get().undo() } })
  },
  undo() {
    const stack = get().undoStack
    const last = stack[stack.length - 1]
    if (!last) return
    set({ data: last.data, undoStack: stack.slice(0, -1) })
    scheduleSave(last.data)
    toast('Undone')
  },
}))

const commit = (fn: (d: AppData) => AppData, undo?: string) => useStore.getState().commit(fn, undo)
const stamp = <T extends { updatedAt: number }>(x: T): T => ({ ...x, updatedAt: Date.now() })
const upsert = <T extends { id: ID; updatedAt: number }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? stamp(item) : x)) : [...list, stamp(item)]

/* ------------------------------------------------------------------ actions */

export const actions = {
  // Transactions
  saveTransaction(tx: Transaction, opts: { recurring?: Recurring | null } = {}) {
    const isNew = !useStore.getState().data.transactions.some((t) => t.id === tx.id)
    commit((d) => {
      let next = { ...d, transactions: upsert(d.transactions, tx) }
      if (opts.recurring) next = { ...next, recurring: upsert(next.recurring, opts.recurring) }
      return next
    }, isNew ? undefined : 'Transaction updated')
    if (isNew) toast(tx.type === 'income' ? 'Income added' : tx.type === 'transfer' ? 'Transfer added' : 'Expense added')
  },
  deleteTransaction(id: ID) {
    commit((d) => {
      const tx = d.transactions.find((t) => t.id === id)
      if (tx?.paydayId) return ops.deletePayday(d, tx.paydayId)
      return { ...d, transactions: d.transactions.filter((t) => t.id !== id) }
    }, 'Transaction deleted')
  },
  deleteTransactions(ids: ID[]) {
    const set = new Set(ids)
    commit((d) => ({ ...d, transactions: d.transactions.filter((t) => !set.has(t.id)) }), t('{n} transactions deleted', { n: ids.length }))
  },
  importTransactions(txs: Transaction[]) {
    commit((d) => ({ ...d, transactions: [...d.transactions, ...txs] }), t('Imported {n} transactions', { n: txs.length }))
  },

  // Pots
  savePot(pot: Pot) {
    const isNew = !useStore.getState().data.pots.some((p) => p.id === pot.id)
    commit((d) => ({ ...d, pots: upsert(d.pots, pot) }), isNew ? undefined : 'Pot updated')
    if (isNew) toast(t('{name} created', { name: pot.name }))
  },
  deletePot(id: ID) {
    commit(
      (d) => ({
        ...d,
        pots: d.pots.filter((p) => p.id !== id),
        transactions: d.transactions.map((t) => (t.potId === id ? { ...t, potId: undefined } : t)),
        debts: d.debts.map((x) => ({
          ...x,
          potId: x.potId === id ? undefined : x.potId,
          payments: x.payments.map((p) => (p.potId === id ? { ...p, potId: undefined } : p)),
        })),
        incomeSources: d.incomeSources.map((s) => ({ ...s, rules: s.rules.filter((r) => r.potId !== id) })),
        recurring: d.recurring.map((r) => (r.potId === id ? { ...r, potId: undefined } : r)),
      }),
      'Pot deleted',
    )
  },
  movePotMoney(from: ID | null, to: ID | null, amount: number, note?: string, date = todayISO()) {
    const pt: PotTransfer = { id: uid('pt'), date, fromPotId: from, toPotId: to, amount, note, updatedAt: Date.now() }
    commit((d) => ({ ...d, potTransfers: [...d.potTransfers, pt] }), 'Money moved')
  },
  deletePotTransfer(id: ID) {
    commit((d) => ({ ...d, potTransfers: d.potTransfers.filter((p) => p.id !== id) }), 'Move deleted')
  },

  // Paydays
  recordPayday(input: ops.PaydayInput): ID {
    let id = ''
    commit((d) => {
      const r = ops.recordPayday(d, input)
      id = r.payday.id
      return r.data
    })
    return id
  },
  deletePayday(id: ID) {
    commit((d) => ops.deletePayday(d, id), 'Payday deleted')
  },

  // Income sources & rules
  saveIncomeSource(src: IncomeSource) {
    commit((d) => ({ ...d, incomeSources: upsert(d.incomeSources, src) }))
  },
  deleteIncomeSource(id: ID) {
    commit((d) => ({ ...d, incomeSources: d.incomeSources.filter((s) => s.id !== id) }), 'Income source deleted')
  },

  // Categories
  saveCategory(c: Category) {
    commit((d) => ({ ...d, categories: upsert(d.categories, c) }))
  },
  deleteCategory(id: ID) {
    commit((d) => {
      const cat = d.categories.find((c) => c.id === id)
      const fallback = cat?.kind === 'income' ? 'cat_other_income' : 'cat_other'
      return {
        ...d,
        categories: d.categories.filter((c) => c.id !== id),
        transactions: d.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: fallback } : t)),
        recurring: d.recurring.map((r) => (r.categoryId === id ? { ...r, categoryId: fallback } : r)),
      }
    }, 'Category deleted')
  },
  setBudget(categoryId: ID, limit: number | undefined) {
    commit((d) => ({
      ...d,
      categories: d.categories.map((c) => (c.id === categoryId ? { ...c, monthlyLimit: limit, updatedAt: Date.now() } : c)),
    }))
  },

  // Recurring
  saveRecurring(r: Recurring) {
    commit((d) => ops.processRecurring({ ...d, recurring: upsert(d.recurring, r) }, todayISO()).data)
  },
  deleteRecurring(id: ID) {
    commit((d) => ({ ...d, recurring: d.recurring.filter((r) => r.id !== id) }), 'Recurring transaction deleted')
  },

  // Accounts
  saveWeeklyPlan(plan: WeeklyPlan) {
    commit((d) => withWeeklyPots({ ...d, settings: { ...d.settings, weekly: { carryOver: d.settings.weekly?.carryOver, ...plan } } }), 'Weekly plan saved')
  },
  saveAccount(a: Account) {
    commit((d) => ({ ...d, accounts: upsert(d.accounts, a) }))
  },
  deleteAccount(id: ID) {
    commit((d) => {
      if (d.accounts.length <= 1) return d
      const fallback = d.accounts.find((a) => a.id !== id)!.id
      return {
        ...d,
        accounts: d.accounts.filter((a) => a.id !== id),
        transactions: d.transactions
          .filter((t) => !(t.type === 'transfer' && (t.accountId === id || t.toAccountId === id)))
          .map((t) => (t.accountId === id ? { ...t, accountId: fallback } : t)),
        debts: d.debts.map((x) => ({
          ...x,
          accountId: x.accountId === id ? fallback : x.accountId,
          payments: x.payments.map((p) => (p.accountId === id ? { ...p, accountId: fallback } : p)),
        })),
      }
    }, 'Account deleted')
  },

  // Debts
  saveDebt(debt: Debt) {
    const isNew = !useStore.getState().data.debts.some((x) => x.id === debt.id)
    commit((d) => ({ ...d, debts: upsert(d.debts, debt) }), isNew ? undefined : 'Debt updated')
    if (isNew) toast('Debt added')
  },
  deleteDebt(id: ID) {
    commit((d) => ({ ...d, debts: d.debts.filter((x) => x.id !== id) }), 'Debt deleted')
  },
  addDebtPayment(debtId: ID, p: DebtPayment) {
    commit((d) => ({ ...d, debts: d.debts.map((x) => (x.id === debtId ? stamp({ ...x, payments: [...x.payments, p] }) : x)) }), 'Payment recorded')
  },
  deleteDebtPayment(debtId: ID, paymentId: ID) {
    commit(
      (d) => ({ ...d, debts: d.debts.map((x) => (x.id === debtId ? stamp({ ...x, payments: x.payments.filter((p) => p.id !== paymentId) }) : x)) }),
      'Payment deleted',
    )
  },

  /** Give one week of a weekly line more money: from a later week, or from another pot. */
  borrowForWeek(input: { bucketId: ID; toWeek: string; fromWeek?: string; fromPotId?: ID; amount: number }) {
    commit((d) => {
      const bucket = d.settings.weekly?.buckets.find((b) => b.id === input.bucketId)
      if (!bucket || input.amount <= 0) return d
      const date = todayISO()
      let potTransfers = d.potTransfers
      let potTransferId: ID | undefined
      if (input.fromPotId && bucket.potId) {
        potTransferId = uid('pt')
        potTransfers = [...potTransfers, { id: potTransferId, date, fromPotId: input.fromPotId, toPotId: bucket.potId, amount: input.amount, note: bucket.name, updatedAt: Date.now() }]
      }
      const borrow = { id: uid('wb'), bucketId: input.bucketId, toWeek: input.toWeek, fromWeek: input.fromWeek, fromPotId: input.fromPotId, potTransferId, amount: input.amount, date, updatedAt: Date.now() }
      return { ...d, potTransfers, weekBorrows: [...(d.weekBorrows ?? []), borrow] }
    }, input.fromWeek ? 'Borrowed from next week' : 'Money moved')
  },
  deleteBorrow(id: ID) {
    commit((d) => {
      const br = d.weekBorrows.find((x) => x.id === id)
      return {
        ...d,
        weekBorrows: d.weekBorrows.filter((x) => x.id !== id),
        potTransfers: br?.potTransferId ? d.potTransfers.filter((p) => p.id !== br.potTransferId) : d.potTransfers,
      }
    }, 'Borrowing undone')
  },

  /** Move money from your balance (not in a pot) into the weekly lines' pots. */
  fundWeekly(moves: { potId: ID; amount: number }[]) {
    const date = todayISO()
    commit(
      (d) => ({
        ...d,
        potTransfers: [
          ...d.potTransfers,
          ...moves.filter((m) => m.amount > 0).map((m) => ({ id: uid('pt'), date, fromPotId: null, toPotId: m.potId, amount: m.amount, note: t('Weekly money'), updatedAt: Date.now() })),
        ],
      }),
      'Money sent to your weekly plan',
    )
  },

  // Settings
  updateSettings(patch: Partial<Settings>) {
    if (patch.theme) {
      try {
        localStorage.setItem('pw-theme', patch.theme)
      } catch {
        /* ignore */
      }
    }
    commit((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
  },

  // Data management
  /** Switch the app language; built-in names (categories, pots...) are renamed to match. */
  setLanguage(language: 'en' | 'ar') {
    commit((d) => {
      const locale = language === 'ar' ? 'ar-IQ-u-nu-latn' : d.settings.locale.startsWith('ar') ? 'en-US' : d.settings.locale
      return translateData({ ...d, settings: { ...d.settings, language, locale } }, language)
    })
  },
  clearAll() {
    commit((d) => {
      const fresh = emptyData(d.settings.currency, d.settings.locale)
      return withWeeklyPots(translateData({ ...fresh, settings: { ...fresh.settings, theme: d.settings.theme, language: d.settings.language } }, d.settings.language ?? 'en'))
    }, t('All data cleared'))
  },
  /** Sample data is generated in the currently selected currency (amounts scaled to fit it). */
  loadSample() {
    commit((d) => {
      const sample = sampleData(new Date(), d.settings.currency, d.settings.locale)
      return withWeeklyPots(translateData({ ...sample, settings: { ...sample.settings, theme: d.settings.theme, language: d.settings.language } }, d.settings.language ?? 'en'))
    }, t('Sample data loaded'))
  },
  replaceAll(data: AppData) {
    commit(() => withWeeklyPots(migrate(data)), 'Backup restored')
  },
}
