import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { ICONS, ICON_KEYS, iconFor } from '../lib/icons'
import { useMoney, useSettings } from '../store/hooks'
import type { Cents } from '../lib/types'
import { t, tt } from '../lib/i18n'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(16,24,40,0.04)]', className)} {...rest}>
      {children}
    </div>
  )
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="text-[15px] font-semibold tracking-tight text-ink">{tt(children)}</h2>
      {action}
    </div>
  )
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft'
export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-accent text-white hover:brightness-110 dark:text-[#0b0d12] shadow-sm',
    secondary: 'bg-card border border-line text-ink hover:bg-elev',
    soft: 'bg-accent-soft text-accent-ink hover:brightness-95 dark:hover:brightness-125',
    ghost: 'text-muted hover:bg-elev hover:text-ink',
    danger: 'bg-bad text-white hover:brightness-110 dark:text-[#0b0d12]',
  }
  const s = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-5 text-[15px] gap-2' }[size]
  return (
    <button
      type="button"
      className={cx(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
        v[variant],
        s,
        className,
      )}
      {...rest}
    >
      {tt(children)}
    </button>
  )
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={t(label)}
      title={t(label)}
      className={cx('inline-flex size-9 cursor-pointer items-center justify-center rounded-xl text-muted transition hover:bg-elev hover:text-ink', className)}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Displays money; respects privacy mode unless `always` is set. */
export function Money({
  value,
  className,
  sign,
  compact,
  noCents,
  always,
  colored,
}: {
  value: Cents
  className?: string
  sign?: boolean
  compact?: boolean
  noCents?: boolean
  always?: boolean
  colored?: boolean
}) {
  const fmt = useMoney()
  const { hideBalance } = useSettings()
  const hidden = hideBalance && !always
  return (
    <bdi className={cx('num', colored && value > 0 && 'text-good', className)}>
      {hidden ? '••••' : fmt(value, { sign, compact, noCents })}
    </bdi>
  )
}

export function ProgressBar({ value, color, className, track = 'bg-elev', animate }: { value: number; color?: string; className?: string; track?: string; animate?: boolean }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full', track, className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', animate && 'anim-grow')} style={{ width: `${pct}%`, background: color ?? 'var(--accent)' }} />
    </div>
  )
}

export function ProgressRing({ value, size = 64, stroke = 7, color = 'var(--accent)', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--elev)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="anim-fade absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={ref}
        className={cx(
          'anim-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-card shadow-2xl sm:rounded-3xl',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg',
        )}
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
          <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-line sm:hidden absolute left-1/2 top-2 -translate-x-1/2" />
          <h3 className="text-base font-semibold tracking-tight">{tt(title)}</h3>
          <IconButton label="Close" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && <div className="pb-safe border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{t(label)}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{tt(hint)}</span>}
    </label>
  )
}

const inputCls =
  'h-11 w-full rounded-xl border border-line bg-card px-3 text-[15px] text-ink outline-none transition placeholder:text-faint focus:border-accent focus:ring-3 focus:ring-accent/15'

export function Input({ className, placeholder, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(inputCls, className)} placeholder={placeholder && t(placeholder)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(inputCls, 'appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8 rtl:bg-[left_10px_center] rtl:pr-3 rtl:pl-8', className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b90a1' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className, placeholder, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(inputCls, 'h-auto min-h-[72px] py-2.5', className)} placeholder={placeholder && t(placeholder)} {...rest} />
}

export function Segmented<T extends string>({ value, onChange, options, className, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: 'sm' | 'md' }) {
  return (
    <div className={cx('inline-flex rounded-xl bg-elev p-1', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 cursor-pointer rounded-lg font-medium whitespace-nowrap transition',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
            value === o.value ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          {tt(o.label)}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-sm font-medium">{tt(label)}</span>
        {description && <span className="block text-xs text-faint">{tt(description)}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition', checked ? 'bg-accent' : 'bg-line')}
      >
        <span className={cx('absolute start-0.5 top-0.5 size-5 rounded-full bg-white shadow transition', checked && 'translate-x-5 rtl:-translate-x-5')} />
      </button>
    </div>
  )
}

export function IconBadge({ icon, color, size = 40, className }: { icon?: string; color?: string; size?: number; className?: string }) {
  const Icon = iconFor(icon)
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-xl', className)}
      style={{ width: size, height: size, color: color ?? 'var(--muted)', background: color ? `color-mix(in srgb, ${color} 14%, transparent)` : 'var(--elev)' }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.48)} strokeWidth={1.9} />
    </span>
  )
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      {icon && <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-elev text-muted">{icon}</div>}
      <div className="font-semibold">{t(title)}</div>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{tt(children)}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function StatusPill({ level, children }: { level: 'ok' | 'warn' | 'over'; children: ReactNode }) {
  const cls = { ok: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', over: 'bg-bad-soft text-bad' }[level]
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', cls)}>{tt(children)}</span>
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{tt(title)}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{tt(subtitle)}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function IconPicker({ value, onChange, color }: { value: string; onChange: (key: string) => void; color?: string }) {
  return (
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-9">
      {ICON_KEYS.map((k) => {
        const Icon = ICONS[k].icon
        const active = value === k
        return (
          <button
            type="button"
            key={k}
            onClick={() => onChange(k)}
            title={t(ICONS[k].label)}
            aria-label={t(ICONS[k].label)}
            aria-pressed={active}
            className={cx('flex aspect-square cursor-pointer items-center justify-center rounded-lg transition hover:bg-elev', active ? 'bg-accent-soft ring-2 ring-accent' : 'text-muted')}
            style={active && color ? { color } : undefined}
          >
            <Icon size={20} strokeWidth={1.9} />
          </button>
        )
      })}
    </div>
  )
}

export function ColorPicker({ value, onChange, colors }: { value: string; onChange: (c: string) => void; colors: { light: string; name: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {colors.map((c) => (
        <button
          type="button"
          key={c.light}
          aria-label={c.name}
          title={c.name}
          onClick={() => onChange(c.light)}
          className={cx('size-8 cursor-pointer rounded-full ring-offset-2 ring-offset-card transition', value.toLowerCase() === c.light.toLowerCase() && 'ring-2 ring-ink')}
          style={{ background: c.light }}
        />
      ))}
    </div>
  )
}
