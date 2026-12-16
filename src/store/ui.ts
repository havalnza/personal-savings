import { create } from 'zustand'
import type { Transaction, TxType } from '../lib/types'

interface UIState {
  txForm: { open: boolean; tx?: Transaction; type?: TxType; potId?: string }
  openTxForm: (opts?: { tx?: Transaction; type?: TxType; potId?: string }) => void
  closeTxForm: () => void
}

export const useUI = create<UIState>((set) => ({
  txForm: { open: false },
  openTxForm: (opts = {}) => set({ txForm: { open: true, ...opts } }),
  closeTxForm: () => set((s) => ({ txForm: { ...s.txForm, open: false } })),
}))
