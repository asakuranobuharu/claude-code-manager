import * as fs from 'fs'
import * as path from 'path'
import { defaultSettings } from '../../shared/types'
import type { Settings } from '../../shared/types'

// Re-export types for consumers
export type { Settings }

export class SettingsStore {
  private settings: Settings
  private settingsPath: string

  constructor() {
    const configDir = path.join(process.env.HOME || '', '.claude-code-manager')
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true })
    }
    this.settingsPath = path.join(configDir, 'settings.json')
    this.settings = this.load()
  }

  get(): Settings {
    return { ...this.settings }
  }

  update(updates: Partial<Settings>): Settings {
    this.settings = { ...this.settings, ...updates }
    this.save()
    return this.get()
  }

  export(): string {
    return JSON.stringify(this.settings, null, 2)
  }

  import(data: string): boolean {
    try {
      const imported = JSON.parse(data)
      // Validate the imported settings
      const validatedSettings: Settings = {
        defaultModel: imported.defaultModel || defaultSettings.defaultModel,
        theme: ['dark', 'light', 'system'].includes(imported.theme)
          ? imported.theme
          : defaultSettings.theme,
        notificationsEnabled:
          typeof imported.notificationsEnabled === 'boolean'
            ? imported.notificationsEnabled
            : defaultSettings.notificationsEnabled,
        notificationSound:
          typeof imported.notificationSound === 'boolean'
            ? imported.notificationSound
            : defaultSettings.notificationSound,
        autoSaveHistory:
          typeof imported.autoSaveHistory === 'boolean'
            ? imported.autoSaveHistory
            : defaultSettings.autoSaveHistory,
        maxHistoryItems:
          typeof imported.maxHistoryItems === 'number' && imported.maxHistoryItems > 0
            ? imported.maxHistoryItems
            : defaultSettings.maxHistoryItems
      }
      this.settings = validatedSettings
      this.save()
      return true
    } catch (error) {
      console.error('Failed to import settings:', error)
      return false
    }
  }

  private load(): Settings {
    try {
      if (fs.existsSync(this.settingsPath)) {
        const data = fs.readFileSync(this.settingsPath, 'utf-8')
        const loaded = JSON.parse(data)
        return { ...defaultSettings, ...loaded }
      }
    } catch (error) {
      console.error('Failed to load settings, using defaults:', error)
    }
    return { ...defaultSettings }
  }

  private save(): void {
    try {
      fs.writeFileSync(this.settingsPath, JSON.stringify(this.settings, null, 2))
    } catch (error) {
      console.error('Failed to save settings:', error)
    }
  }
}
