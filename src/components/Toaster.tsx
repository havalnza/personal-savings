import { useToasts } from '../store/toast'
import { cx } from './ui'
import { t as tr } from '../lib/i18n'

export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            'anim-pop pointer-events-auto flex min-h-11 w-full max-w-sm items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-sm shadow-xl',
            t.tone === 'error' ? 'bg-bad text-white' : 'bg-[#1b1e27] text-white dark:bg-[#eef0f6] dark:text-[#12141c]',
          )}
        >
          <span>{tr(t.message)}</span>
          {t.action && (
            <button
              className="cursor-pointer rounded-lg px-2 py-1 font-semibold text-[#a9a4ff] hover:bg-white/10 dark:text-[#4f46e5] dark:hover:bg-black/5"
              onClick={() => {
                t.action!.onClick()
                dismiss(t.id)
              }}
            >
              {tr(t.action.label)}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
