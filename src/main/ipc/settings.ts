import { IpcMain } from 'electron'
import { SettingsStore } from '../services/SettingsStore'
import type { Settings } from '../../shared/types'

export function setupSettingsIPC(ipcMain: IpcMain, settingsStore: SettingsStore): void {
  ipcMain.handle('settings:get', () => {
    return settingsStore.get()
  })

  ipcMain.handle('settings:update', (_event, updates: Partial<Settings>) => {
    return settingsStore.update(updates)
  })

  ipcMain.handle('settings:export', () => {
    return settingsStore.export()
  })

  ipcMain.handle('settings:import', (_event, data: string) => {
    return settingsStore.import(data)
  })
}
