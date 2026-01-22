import { contextBridge, ipcRenderer } from 'electron'
import type { ClaudeState, SessionInfo, SessionOutput, TodoItem, Settings } from '../shared/types'

// Re-export types for consumers
export type { ClaudeState, SessionInfo, SessionOutput, TodoItem, Settings }

// Expose protected methods that allow the renderer process to use
// ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Session management
  createSession: (name: string, workingDirectory: string) =>
    ipcRenderer.invoke('session:create', { name, workingDirectory }),

  startSession: (sessionId: string) => ipcRenderer.invoke('session:start', sessionId),

  stopSession: (sessionId: string) => ipcRenderer.invoke('session:stop', sessionId),

  restartSession: (sessionId: string) => ipcRenderer.invoke('session:restart', sessionId),

  deleteSession: (sessionId: string) => ipcRenderer.invoke('session:delete', sessionId),

  getSessions: () => ipcRenderer.invoke('session:getAll'),

  getSession: (sessionId: string) => ipcRenderer.invoke('session:get', sessionId),

  updateSessionName: (sessionId: string, name: string) =>
    ipcRenderer.invoke('session:updateName', { sessionId, name }),

  getLatestPrompt: (sessionId: string) => ipcRenderer.invoke('session:getLatestPrompt', sessionId),

  refreshLatestPrompt: (sessionId: string) =>
    ipcRenderer.invoke('session:refreshLatestPrompt', sessionId),

  sendInput: (sessionId: string, input: string) =>
    ipcRenderer.invoke('session:input', { sessionId, input }),

  // Session output listeners
  onSessionOutput: (callback: (output: SessionOutput) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, output: SessionOutput) => callback(output)
    ipcRenderer.on('session:output', handler)
    return () => ipcRenderer.removeListener('session:output', handler)
  },

  onSessionStatusChange: (
    callback: (data: { sessionId: string; status: string; claudeState?: ClaudeState }) => void
  ) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      data: { sessionId: string; status: string; claudeState?: ClaudeState }
    ) => callback(data)
    ipcRenderer.on('session:status-change', handler)
    return () => ipcRenderer.removeListener('session:status-change', handler)
  },

  onTodoUpdate: (callback: (data: { sessionId: string; todos: TodoItem[] }) => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      data: { sessionId: string; todos: TodoItem[] }
    ) => callback(data)
    ipcRenderer.on('session:todo-update', handler)
    return () => ipcRenderer.removeListener('session:todo-update', handler)
  },

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),

  updateSettings: (settings: Partial<Settings>) => ipcRenderer.invoke('settings:update', settings),

  exportSettings: () => ipcRenderer.invoke('settings:export'),

  importSettings: (data: string) => ipcRenderer.invoke('settings:import', data),

  // System
  showNotification: (title: string, body: string) =>
    ipcRenderer.invoke('show-notification', { title, body }),

  selectDirectory: () => ipcRenderer.invoke('select-directory'),

  // History
  getSessionHistory: (sessionId: string) => ipcRenderer.invoke('history:get', sessionId),

  searchHistory: (query: string) => ipcRenderer.invoke('history:search', query),

  clearHistory: (sessionId?: string) => ipcRenderer.invoke('history:clear', sessionId),

  // Launch in terminal
  launchInTerminal: (workingDirectory: string) =>
    ipcRenderer.invoke('session:launchInTerminal', workingDirectory),

  // External sessions
  getExternalSessions: () => ipcRenderer.invoke('external-sessions:getAll'),

  readExternalSessionLog: (sessionId: string) =>
    ipcRenderer.invoke('external-sessions:readLog', sessionId),

  getUnmanagedExternalSessions: () => ipcRenderer.invoke('external-sessions:getUnmanaged'),

  refreshExternalSessions: () => ipcRenderer.invoke('external-sessions:refresh'),

  adoptExternalSession: (externalSessionId: string, name?: string) =>
    ipcRenderer.invoke('session:adoptExternal', { externalSessionId, name }),

  onExternalSessionsUpdated: (callback: (sessions: SessionInfo[]) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, sessions: SessionInfo[]) =>
      callback(sessions)
    ipcRenderer.on('external-sessions:updated', handler)
    return () => ipcRenderer.removeListener('external-sessions:updated', handler)
  }
})

// Type definitions are in src/renderer/window.d.ts
