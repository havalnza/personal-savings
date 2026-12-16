import { addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, format, getDaysInMonth, parseISO } from 'date-fns'
import type { Frequency, ISODate } from './types'

export const toISO = (d: Date): ISODate => format(d, 'yyyy-MM-dd')
export const fromISO = (s: ISODate): Date => parseISO(s)
export const todayISO = (): ISODate => toISO(new Date())
export const monthKey = (s: ISODate): string => s.slice(0, 7)
export const currentMonthKey = (): string => monthKey(todayISO())

export function monthKeyOffset(key: string, offset: number): string {
  const d = addMonths(parseISO(key + '-01'), offset)
  return format(d, 'yyyy-MM')
}

export function monthLabel(key: string, style: 'short' | 'long' = 'short'): string {
  return format(parseISO(key + '-01'), style === 'short' ? 'MMM' : 'MMMM yyyy')
}

/** Date for a given day-of-month, clamped (e.g. 31 → 30 in April). */
export function dateForDay(year: number, monthIndex: number, day: number): Date {
  const dim = getDaysInMonth(new Date(year, monthIndex, 1))
  return new Date(year, monthIndex, Math.min(day, dim))
}

/** Next date (>= from) that falls on the given day of the month. */
export function nextPayDate(payDay: number, from: Date = new Date()): Date {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  let d = dateForDay(start.getFullYear(), start.getMonth(), payDay)
  if (d < start) d = dateForDay(start.getFullYear(), start.getMonth() + 1, payDay)
  return d
}

/** Most recent date (<= from) that falls on the given day of the month. */
export function prevPayDate(payDay: number, from: Date = new Date()): Date {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  let d = dateForDay(start.getFullYear(), start.getMonth(), payDay)
  if (d > start) d = dateForDay(start.getFullYear(), start.getMonth() - 1, payDay)
  return d
}

export function daysBetween(a: ISODate | Date, b: ISODate | Date): number {
  const da = typeof a === 'string' ? parseISO(a) : a
  const db = typeof b === 'string' ? parseISO(b) : b
  return differenceInCalendarDays(db, da)
}

export function advance(date: ISODate, freq: Frequency): ISODate {
  const d = parseISO(date)
  if (freq === 'weekly') return toISO(addWeeks(d, 1))
  if (freq === 'yearly') return toISO(addYears(d, 1))
  return toISO(addMonths(d, 1))
}

export function friendlyDay(date: ISODate): string {
  const diff = daysBetween(todayISO(), date)
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  if (diff === 1) return 'Tomorrow'
  const d = parseISO(date)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return format(d, sameYear ? 'EEEE, d MMM' : 'EEE, d MMM yyyy')
}

export function shortDate(date: ISODate): string {
  const d = parseISO(date)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return format(d, sameYear ? 'd MMM' : 'd MMM yyyy')
}

export { addDays, addMonths, format, parseISO }
