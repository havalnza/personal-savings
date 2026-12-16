import { iconFromLegacy } from '../lib/icons'
import { ask } from '../components/Confirm'
import { Database, Download, Monitor, Moon, Pencil, Plus, RotateCcw, Sun, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Card, ColorPicker, IconBadge, IconPicker, Field, IconButton, Input, Money, PageHeader, SectionTitle, Segmented, Select, Sheet, Toggle } from '../components/ui'
import { format } from '../lib/dates'
import { download, toCSV } from '../lib/exporters'
import { uid } from '../lib/id'
import { accountBalances } from '../lib/ledger'
import { CURRENCIES, LOCALES, centsToInput, formatMoney, parseMoney } from '../lib/money'
import { ALL_COLORS } from '../lib/palette'
import type { Account, AccountType, AppData, Category, ThemeMode } from '../lib/types'
import { useColor, useData } from '../store/hooks'
import { actions } from '../store/store'
import { toast } from '../store/toast'
import { t, tr } from '../lib/i18n'

const ACCOUNT_TYPE: Record<AccountType, string> = { checking: 'Checking', savings: 'Savings', cash: 'Cash', credit: 'Credit card' }

function AccountForm({ open, onClose, account }: { open: boolean; onClose: () => void; account?: Account }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('bank')
  const [type, setType] = useState<AccountType>('checking')
  const [opening, setOpening] = useState('')
  const [holder, setHolder] = useState('')
  const [mine, setMine] = useState(true)
  useEffect(() => {
    if (!open) return
    setHolder(account?.holder ?? '')
    setMine(!account?.holder)
    setName(account?.name ?? '')
    setIcon(iconFromLegacy(account?.icon, 'bank'))
    setType(account?.type ?? 'checking')
    setOpening(centsToInput(account?.openingBalance ?? 0))
  }, [open, account])
  const save = () => {
    if (!name.trim() || (!mine && !holder.trim())) return
    actions.saveAccount({
      id: account?.id ?? uid('acc'), name: name.trim(), icon, type, openingBalance: mine ? parseMoney(opening) ?? 0 : 0,
      holder: mine ? undefined : holder.trim(), updatedAt: Date.now(),
    })
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={account ? 'Edit account' : 'New account'} footer={<Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Save account')}</Button>}>
      <div className="space-y-4">
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={mine ? 'e.g. My bank card' : "e.g. Wife's card"} /></Field>
        <div>
          <div className="mb-1.5 text-[13px] font-medium text-muted">{t('Whose money is it?')}</div>
          <Segmented className="w-full" value={mine ? 'me' : 'other'} onChange={(v) => setMine(v === 'me')} options={[{ value: 'me', label: 'Mine' }, { value: 'other', label: 'Someone else' }]} />
        </div>
        {!mine && (
          <Field label="Who?" hint="Spending on this card is recorded, but not taken from your balance or pots.">
            <Input value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="e.g. Wife, Daughter" />
          </Field>
        )}
        {mine && <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
              <option value="checking">{t('Checking')}</option>
              <option value="savings">{t('Savings')}</option>
              <option value="cash">{t('Cash')}</option>
              <option value="credit">{t('Credit card')}</option>
            </Select>
          </Field>
          <Field label="Opening balance" hint={type === 'credit' ? 'Use a negative number for money owed' : undefined}>
            <Input inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} />
          </Field>
        </div>}
        <IconPicker value={icon} onChange={setIcon} />
      </div>
    </Sheet>
  )
}

