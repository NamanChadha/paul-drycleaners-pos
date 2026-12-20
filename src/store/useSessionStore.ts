import { create } from 'zustand'

import type { UserRole } from '../types/models'

interface SessionState {
  role: UserRole | null
  username: string | null
  loginLocal: (role: UserRole, username: string) => void
  logoutLocal: () => void
}

export const useSessionStore = create<SessionState>((set) => ({
  role: null,
  username: null,
  loginLocal: (role, username) => set({ role, username }),
  logoutLocal: () => window.location.reload(),
}))
