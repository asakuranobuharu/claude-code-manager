import { create } from 'zustand'
import type { ClaudeState, SessionInfo, SessionOutput, TodoItem } from '../../shared/types'

// Re-export types for consumers
export type { ClaudeState, SessionInfo, SessionOutput, TodoItem }

interface SessionStore {
  sessions: SessionInfo[]
  selectedSessionId: string | null
  outputs: Map<string, SessionOutput[]>
  todos: Map<string, TodoItem[]>

  // Actions
  setSessions: (sessions: SessionInfo[]) => void
  addSession: (session: SessionInfo) => void
  updateSession: (sessionId: string, updates: Partial<SessionInfo>) => void
  removeSession: (sessionId: string) => void
  selectSession: (sessionId: string | null) => void
  addOutput: (output: SessionOutput) => void
  clearOutputs: (sessionId: string) => void
  setTodos: (sessionId: string, todos: TodoItem[]) => void
  loadSessions: () => Promise<void>
  createSession: (name: string, workingDirectory: string) => Promise<SessionInfo>
  startSession: (sessionId: string) => Promise<boolean>
  stopSession: (sessionId: string) => Promise<boolean>
  restartSession: (sessionId: string) => Promise<boolean>
  deleteSession: (sessionId: string) => Promise<boolean>
  sendInput: (sessionId: string, input: string) => Promise<boolean>
  adoptExternalSession: (externalSessionId: string, name?: string) => Promise<SessionInfo | null>
}

export const useSessionStore = create<SessionStore>((set, get) => ({
  sessions: [],
  selectedSessionId: null,
  outputs: new Map(),
  todos: new Map(),

  setSessions: (sessions) => set({ sessions }),

  addSession: (session) =>
    set((state) => ({
      sessions: [...state.sessions, session]
    })),

  updateSession: (sessionId, updates) =>
    set((state) => ({
      sessions: state.sessions.map((s) => (s.id === sessionId ? { ...s, ...updates } : s))
    })),

  removeSession: (sessionId) =>
    set((state) => ({
      sessions: state.sessions.filter((s) => s.id !== sessionId),
      selectedSessionId: state.selectedSessionId === sessionId ? null : state.selectedSessionId
    })),

  selectSession: (sessionId) => set({ selectedSessionId: sessionId }),

  addOutput: (output) =>
    set((state) => {
      const outputs = new Map(state.outputs)
      const sessionOutputs = outputs.get(output.sessionId) || []
      outputs.set(output.sessionId, [...sessionOutputs, output])
      return { outputs }
    }),

  clearOutputs: (sessionId) =>
    set((state) => {
      const outputs = new Map(state.outputs)
      outputs.set(sessionId, [])
      return { outputs }
    }),

  setTodos: (sessionId, todos) =>
    set((state) => {
      const todosMap = new Map(state.todos)
      todosMap.set(sessionId, todos)
      return { todos: todosMap }
    }),

  loadSessions: async () => {
    const sessions = await window.electronAPI.getSessions()
    set({ sessions })
  },

  createSession: async (name, workingDirectory) => {
    const session = await window.electronAPI.createSession(name, workingDirectory)
    get().addSession(session)
    return session
  },

  startSession: async (sessionId) => {
    const result = await window.electronAPI.startSession(sessionId)
    if (result) {
      get().updateSession(sessionId, { status: 'running', claudeState: 'idle' })
    }
    return result
  },

  stopSession: async (sessionId) => {
    const result = await window.electronAPI.stopSession(sessionId)
    if (result) {
      get().updateSession(sessionId, { status: 'stopped', claudeState: 'stopped' })
    }
    return result
  },

  restartSession: async (sessionId) => {
    const result = await window.electronAPI.restartSession(sessionId)
    return result
  },

  deleteSession: async (sessionId) => {
    const result = await window.electronAPI.deleteSession(sessionId)
    if (result) {
      get().removeSession(sessionId)
    }
    return result
  },

  sendInput: async (sessionId, input) => {
    return window.electronAPI.sendInput(sessionId, input)
  },

  adoptExternalSession: async (externalSessionId, name) => {
    const session = await window.electronAPI.adoptExternalSession(externalSessionId, name)
    if (session) {
      get().addSession(session)
    }
    return session
  }
}))