function CategoryForm({ open, onClose, category }: { open: boolean; onClose: () => void; category?: Category }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('other')
  const [color, setColor] = useState(ALL_COLORS[8].light)
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  useEffect(() => {
    if (!open) return
    setName(category?.name ?? '')
    setIcon(iconFromLegacy(category?.icon, 'other'))
    setColor(category?.color ?? ALL_COLORS[8].light)
    setKind(category?.kind ?? 'expense')
  }, [open, category])
  const save = () => {
    if (!name.trim()) return
    actions.saveCategory({ ...(category ?? {}), id: category?.id ?? uid('cat'), name: name.trim(), icon, color, kind, updatedAt: Date.now() })
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={category ? 'Edit category' : 'New category'} footer={<Button variant="primary" size="lg" className="w-full" onClick={save}>{t('Save category')}</Button>}>
      <div className="space-y-4">
        {!category && <Segmented className="w-full" value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />}
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pets" /></Field>
        <div>
          <div className="mb-2 text-[13px] font-medium text-muted">{t('Colour')}</div>
          <ColorPicker value={color} onChange={setColor} colors={ALL_COLORS} />
          <p className="mt-2 text-xs text-faint">{t('Grey tones are grouped under “Other” in charts.')}</p>
        </div>
        <IconPicker value={icon} onChange={setIcon} />
      </div>
    </Sheet>
  )
}

