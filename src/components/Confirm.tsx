import { create } from 'zustand'
import { Button, Sheet } from './ui'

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
      title={req?.title ?? ''}
      footer={
        <div className="flex gap-2">
          <Button size="lg" className="flex-1" onClick={() => done(false)}>Cancel</Button>
          <Button size="lg" variant={req?.danger ? 'danger' : 'primary'} className="flex-1" onClick={() => done(true)} autoFocus>
            {req?.confirmLabel ?? 'Confirm'}
          </Button>
        </div>
      }
    >
      {req?.message && <p className="text-sm text-muted">{req.message}</p>}
    </Sheet>
  )
}
