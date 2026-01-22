/**
 * Type definitions for window.electronAPI
 * Electron preload script exposes these methods to the renderer process
 */
import type { ClaudeState, SessionInfo, SessionOutput, TodoItem, Settings } from '../shared/types'

export interface ElectronAPI {
  // Session management
  createSession: (name: string, workingDirectory: string) => Promise<SessionInfo>
  startSession: (sessionId: string) => Promise<boolean>
  stopSession: (sessionId: string) => Promise<boolean>
  restartSession: (sessionId: string) => Promise<boolean>
  deleteSession: (sessionId: string) => Promise<boolean>
  getSessions: () => Promise<SessionInfo[]>
  getSession: (sessionId: string) => Promise<SessionInfo | null>
  updateSessionName: (sessionId: string, name: string) => Promise<SessionInfo | null>
  getLatestPrompt: (sessionId: string) => Promise<string | null>
  refreshLatestPrompt: (sessionId: string) => Promise<SessionInfo | null>
  sendInput: (sessionId: string, input: string) => Promise<boolean>

  // Session event listeners
  onSessionOutput: (callback: (output: SessionOutput) => void) => () => void
  onSessionStatusChange: (
    callback: (data: { sessionId: string; status: string; claudeState?: ClaudeState }) => void
  ) => () => void
  onTodoUpdate: (callback: (data: { sessionId: string; todos: TodoItem[] }) => void) => () => void

  // Settings
  getSettings: () => Promise<Settings>
  updateSettings: (settings: Partial<Settings>) => Promise<Settings>
  exportSettings: () => Promise<string>
  importSettings: (data: string) => Promise<boolean>

  // System
  showNotification: (title: string, body: string) => Promise<boolean>
  selectDirectory: () => Promise<string | null>

  // History
  getSessionHistory: (sessionId: string) => Promise<SessionOutput[]>
  searchHistory: (query: string) => Promise<SessionOutput[]>
  clearHistory: (sessionId?: string) => Promise<boolean>

  // Terminal
  launchInTerminal: (workingDirectory: string) => Promise<boolean>

  // External sessions
  getExternalSessions: () => Promise<SessionInfo[]>
  readExternalSessionLog: (sessionId: string) => Promise<string[]>
  getUnmanagedExternalSessions: () => Promise<SessionInfo[]>
  refreshExternalSessions: () => Promise<SessionInfo[]>
  adoptExternalSession: (externalSessionId: string, name?: string) => Promise<SessionInfo | null>
  onExternalSessionsUpdated: (callback: (sessions: SessionInfo[]) => void) => () => void
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

export {}
