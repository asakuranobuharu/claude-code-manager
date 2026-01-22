import { IpcMain } from 'electron'
import { SessionManager } from '../services/SessionManager'

export function setupSessionIPC(ipcMain: IpcMain, sessionManager: SessionManager): void {
  // Session CRUD operations
  ipcMain.handle('session:create', (_event, { name, workingDirectory }) => {
    return sessionManager.createSession(name, workingDirectory)
  })

  ipcMain.handle('session:start', (_event, sessionId: string) => {
    return sessionManager.startSession(sessionId)
  })

  ipcMain.handle('session:stop', (_event, sessionId: string) => {
    return sessionManager.stopSession(sessionId)
  })

  ipcMain.handle('session:restart', (_event, sessionId: string) => {
    return sessionManager.restartSession(sessionId)
  })

  ipcMain.handle('session:delete', (_event, sessionId: string) => {
    return sessionManager.deleteSession(sessionId)
  })

  ipcMain.handle('session:getAll', () => {
    return sessionManager.getAllSessions()
  })

  ipcMain.handle('session:get', (_event, sessionId: string) => {
    return sessionManager.getSession(sessionId)
  })

  ipcMain.handle('session:updateName', (_event, { sessionId, name }) => {
    return sessionManager.updateSessionName(sessionId, name)
  })

  ipcMain.handle('session:getLatestPrompt', (_event, sessionId: string) => {
    return sessionManager.getLatestPrompt(sessionId)
  })

  ipcMain.handle('session:refreshLatestPrompt', (_event, sessionId: string) => {
    return sessionManager.refreshLatestPrompt(sessionId)
  })

  ipcMain.handle('session:input', (_event, { sessionId, input }) => {
    return sessionManager.sendInput(sessionId, input)
  })

  // History operations
  ipcMain.handle('history:get', (_event, sessionId: string) => {
    return sessionManager.getSessionHistory(sessionId)
  })

  ipcMain.handle('history:search', (_event, query: string) => {
    return sessionManager.searchHistory(query)
  })

  ipcMain.handle('history:clear', (_event, sessionId?: string) => {
    return sessionManager.clearHistory(sessionId)
  })

  // Terminal launch
  ipcMain.handle('session:launchInTerminal', (_event, workingDirectory: string) => {
    return sessionManager.launchInTerminal(workingDirectory)
  })

  // External session operations
  ipcMain.handle('external-sessions:getAll', () => {
    return sessionManager.getExternalSessions()
  })

  ipcMain.handle('external-sessions:readLog', (_event, sessionId: string) => {
    return sessionManager.readExternalSessionLog(sessionId)
  })

  ipcMain.handle('external-sessions:getUnmanaged', () => {
    return sessionManager.getUnmanagedExternalSessions()
  })

  ipcMain.handle('external-sessions:refresh', async () => {
    return sessionManager.refreshExternalSessions()
  })

  ipcMain.handle('session:adoptExternal', (_event, { externalSessionId, name }) => {
    return sessionManager.adoptExternalSession(externalSessionId, name)
  })
}
