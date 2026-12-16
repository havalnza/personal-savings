import { create } from 'zustand'

export interface Toast {
  id: number
  message: string
  action?: { label: string; onClick: () => void }
  tone?: 'default' | 'error'
}

interface ToastState {
  toasts: Toast[]
  dismiss: (id: number) => void
}

let n = 0
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export function toast(message: string, opts: Omit<Toast, 'id' | 'message'> = {}) {
  const id = ++n
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, ...opts }] }))
  setTimeout(() => useToasts.getState().dismiss(id), opts.action ? 6000 : 3000)
}
