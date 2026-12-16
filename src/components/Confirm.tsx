import { create } from 'zustand'
import { Button, Sheet } from './ui'
import { t } from '../lib/i18n'

interface ConfirmReq {
  title: string
  message?: string
  confirmLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}

const useConfirm = create<{ req: ConfirmReq | null }>(() => ({ req: null }))

/** In-app replacement for window.confirm (which sandboxed/embedded viewers block). */
export function ask(opts: Omit<ConfirmReq, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useConfirm.setState({ req: { ...opts, resolve } }))
}

export function ConfirmHost() {
  const req = useConfirm((s) => s.req)
  const done = (ok: boolean) => {
    req?.resolve(ok)
    useConfirm.setState({ req: null })
  }
  return (
    <Sheet
      open={!!req}
      onClose={() => done(false)}
      title={t(req?.title ?? '')}
      footer={
        <div className="flex gap-2">
          <Button size="lg" className="flex-1" onClick={() => done(false)}>{t('Cancel')}</Button>
          <Button size="lg" variant={req?.danger ? 'danger' : 'primary'} className="flex-1" onClick={() => done(true)} autoFocus>
            {t(req?.confirmLabel ?? 'Confirm')}
          </Button>
        </div>
      }
    >
      {req?.message && <p className="text-sm text-muted">{t(req.message)}</p>}
    </Sheet>
  )
}
