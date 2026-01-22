import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useSettingsStore, Settings } from '../../../src/renderer/stores/settingsStore'

// Mock window.electronAPI
const mockElectronAPI = {
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  exportSettings: vi.fn(),
  importSettings: vi.fn()
}

// @ts-expect-error - Mocking window for tests
global.window = {
  electronAPI: mockElectronAPI,
  matchMedia: vi.fn(() => ({
    matches: false
  }))
}

// Mock document
// @ts-expect-error - Mocking document for tests
global.document = {
  documentElement: {
    classList: {
      toggle: vi.fn()
    }
  }
}

describe('settingsStore', () => {
  const defaultSettings: Settings = {
    defaultModel: 'claude-sonnet-4-20250514',
    theme: 'dark',
    notificationsEnabled: true,
    notificationSound: true,
    autoSaveHistory: true,
    maxHistoryItems: 10000
  }

  beforeEach(() => {
    vi.clearAllMocks()
    // Reset the store state
    useSettingsStore.setState({
      settings: defaultSettings,
      isLoading: true
    })
  })

  describe('setSettings', () => {
    it('should set settings and set isLoading to false', () => {
      const newSettings: Settings = {
        ...defaultSettings,
        theme: 'light'
      }

      useSettingsStore.getState().setSettings(newSettings)

      expect(useSettingsStore.getState().settings).toEqual(newSettings)
      expect(useSettingsStore.getState().isLoading).toBe(false)
    })
  })

  describe('loadSettings', () => {
    it('should call API and update settings', async () => {
      const apiSettings: Settings = {
        ...defaultSettings,
        theme: 'system',
        notificationsEnabled: false
      }
      mockElectronAPI.getSettings.mockResolvedValue(apiSettings)

      await useSettingsStore.getState().loadSettings()

      expect(mockElectronAPI.getSettings).toHaveBeenCalled()
      expect(useSettingsStore.getState().settings).toEqual(apiSettings)
      expect(useSettingsStore.getState().isLoading).toBe(false)
    })

    it('should set isLoading to true while loading', async () => {
      useSettingsStore.setState({ isLoading: false })
      mockElectronAPI.getSettings.mockImplementation(() => new Promise(() => {}))

      useSettingsStore.getState().loadSettings()

      expect(useSettingsStore.getState().isLoading).toBe(true)
    })

    it('should handle errors gracefully', async () => {
      mockElectronAPI.getSettings.mockRejectedValue(new Error('API Error'))

      await useSettingsStore.getState().loadSettings()

      expect(useSettingsStore.getState().isLoading).toBe(false)
    })
  })

  describe('updateSettings', () => {
    it('should call API with partial updates', async () => {
      const updatedSettings: Settings = {
        ...defaultSettings,
        theme: 'light'
      }
      mockElectronAPI.updateSettings.mockResolvedValue(updatedSettings)

      await useSettingsStore.getState().updateSettings({ theme: 'light' })

      expect(mockElectronAPI.updateSettings).toHaveBeenCalledWith({ theme: 'light' })
      expect(useSettingsStore.getState().settings.theme).toBe('light')
    })

    it('should apply theme change to document', async () => {
      const updatedSettings: Settings = {
        ...defaultSettings,
        theme: 'light'
      }
      mockElectronAPI.updateSettings.mockResolvedValue(updatedSettings)

      await useSettingsStore.getState().updateSettings({ theme: 'light' })

      expect(document.documentElement.classList.toggle).toHaveBeenCalled()
    })
  })

  describe('exportSettings', () => {
    it('should call API and return settings string', async () => {
      const exportedData = JSON.stringify(defaultSettings, null, 2)
      mockElectronAPI.exportSettings.mockResolvedValue(exportedData)

      const result = await useSettingsStore.getState().exportSettings()

      expect(mockElectronAPI.exportSettings).toHaveBeenCalled()
      expect(result).toBe(exportedData)
    })
  })

  describe('importSettings', () => {
    it('should call API and reload settings on success', async () => {
      const importData = JSON.stringify({ theme: 'light' })
      const newSettings: Settings = { ...defaultSettings, theme: 'light' }
      mockElectronAPI.importSettings.mockResolvedValue(true)
      mockElectronAPI.getSettings.mockResolvedValue(newSettings)

      const result = await useSettingsStore.getState().importSettings(importData)

      expect(mockElectronAPI.importSettings).toHaveBeenCalledWith(importData)
      expect(result).toBe(true)
      expect(mockElectronAPI.getSettings).toHaveBeenCalled()
    })

    it('should not reload settings on failure', async () => {
      mockElectronAPI.importSettings.mockResolvedValue(false)

      const result = await useSettingsStore.getState().importSettings('invalid')

      expect(result).toBe(false)
      expect(mockElectronAPI.getSettings).not.toHaveBeenCalled()
    })
  })
})
