import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as fs from 'fs'
import * as path from 'path'

// Mock fs module
vi.mock('fs', () => ({
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn()
}))

// Import after mocking
import { SettingsStore, Settings } from '../../../src/main/services/SettingsStore'

describe('SettingsStore', () => {
  const mockFs = vi.mocked(fs)
  const testConfigDir = '/test/home/.claude-code-manager'
  const _testSettingsPath = path.join(testConfigDir, 'settings.json')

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
    process.env.HOME = '/test/home'
    mockFs.existsSync.mockReturnValue(false)
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('constructor', () => {
    it('should create config directory if it does not exist', () => {
      mockFs.existsSync.mockReturnValue(false)

      new SettingsStore()

      expect(mockFs.mkdirSync).toHaveBeenCalledWith(testConfigDir, { recursive: true })
    })

    it('should not create config directory if it already exists', () => {
      mockFs.existsSync.mockReturnValueOnce(true) // For config dir check
      mockFs.existsSync.mockReturnValueOnce(false) // For settings file check

      new SettingsStore()

      expect(mockFs.mkdirSync).not.toHaveBeenCalled()
    })

    it('should load existing settings from file', () => {
      const existingSettings = { ...defaultSettings, theme: 'light' as const }
      mockFs.existsSync.mockReturnValueOnce(true) // config dir exists
      mockFs.existsSync.mockReturnValueOnce(true) // settings file exists
      mockFs.readFileSync.mockReturnValue(JSON.stringify(existingSettings))

      const store = new SettingsStore()
      const settings = store.get()

      expect(settings.theme).toBe('light')
    })

    it('should use default settings when file does not exist', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const settings = store.get()

      expect(settings).toEqual(defaultSettings)
    })

    it('should use default settings when file is corrupted', () => {
      mockFs.existsSync.mockReturnValueOnce(true)
      mockFs.existsSync.mockReturnValueOnce(true)
      mockFs.readFileSync.mockReturnValue('invalid json')

      const store = new SettingsStore()
      const settings = store.get()

      expect(settings).toEqual(defaultSettings)
    })
  })

  describe('get', () => {
    it('should return a copy of settings', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const settings1 = store.get()
      const settings2 = store.get()

      expect(settings1).toEqual(settings2)
      expect(settings1).not.toBe(settings2) // Different object references
    })
  })

  describe('update', () => {
    it('should update partial settings', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const updated = store.update({ theme: 'light' })

      expect(updated.theme).toBe('light')
      expect(updated.defaultModel).toBe(defaultSettings.defaultModel)
    })

    it('should persist settings to file', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      store.update({ notificationsEnabled: false })

      expect(mockFs.writeFileSync).toHaveBeenCalled()
      const writtenData = JSON.parse(mockFs.writeFileSync.mock.calls[0][1] as string)
      expect(writtenData.notificationsEnabled).toBe(false)
    })

    it('should update multiple settings at once', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const updated = store.update({
        theme: 'system',
        maxHistoryItems: 5000,
        notificationSound: false
      })

      expect(updated.theme).toBe('system')
      expect(updated.maxHistoryItems).toBe(5000)
      expect(updated.notificationSound).toBe(false)
    })
  })

  describe('export', () => {
    it('should return JSON string of current settings', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const exported = store.export()
      const parsed = JSON.parse(exported)

      expect(parsed).toEqual(defaultSettings)
    })

    it('should export updated settings', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      store.update({ theme: 'light' })
      const exported = store.export()
      const parsed = JSON.parse(exported)

      expect(parsed.theme).toBe('light')
    })
  })

  describe('import', () => {
    it('should import valid settings', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const importData = JSON.stringify({
        defaultModel: 'claude-opus-4-20250514',
        theme: 'light',
        notificationsEnabled: false,
        notificationSound: false,
        autoSaveHistory: false,
        maxHistoryItems: 5000
      })

      const result = store.import(importData)
      const settings = store.get()

      expect(result).toBe(true)
      expect(settings.defaultModel).toBe('claude-opus-4-20250514')
      expect(settings.theme).toBe('light')
      expect(settings.maxHistoryItems).toBe(5000)
    })

    it('should return false for invalid JSON', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const result = store.import('invalid json')

      expect(result).toBe(false)
    })

    it('should use defaults for invalid values', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      const importData = JSON.stringify({
        theme: 'invalid-theme',
        notificationsEnabled: 'not-a-boolean',
        maxHistoryItems: -100
      })

      const result = store.import(importData)
      const settings = store.get()

      expect(result).toBe(true)
      expect(settings.theme).toBe('dark') // Default
      expect(settings.notificationsEnabled).toBe(true) // Default
      expect(settings.maxHistoryItems).toBe(10000) // Default
    })

    it('should validate theme values', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()

      // Valid themes
      for (const theme of ['dark', 'light', 'system']) {
        store.import(JSON.stringify({ theme }))
        expect(store.get().theme).toBe(theme)
      }
    })

    it('should persist imported settings', () => {
      mockFs.existsSync.mockReturnValue(false)

      const store = new SettingsStore()
      store.import(JSON.stringify({ theme: 'light' }))

      expect(mockFs.writeFileSync).toHaveBeenCalled()
    })
  })
})
