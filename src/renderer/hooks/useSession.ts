import { useEffect } from 'react'
import { useSessionStore, SessionOutput, TodoItem, ClaudeState } from '../stores/sessionStore'

export function useSession() {
  const {
    sessions,
    selectedSessionId,
    outputs,
    todos,
    loadSessions,
    createSession,
    startSession,
    stopSession,
    restartSession,
    deleteSession,
    selectSession,
    addOutput,
    setTodos,
    updateSession,
    sendInput,
    adoptExternalSession
  } = useSessionStore()

  // Load sessions on mount
  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  // Setup IPC listeners
  useEffect(() => {
    const unsubOutput = window.electronAPI.onSessionOutput((output: SessionOutput) => {
      addOutput(output)
    })

    const unsubStatus = window.electronAPI.onSessionStatusChange(
      (data: { sessionId: string; status: string; claudeState?: ClaudeState }) => {
        updateSession(data.sessionId, {
          status: data.status as 'stopped' | 'running' | 'error',
          ...(data.claudeState && { claudeState: data.claudeState })
        })
      }
    )

    const unsubTodo = window.electronAPI.onTodoUpdate(
      (data: { sessionId: string; todos: TodoItem[] }) => {
        setTodos(data.sessionId, data.todos)
      }
    )

    // Listen for external session updates - this will trigger a reload
    const unsubExternal = window.electronAPI.onExternalSessionsUpdated(() => {
      loadSessions()
    })

    return () => {
      unsubOutput()
      unsubStatus()
      unsubTodo()
      unsubExternal()
    }
  }, [addOutput, updateSession, setTodos, loadSessions])

  const selectedSession = sessions.find((s) => s.id === selectedSessionId)
  const selectedOutputs = selectedSessionId ? outputs.get(selectedSessionId) || [] : []
  const selectedTodos = selectedSessionId ? todos.get(selectedSessionId) || [] : []

  return {
    sessions,
    selectedSession,
    selectedSessionId,
    selectedOutputs,
    selectedTodos,
    createSession,
    startSession,
    stopSession,
    restartSession,
    deleteSession,
    selectSession,
    sendInput,
    adoptExternalSession
  }
}
