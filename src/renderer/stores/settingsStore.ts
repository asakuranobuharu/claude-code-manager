import { create } from 'zustand'
import { defaultSettings } from '../../shared/types'
import type { Settings } from '../../shared/types'

// Re-export types for consumers
export type { Settings }

interface SettingsStore {
  settings: Settings
  isLoading: boolean

  // Actions
  setSettings: (settings: Settings) => void
  loadSettings: () => Promise<void>
  updateSettings: (updates: Partial<Settings>) => Promise<void>
  exportSettings: () => Promise<string>
  importSettings: (data: string) => Promise<boolean>
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: defaultSettings,
  isLoading: true,

  setSettings: (settings) => set({ settings, isLoading: false }),

  loadSettings: async () => {
    set({ isLoading: true })
    try {
      const settings = await window.electronAPI.getSettings()
      set({ settings, isLoading: false })
    } catch (error) {
      console.error('Failed to load settings from main process:', error)
      set({ isLoading: false })
    }
  },

  updateSettings: async (updates) => {
    const newSettings = await window.electronAPI.updateSettings(updates)
    set({ settings: newSettings })

    // Apply theme
    if (updates.theme) {
      applyTheme(updates.theme)
    }
  },

  exportSettings: async () => {
    return window.electronAPI.exportSettings()
  },

  importSettings: async (data) => {
    const result = await window.electronAPI.importSettings(data)
    if (result) {
      await get().loadSettings()
    }
    return result
  }
}))

function applyTheme(theme: 'dark' | 'light' | 'system'): void {
  const root = document.documentElement

  if (theme === 'system') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    root.classList.toggle('dark', prefersDark)
  } else {
    root.classList.toggle('dark', theme === 'dark')
  }
}
