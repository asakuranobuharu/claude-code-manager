import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  useSessionStore,
  SessionInfo,
  SessionOutput
} from '../../../src/renderer/stores/sessionStore'

// Mock window.electronAPI
const mockElectronAPI = {
  getSessions: vi.fn(),
  createSession: vi.fn(),
  startSession: vi.fn(),
  stopSession: vi.fn(),
  restartSession: vi.fn(),
  deleteSession: vi.fn(),
  sendInput: vi.fn()
}

// @ts-expect-error - Mocking window for tests
global.window = {
  electronAPI: mockElectronAPI
}

describe('sessionStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset the store state
    useSessionStore.setState({
      sessions: [],
      selectedSessionId: null,
      outputs: new Map(),
      todos: new Map()
    })
  })

  describe('setSessions', () => {
    it('should set sessions array', () => {
      const sessions: SessionInfo[] = [
        {
          id: '1',
          name: 'Test',
          workingDirectory: '/test',
          status: 'stopped',
          createdAt: '2024-01-01',
          lastActiveAt: '2024-01-01'
        }
      ]

      useSessionStore.getState().setSessions(sessions)

      expect(useSessionStore.getState().sessions).toEqual(sessions)
    })
  })

  describe('addSession', () => {
    it('should add a session to the list', () => {
      const session: SessionInfo = {
        id: '1',
        name: 'Test',
        workingDirectory: '/test',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }

      useSessionStore.getState().addSession(session)

      expect(useSessionStore.getState().sessions).toHaveLength(1)
      expect(useSessionStore.getState().sessions[0]).toEqual(session)
    })
  })

  describe('updateSession', () => {
    it('should update an existing session', () => {
      const session: SessionInfo = {
        id: '1',
        name: 'Test',
        workingDirectory: '/test',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }

      useSessionStore.getState().addSession(session)
      useSessionStore.getState().updateSession('1', { status: 'running' })

      expect(useSessionStore.getState().sessions[0].status).toBe('running')
    })

    it('should not affect other sessions', () => {
      const session1: SessionInfo = {
        id: '1',
        name: 'Test 1',
        workingDirectory: '/test1',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }
      const session2: SessionInfo = {
        id: '2',
        name: 'Test 2',
        workingDirectory: '/test2',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }

      useSessionStore.getState().addSession(session1)
      useSessionStore.getState().addSession(session2)
      useSessionStore.getState().updateSession('1', { status: 'running' })

      expect(useSessionStore.getState().sessions[1].status).toBe('stopped')
    })
  })

  describe('removeSession', () => {
    it('should remove a session from the list', () => {
      const session: SessionInfo = {
        id: '1',
        name: 'Test',
        workingDirectory: '/test',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }

      useSessionStore.getState().addSession(session)
      useSessionStore.getState().removeSession('1')

      expect(useSessionStore.getState().sessions).toHaveLength(0)
    })

    it('should clear selectedSessionId if removed session was selected', () => {
      const session: SessionInfo = {
        id: '1',
        name: 'Test',
        workingDirectory: '/test',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }

      useSessionStore.getState().addSession(session)
      useSessionStore.getState().selectSession('1')
      useSessionStore.getState().removeSession('1')

      expect(useSessionStore.getState().selectedSessionId).toBe(null)
    })
  })

  describe('selectSession', () => {
    it('should set selectedSessionId', () => {
      useSessionStore.getState().selectSession('test-id')

      expect(useSessionStore.getState().selectedSessionId).toBe('test-id')
    })

    it('should allow setting to null', () => {
      useSessionStore.getState().selectSession('test-id')
      useSessionStore.getState().selectSession(null)

      expect(useSessionStore.getState().selectedSessionId).toBe(null)
    })
  })

  describe('addOutput', () => {
    it('should add output to the correct session', () => {
      const output: SessionOutput = {
        sessionId: 'session-1',
        type: 'stdout',
        data: 'test output',
        timestamp: '2024-01-01'
      }

      useSessionStore.getState().addOutput(output)

      const outputs = useSessionStore.getState().outputs.get('session-1')
      expect(outputs).toHaveLength(1)
      expect(outputs?.[0]).toEqual(output)
    })

    it('should accumulate outputs for the same session', () => {
      const output1: SessionOutput = {
        sessionId: 'session-1',
        type: 'stdout',
        data: 'output 1',
        timestamp: '2024-01-01'
      }
      const output2: SessionOutput = {
        sessionId: 'session-1',
        type: 'stdout',
        data: 'output 2',
        timestamp: '2024-01-02'
      }

      useSessionStore.getState().addOutput(output1)
      useSessionStore.getState().addOutput(output2)

      const outputs = useSessionStore.getState().outputs.get('session-1')
      expect(outputs).toHaveLength(2)
    })
  })

  describe('clearOutputs', () => {
    it('should clear outputs for a session', () => {
      const output: SessionOutput = {
        sessionId: 'session-1',
        type: 'stdout',
        data: 'test',
        timestamp: '2024-01-01'
      }

      useSessionStore.getState().addOutput(output)
      useSessionStore.getState().clearOutputs('session-1')

      const outputs = useSessionStore.getState().outputs.get('session-1')
      expect(outputs).toHaveLength(0)
    })
  })

  describe('setTodos', () => {
    it('should set todos for a session', () => {
      const todos = [
        { content: 'Task 1', status: 'pending' as const },
        { content: 'Task 2', status: 'completed' as const }
      ]

      useSessionStore.getState().setTodos('session-1', todos)

      const storedTodos = useSessionStore.getState().todos.get('session-1')
      expect(storedTodos).toEqual(todos)
    })
  })

  describe('async actions', () => {
    it('loadSessions should call API and set sessions', async () => {
      const sessions: SessionInfo[] = [
        {
          id: '1',
          name: 'Test',
          workingDirectory: '/test',
          status: 'stopped',
          createdAt: '2024-01-01',
          lastActiveAt: '2024-01-01'
        }
      ]
      mockElectronAPI.getSessions.mockResolvedValue(sessions)

      await useSessionStore.getState().loadSessions()

      expect(mockElectronAPI.getSessions).toHaveBeenCalled()
      expect(useSessionStore.getState().sessions).toEqual(sessions)
    })

    it('createSession should call API and add session', async () => {
      const newSession: SessionInfo = {
        id: 'new-1',
        name: 'New Session',
        workingDirectory: '/new',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }
      mockElectronAPI.createSession.mockResolvedValue(newSession)

      const result = await useSessionStore.getState().createSession('New Session', '/new')

      expect(mockElectronAPI.createSession).toHaveBeenCalledWith('New Session', '/new')
      expect(result).toEqual(newSession)
      expect(useSessionStore.getState().sessions).toContainEqual(newSession)
    })

    it('startSession should call API and update status', async () => {
      const session: SessionInfo = {
        id: '1',
        name: 'Test',
        workingDirectory: '/test',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }
      useSessionStore.getState().addSession(session)
      mockElectronAPI.startSession.mockResolvedValue(true)

      const result = await useSessionStore.getState().startSession('1')

      expect(mockElectronAPI.startSession).toHaveBeenCalledWith('1')
      expect(result).toBe(true)
      expect(useSessionStore.getState().sessions[0].status).toBe('running')
    })

    it('stopSession should call API and update status', async () => {
      const session: SessionInfo = {
        id: '1',
        name: 'Test',
        workingDirectory: '/test',
        status: 'running',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }
      useSessionStore.getState().addSession(session)
      mockElectronAPI.stopSession.mockResolvedValue(true)

      const result = await useSessionStore.getState().stopSession('1')

      expect(mockElectronAPI.stopSession).toHaveBeenCalledWith('1')
      expect(result).toBe(true)
      expect(useSessionStore.getState().sessions[0].status).toBe('stopped')
    })

    it('deleteSession should call API and remove session', async () => {
      const session: SessionInfo = {
        id: '1',
        name: 'Test',
        workingDirectory: '/test',
        status: 'stopped',
        createdAt: '2024-01-01',
        lastActiveAt: '2024-01-01'
      }
      useSessionStore.getState().addSession(session)
      mockElectronAPI.deleteSession.mockResolvedValue(true)

      const result = await useSessionStore.getState().deleteSession('1')

      expect(mockElectronAPI.deleteSession).toHaveBeenCalledWith('1')
      expect(result).toBe(true)
      expect(useSessionStore.getState().sessions).toHaveLength(0)
    })

    it('sendInput should call API', async () => {
      mockElectronAPI.sendInput.mockResolvedValue(true)

      const result = await useSessionStore.getState().sendInput('1', 'test input')

      expect(mockElectronAPI.sendInput).toHaveBeenCalledWith('1', 'test input')
      expect(result).toBe(true)
    })
  })
})
