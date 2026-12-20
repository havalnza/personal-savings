import { useEffect, useState } from 'react'
import { addDays, parseISO, toISO } from '../lib/dates'
import { t, tr } from '../lib/i18n'
import type { ISODate } from '../lib/types'
import { cx } from './ui'

/** The current time, updated every `ms` milliseconds. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** Today's date; changes by itself at midnight so pages move on to the next week. */
export function useToday(): ISODate {
  const [today, setToday] = useState(() => toISO(new Date()))
  useEffect(() => {
    const next = addDays(parseISO(today), 1).getTime() - Date.now() + 500
    const id = setTimeout(() => setToday(toISO(new Date())), Math.max(1000, next))
    return () => clearTimeout(id)
  }, [today])
  return today
}

/** Milliseconds until the end of the given day (midnight after it). */
const msUntilEndOf = (day: ISODate, now: number) => Math.max(0, addDays(parseISO(day), 1).getTime() - now)

function parts(ms: number) {
  const s = Math.floor(ms / 1000)
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 }
}
const two = (n: number) => String(n).padStart(2, '0')

function daysText(d: number) {
  return d === 1 ? t('1 day') : t('{n} days', { n: d })
}

/** "Ends in 3 days 04:12:09" — a live timer until the end of `end`. */
export function CountdownText({ end, className, label = 'Ends in {time}' }: { end: ISODate; className?: string; label?: string }) {
  const now = useNow()
  const p = parts(msUntilEndOf(end, now))
  const clock = `${two(p.h)}:${two(p.m)}:${two(p.s)}`
  return (
    <span className={cx('num', className)}>
      {tr(label, {
        time: (
          <bdi>
            {p.d > 0 && `${daysText(p.d)} `}
            {clock}
          </bdi>
        ),
      })}
    </span>
  )
}

/** Big timer boxes: days, hours, minutes, seconds until the end of `end`. */
export function CountdownBlocks({ end, className, label }: { end: ISODate; className?: string; label?: string }) {
  const now = useNow()
  const p = parts(msUntilEndOf(end, now))
  const boxes = [
    { v: p.d, l: 'Days' },
    { v: p.h, l: 'Hours' },
    { v: p.m, l: 'Minutes' },
    { v: p.s, l: 'Seconds' },
  ]
  return (
    <div className={cx('rounded-2xl bg-accent-soft px-3 py-3', className)} role="timer" aria-live="off">
      <div className="mb-2 text-center text-xs font-medium text-accent-ink">{label ?? t('This week ends in')}</div>
      <div className="grid grid-cols-4 gap-2">
        {boxes.map((b) => (
          <div key={b.l} className="rounded-xl bg-card px-1 py-2 text-center shadow-sm">
            <div className="num text-2xl font-bold tabular-nums text-ink">{two(b.v)}</div>
            <div className="text-[11px] text-muted">{t(b.l)}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** "Starts tomorrow" / "Starts in 5 days" for a week that has not begun. */
export function startsInText(start: ISODate, today: ISODate) {
  const days = Math.round((parseISO(start).getTime() - parseISO(today).getTime()) / 86400000)
  return days <= 1 ? t('Starts tomorrow') : t('Starts in {n} days', { n: days })
}