export default function Settings() {
  const data = useData()
  const color = useColor()
  const s = data.settings
  const [acc, setAcc] = useState<{ open: boolean; item?: Account }>({ open: false })
  const [cat, setCat] = useState<{ open: boolean; item?: Category }>({ open: false })
  const [catKind, setCatKind] = useState<'expense' | 'income'>('expense')
  const balances = accountBalances(data)
  const stamp = format(new Date(), 'yyyy-MM-dd')

  const onCurrency = (code: string) => {
    const c = CURRENCIES.find((x) => x.code === code)
    actions.updateSettings({ currency: code, locale: c?.locale ?? s.locale })
  }

  const exportBackup = () => download(`pocketwise-backup-${stamp}.json`, JSON.stringify(data, null, 2), 'application/json')
  const importBackup = async (file?: File) => {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as AppData
      if (!Array.isArray(parsed.transactions) || !parsed.settings) throw new Error('bad')
      if (!(await ask({ title: 'Restore this backup?', message: 'All current data will be replaced. You can undo right after.', confirmLabel: 'Restore' }))) return
      actions.replaceAll(parsed)
    } catch {
      toast('That file isn’t a Pocketwise backup', { tone: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" />

      <Card className="p-5">
        <SectionTitle>Language · اللغة</SectionTitle>
        <Segmented
          className="w-full sm:w-auto"
          value={s.language ?? 'en'}
          onChange={(language) => actions.setLanguage(language)}
          options={[
            { value: 'en', label: 'English' },
            { value: 'ar', label: 'العربية' },
          ]}
        />
      </Card>

      <Card className="p-5">
        <SectionTitle>{t('Appearance')}</SectionTitle>
        <div className="space-y-4">
          <Segmented<ThemeMode>
            className="w-full sm:w-auto"
            value={s.theme}
            onChange={(theme) => actions.updateSettings({ theme })}
            options={[
              { value: 'light', label: <span className="flex items-center justify-center gap-1.5"><Sun size={15} /> {t('Light')}</span> },
              { value: 'dark', label: <span className="flex items-center justify-center gap-1.5"><Moon size={15} /> {t('Dark')}</span> },
              { value: 'system', label: <span className="flex items-center justify-center gap-1.5"><Monitor size={15} /> {t('System')}</span> },
            ]}
          />
          <Toggle checked={s.hideBalance} onChange={(v) => actions.updateSettings({ hideBalance: v })} label="Privacy mode" description="Hide amounts on screen (tap the eye on Home to toggle quickly)" />
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle>Currency & format</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Currency">
            <Select value={s.currency} onChange={(e) => onCurrency(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </Select>
          </Field>
          <Field label="Number format">
            <Select value={s.locale} onChange={(e) => actions.updateSettings({ locale: e.target.value })}>
              {LOCALES.map((l) => <option key={l} value={l}>{formatMoney(123456789, s.currency, l)} ({l})</option>)}
            </Select>
          </Field>
          <div>
            <div className="mb-1.5 text-[13px] font-medium text-muted">{t('Preview')}</div>
            <div className="num flex h-11 items-center rounded-xl bg-elev px-3 font-semibold">{formatMoney(123456, s.currency, s.locale)}</div>
          </div>
        </div>
        <p className="mt-3 text-xs text-faint">{t('Amounts are stored as whole cents, so changing currency only changes how they’re displayed — it doesn’t convert them. To see the sample data sized for this currency, use “Load sample data” below.')}</p>
      </Card>

      <Card className="p-5">
        <SectionTitle action={<Button size="sm" onClick={() => setAcc({ open: true })}><Plus size={15} /> {t('Add')}</Button>}>{t('Accounts')}</SectionTitle>
        <div className="-mx-2">
          {data.accounts.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
              <IconBadge icon={a.icon} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{a.name}</div>
                <div className="text-xs text-faint">
                  {a.holder ? tr("{name}'s money · spent {a}", { name: a.holder, a: <Money value={-(balances.get(a.id) ?? 0)} /> }) : <span className="capitalize">{t(ACCOUNT_TYPE[a.type])}</span>}
                </div>
              </div>
              {!a.holder && <Money value={balances.get(a.id) ?? 0} className="shrink-0 text-sm font-semibold" />}
              <IconButton label="Edit account" onClick={() => setAcc({ open: true, item: a })}><Pencil size={15} /></IconButton>
              {data.accounts.length > 1 && (
                <IconButton label="Delete account" className="hover:text-bad" onClick={async () => (await ask({ title: t('Delete “{name}”?', { name: a.name }), message: 'Its transactions move to another account.', confirmLabel: 'Delete', danger: true })) && actions.deleteAccount(a.id)}><Trash2 size={15} /></IconButton>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle action={<Button size="sm" onClick={() => setCat({ open: true })}><Plus size={15} /> {t('Add')}</Button>}>{t('Categories')}</SectionTitle>
        <Segmented size="sm" value={catKind} onChange={setCatKind} options={[{ value: 'expense', label: 'Expenses' }, { value: 'income', label: 'Income' }]} />
        <div className="mt-3 grid gap-1 sm:grid-cols-2">
          {data.categories.filter((c) => c.kind === catKind).map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-elev">
              <IconBadge icon={c.icon} color={color(c.color)} size={34} />
              <span className="flex-1 truncate text-sm font-medium">{c.name}</span>
              <IconButton label={`Edit ${c.name}`} onClick={() => setCat({ open: true, item: c })}><Pencil size={15} /></IconButton>
              {c.id !== 'cat_other' && c.id !== 'cat_other_income' && (
                <IconButton label={`Delete ${c.name}`} className="hover:text-bad" onClick={() => actions.deleteCategory(c.id)}><Trash2 size={15} /></IconButton>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle>{t('Your data')}</SectionTitle>
        <p className="mb-4 flex items-start gap-2 text-sm text-muted">
          <Database size={16} className="mt-0.5 shrink-0" />
          {t('Everything is stored on this device and works offline. {a} transactions, {b} pots, {c} paydays.', { a: data.transactions.length, b: data.pots.length, c: data.paydays.length })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportBackup}><Download size={16} /> {t('Back up (JSON)')}</Button>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-card px-4 text-sm font-medium hover:bg-elev">
            <Upload size={16} /> {t('Restore backup')}
            <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => importBackup(e.target.files?.[0])} />
          </label>
          <Button onClick={() => download(`pocketwise-transactions-${stamp}.csv`, '﻿' + toCSV(data, data.transactions), 'text/csv;charset=utf-8')}><Download size={16} /> {t('Export CSV')}</Button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5">
          <Button onClick={async () => (await ask({ title: 'Load sample data?', message: 'Your current data will be replaced with fresh sample data. You can undo right after.', confirmLabel: 'Load sample' })) && actions.loadSample()}><RotateCcw size={16} /> {t('Load sample data')}</Button>
          <Button variant="danger" onClick={async () => (await ask({ title: 'Clear all data?', message: 'This deletes every transaction, pot, payday and rule on this device. You can undo right after.', confirmLabel: 'Clear everything', danger: true })) && actions.clearAll()}>
            <Trash2 size={16} /> {t('Clear all data')}
          </Button>
        </div>
      </Card>

      <p className="pb-4 text-center text-xs text-faint">{t('Pocketwise · local-first personal finance')}</p>

      <AccountForm open={acc.open} account={acc.item} onClose={() => setAcc({ open: false })} />
      <CategoryForm open={cat.open} category={cat.item} onClose={() => setCat({ open: false })} />
    </div>
  )
}
