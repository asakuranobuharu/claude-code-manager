import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

// Mock window.electronAPI - must be defined before importing any hooks/stores
const mockElectronAPI = {
  getSessions: vi.fn(),
  createSession: vi.fn(),
  startSession: vi.fn(),
  stopSession: vi.fn(),
  restartSession: vi.fn(),
  deleteSession: vi.fn(),
  sendInput: vi.fn(),
  adoptExternalSession: vi.fn(),
  onSessionOutput: vi.fn(() => vi.fn()),
  onSessionStatusChange: vi.fn(() => vi.fn()),
  onTodoUpdate: vi.fn(() => vi.fn()),
  onExternalSessionsUpdated: vi.fn(() => vi.fn())
}

Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true,
  configurable: true
})

import { useSession } from '../../../src/renderer/hooks/useSession'
import {
  useSessionStore,
  SessionInfo,
  SessionOutput,
  TodoItem
} from '../../../src/renderer/stores/sessionStore'

describe('useSession', () => {
  const mockSession: SessionInfo = {
    id: 'session-1',
    name: 'Test Session',
    workingDirectory: '/test/project',
    status: 'stopped',
    createdAt: '2024-01-01',
    lastActiveAt: '2024-01-01'
  }

  beforeEach(() => {
    vi.clearAllMocks()

    // Reset the store state
    useSessionStore.setState({
      sessions: [],
      selectedSessionId: null,
      outputs: new Map(),
      todos: new Map()
    })

    // Setup default mock returns
    mockElectronAPI.getSessions.mockResolvedValue([])
  })

  describe('initial load', () => {
    it('should load sessions on mount', async () => {
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      const { result } = renderHook(() => useSession())

      await waitFor(() => {
        expect(result.current.sessions).toHaveLength(1)
      })

      expect(mockElectronAPI.getSessions).toHaveBeenCalled()
    })

    it('should setup IPC listeners on mount', () => {
      renderHook(() => useSession())

      expect(mockElectronAPI.onSessionOutput).toHaveBeenCalled()
      expect(mockElectronAPI.onSessionStatusChange).toHaveBeenCalled()
      expect(mockElectronAPI.onTodoUpdate).toHaveBeenCalled()
      expect(mockElectronAPI.onExternalSessionsUpdated).toHaveBeenCalled()
    })

    it('should cleanup listeners on unmount', () => {
      const unsubOutput = vi.fn()
      const unsubStatus = vi.fn()
      const unsubTodo = vi.fn()
      const unsubExternal = vi.fn()

      mockElectronAPI.onSessionOutput.mockReturnValue(unsubOutput)
      mockElectronAPI.onSessionStatusChange.mockReturnValue(unsubStatus)
      mockElectronAPI.onTodoUpdate.mockReturnValue(unsubTodo)
      mockElectronAPI.onExternalSessionsUpdated.mockReturnValue(unsubExternal)

      const { unmount } = renderHook(() => useSession())
      unmount()

      expect(unsubOutput).toHaveBeenCalled()
      expect(unsubStatus).toHaveBeenCalled()
      expect(unsubTodo).toHaveBeenCalled()
      expect(unsubExternal).toHaveBeenCalled()
    })
  })

  describe('session selection', () => {
    it('should return selected session', async () => {
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      const { result } = renderHook(() => useSession())

      await waitFor(() => {
        expect(result.current.sessions).toHaveLength(1)
      })

      act(() => {
        result.current.selectSession('session-1')
      })

      expect(result.current.selectedSession).toEqual(mockSession)
      expect(result.current.selectedSessionId).toBe('session-1')
    })

    it('should return undefined when no session selected', () => {
      const { result } = renderHook(() => useSession())

      expect(result.current.selectedSession).toBeUndefined()
    })
  })

  describe('outputs', () => {
    it('should return outputs for selected session', async () => {
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      const { result } = renderHook(() => useSession())

      await waitFor(() => {
        expect(result.current.sessions).toHaveLength(1)
      })

      // Add output to store
      const output: SessionOutput = {
        sessionId: 'session-1',
        type: 'stdout',
        data: 'test output',
        timestamp: '2024-01-01'
      }

      act(() => {
        useSessionStore.getState().addOutput(output)
        result.current.selectSession('session-1')
      })

      expect(result.current.selectedOutputs).toContainEqual(output)
    })

    it('should return empty array when no session selected', () => {
      const { result } = renderHook(() => useSession())

      expect(result.current.selectedOutputs).toEqual([])
    })
  })

  describe('todos', () => {
    it('should return todos for selected session', async () => {
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      const { result } = renderHook(() => useSession())

      await waitFor(() => {
        expect(result.current.sessions).toHaveLength(1)
      })

      const todos: TodoItem[] = [
        { content: 'Task 1', status: 'pending' },
        { content: 'Task 2', status: 'completed' }
      ]

      act(() => {
        useSessionStore.getState().setTodos('session-1', todos)
        result.current.selectSession('session-1')
      })

      expect(result.current.selectedTodos).toEqual(todos)
    })

    it('should return empty array when no session selected', () => {
      const { result } = renderHook(() => useSession())

      expect(result.current.selectedTodos).toEqual([])
    })
  })

  describe('actions', () => {
    it('should create session', async () => {
      const newSession = { ...mockSession, id: 'new-session' }
      mockElectronAPI.createSession.mockResolvedValue(newSession)

      const { result } = renderHook(() => useSession())

      let createdSession: SessionInfo | undefined
      await act(async () => {
        createdSession = await result.current.createSession('New Session', '/new/path')
      })

      expect(mockElectronAPI.createSession).toHaveBeenCalledWith('New Session', '/new/path')
      expect(createdSession).toEqual(newSession)
    })

    it('should start session', async () => {
      mockElectronAPI.startSession.mockResolvedValue(true)

      const { result } = renderHook(() => useSession())

      let success: boolean | undefined
      await act(async () => {
        success = await result.current.startSession('session-1')
      })

      expect(mockElectronAPI.startSession).toHaveBeenCalledWith('session-1')
      expect(success).toBe(true)
    })

    it('should stop session', async () => {
      mockElectronAPI.stopSession.mockResolvedValue(true)

      const { result } = renderHook(() => useSession())

      let success: boolean | undefined
      await act(async () => {
        success = await result.current.stopSession('session-1')
      })

      expect(mockElectronAPI.stopSession).toHaveBeenCalledWith('session-1')
      expect(success).toBe(true)
    })

    it('should restart session', async () => {
      mockElectronAPI.restartSession.mockResolvedValue(true)

      const { result } = renderHook(() => useSession())

      let success: boolean | undefined
      await act(async () => {
        success = await result.current.restartSession('session-1')
      })

      expect(mockElectronAPI.restartSession).toHaveBeenCalledWith('session-1')
      expect(success).toBe(true)
    })

    it('should delete session', async () => {
      mockElectronAPI.deleteSession.mockResolvedValue(true)

      const { result } = renderHook(() => useSession())

      let success: boolean | undefined
      await act(async () => {
        success = await result.current.deleteSession('session-1')
      })

      expect(mockElectronAPI.deleteSession).toHaveBeenCalledWith('session-1')
      expect(success).toBe(true)
    })

    it('should send input', async () => {
      mockElectronAPI.sendInput.mockResolvedValue(true)

      const { result } = renderHook(() => useSession())

      let success: boolean | undefined
      await act(async () => {
        success = await result.current.sendInput('session-1', 'test input')
      })

      expect(mockElectronAPI.sendInput).toHaveBeenCalledWith('session-1', 'test input')
      expect(success).toBe(true)
    })

    it('should adopt external session', async () => {
      mockElectronAPI.adoptExternalSession.mockResolvedValue({ ...mockSession, id: 'adopted' })

      const { result } = renderHook(() => useSession())

      await act(async () => {
        await result.current.adoptExternalSession('ext-session-1', 'Adopted Session')
      })

      expect(mockElectronAPI.adoptExternalSession).toHaveBeenCalledWith(
        'ext-session-1',
        'Adopted Session'
      )
    })
  })

  describe('IPC event handling', () => {
    it('should handle session output event', async () => {
      let outputCallback: (output: SessionOutput) => void = () => {}
      mockElectronAPI.onSessionOutput.mockImplementation((cb) => {
        outputCallback = cb
        return vi.fn()
      })
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      const { result } = renderHook(() => useSession())

      await waitFor(() => {
        expect(result.current.sessions).toHaveLength(1)
      })

      act(() => {
        result.current.selectSession('session-1')
      })

      const output: SessionOutput = {
        sessionId: 'session-1',
        type: 'stdout',
        data: 'test output',
        timestamp: '2024-01-01'
      }

      act(() => {
        outputCallback(output)
      })

      expect(result.current.selectedOutputs).toContainEqual(output)
    })

    it('should handle status change event', async () => {
      let statusCallback: (data: { sessionId: string; status: string }) => void = () => {}
      mockElectronAPI.onSessionStatusChange.mockImplementation((cb) => {
        statusCallback = cb
        return vi.fn()
      })
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      const { result } = renderHook(() => useSession())

      await waitFor(() => {
        expect(result.current.sessions).toHaveLength(1)
      })

      act(() => {
        statusCallback({ sessionId: 'session-1', status: 'running' })
      })

      const updatedSession = result.current.sessions.find((s) => s.id === 'session-1')
      expect(updatedSession?.status).toBe('running')
    })

    it('should handle todo update event', async () => {
      let todoCallback: (data: { sessionId: string; todos: TodoItem[] }) => void = () => {}
      mockElectronAPI.onTodoUpdate.mockImplementation((cb) => {
        todoCallback = cb
        return vi.fn()
      })
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      const { result } = renderHook(() => useSession())

      await waitFor(() => {
        expect(result.current.sessions).toHaveLength(1)
      })

      act(() => {
        result.current.selectSession('session-1')
      })

      const todos: TodoItem[] = [{ content: 'New Task', status: 'in_progress' }]

      act(() => {
        todoCallback({ sessionId: 'session-1', todos })
      })

      expect(result.current.selectedTodos).toEqual(todos)
    })
  })
})
