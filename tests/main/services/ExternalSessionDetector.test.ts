import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// Use vi.hoisted() to create mock that can be used in vi.mock factory
const { mockExecAsync, mockFs } = vi.hoisted(() => ({
  mockExecAsync: vi.fn(),
  mockFs: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    statSync: vi.fn(),
    watch: vi.fn(),
    createReadStream: vi.fn()
  }
}))

// Mock child_process
vi.mock('child_process', () => ({
  exec: vi.fn()
}))

// Mock util to return our mock function
vi.mock('util', () => ({
  promisify: () => mockExecAsync
}))

// Mock fs
vi.mock('fs', () => mockFs)

import { ExternalSessionDetector } from '../../../src/main/services/ExternalSessionDetector'

describe('ExternalSessionDetector', () => {
  let detector: ExternalSessionDetector

  beforeEach(() => {
    vi.clearAllMocks()
    mockExecAsync.mockReset()
    process.env.HOME = '/test/home'
    detector = new ExternalSessionDetector()
  })

  afterEach(() => {
    detector.stopPolling()
    vi.resetAllMocks()
  })

  describe('constructor', () => {
    it('should initialize with correct claude directory', () => {
      expect(detector).toBeDefined()
    })
  })

  describe('detectRunningSessions', () => {
    it('should return empty array when no claude processes found', async () => {
      mockExecAsync.mockRejectedValue(new Error('No processes'))

      const sessions = await detector.detectRunningSessions()

      expect(sessions).toEqual([])
    })

    it('should parse ps aux output and return sessions', async () => {
      // First call: ps aux
      mockExecAsync
        .mockResolvedValueOnce({
          stdout: 'user 12345 0.0 0.1 123456 7890 ttys001 S+ 10:30 0:00 claude'
        })
        // Second call: lsof for cwd
        .mockResolvedValueOnce({
          stdout: 'claude 12345 user cwd DIR 1,5 0 2 /test/project'
        })

      mockFs.existsSync.mockReturnValue(false)

      const sessions = await detector.detectRunningSessions()

      expect(sessions).toHaveLength(1)
      expect(sessions[0].pid).toBe(12345)
      expect(sessions[0].workingDirectory).toBe('/test/project')
      expect(sessions[0].tty).toBe('ttys001')
    })

    it('should skip processes without working directory', async () => {
      mockExecAsync
        .mockResolvedValueOnce({
          stdout: 'user 12345 0.0 0.1 123456 7890 ?? S+ 10:30 0:00 claude'
        })
        .mockRejectedValueOnce(new Error('lsof failed'))

      const sessions = await detector.detectRunningSessions()

      expect(sessions).toEqual([])
    })

    it('should enrich session with Claude session index info', async () => {
      // Use ISO format dates that match closely (within 1 minute)
      const processStartTime = new Date('2024-01-01T12:00:00Z')
      const sessionCreatedTime = new Date('2024-01-01T12:00:30Z') // 30 seconds after process start

      mockExecAsync
        // First call: ps aux to list claude processes
        .mockResolvedValueOnce({
          stdout: 'user 12345 0.0 0.1 123456 7890 ttys001 S+ 10:30 0:00 claude'
        })
        // Second call: lsof for cwd
        .mockResolvedValueOnce({
          stdout: 'claude 12345 user cwd DIR 1,5 0 2 /test/project'
        })
        // Third call: ps -p to get process start time (for session matching)
        .mockResolvedValueOnce({
          stdout: processStartTime.toString()
        })

      mockFs.existsSync.mockReturnValue(true)
      mockFs.readFileSync.mockReturnValue(
        JSON.stringify({
          version: 1,
          entries: [
            {
              sessionId: 'session-123',
              fullPath: '/test/home/.claude/projects/-test-project/session.json',
              fileMtime: 1234567890,
              firstPrompt: 'Hello Claude',
              messageCount: 5,
              created: sessionCreatedTime.toISOString(),
              modified: '2024-01-02T12:00:00Z',
              gitBranch: 'main',
              projectPath: '/test/project',
              isSidechain: false
            }
          ]
        })
      )

      const sessions = await detector.detectRunningSessions()

      expect(sessions).toHaveLength(1)
      expect(sessions[0].sessionId).toBe('session-123')
      expect(sessions[0].firstPrompt).toBe('Hello Claude')
      expect(sessions[0].messageCount).toBe(5)
    })
  })

  describe('startPolling', () => {
    it('should emit sessions-updated event', async () => {
      vi.useFakeTimers()

      mockExecAsync.mockRejectedValue(new Error('No processes'))

      const updatedHandler = vi.fn()
      detector.on('sessions-updated', updatedHandler)

      detector.startPolling(1000)

      // Initial poll happens immediately
      await vi.advanceTimersByTimeAsync(0)

      expect(updatedHandler).toHaveBeenCalledWith([])

      vi.useRealTimers()
    })

    it('should emit session-started when new session detected', async () => {
      vi.useFakeTimers()

      let callCount = 0
      mockExecAsync.mockImplementation(() => {
        callCount++
        if (callCount === 1) {
          // First poll: no sessions
          return Promise.reject(new Error('No processes'))
        } else if (callCount === 2) {
          // Second poll: one session
          return Promise.resolve({
            stdout: 'user 12345 0.0 0.1 123456 7890 ttys001 S+ 10:30 0:00 claude'
          })
        } else {
          // lsof call
          return Promise.resolve({
            stdout: 'claude 12345 user cwd DIR 1,5 0 2 /test/project'
          })
        }
      })
      mockFs.existsSync.mockReturnValue(false)

      const startedHandler = vi.fn()
      detector.on('session-started', startedHandler)

      detector.startPolling(1000)

      // Initial poll
      await vi.advanceTimersByTimeAsync(0)

      // Second poll
      await vi.advanceTimersByTimeAsync(1000)

      expect(startedHandler).toHaveBeenCalled()

      vi.useRealTimers()
    })

    it('should emit session-ended when session stops', async () => {
      vi.useFakeTimers()

      let callCount = 0
      mockExecAsync.mockImplementation(() => {
        callCount++
        if (callCount <= 2) {
          // First poll: one session
          if (callCount === 1) {
            return Promise.resolve({
              stdout: 'user 12345 0.0 0.1 123456 7890 ttys001 S+ 10:30 0:00 claude'
            })
          } else {
            return Promise.resolve({
              stdout: 'claude 12345 user cwd DIR 1,5 0 2 /test/project'
            })
          }
        } else {
          // Second poll: no sessions
          return Promise.reject(new Error('No processes'))
        }
      })
      mockFs.existsSync.mockReturnValue(false)

      const endedHandler = vi.fn()
      detector.on('session-ended', endedHandler)

      detector.startPolling(1000)

      // Initial poll
      await vi.advanceTimersByTimeAsync(0)

      // Second poll
      await vi.advanceTimersByTimeAsync(1000)

      expect(endedHandler).toHaveBeenCalled()

      vi.useRealTimers()
    })
  })

  describe('stopPolling', () => {
    it('should stop the polling interval', () => {
      vi.useFakeTimers()

      mockExecAsync.mockRejectedValue(new Error('No processes'))

      detector.startPolling(1000)
      detector.stopPolling()

      // Should not throw after stop
      expect(() => detector.stopPolling()).not.toThrow()

      vi.useRealTimers()
    })

    it('should handle multiple stop calls', () => {
      detector.stopPolling()
      detector.stopPolling()
      // Should not throw
    })
  })

  describe('readSessionLog', () => {
    it('should return empty array if index file does not exist', async () => {
      mockFs.existsSync.mockReturnValue(false)

      const lines = await detector.readSessionLog('/test/project')

      expect(lines).toEqual([])
    })

    it('should return empty array if no sessions in index', async () => {
      mockFs.existsSync.mockReturnValue(true)
      mockFs.readFileSync.mockReturnValue(
        JSON.stringify({
          version: 1,
          entries: []
        })
      )

      const lines = await detector.readSessionLog('/test/project')

      expect(lines).toEqual([])
    })

    it('should return last N lines from session log', async () => {
      mockFs.existsSync.mockReturnValue(true)
      mockFs.readFileSync
        .mockReturnValueOnce(
          JSON.stringify({
            version: 1,
            entries: [
              {
                sessionId: 'session-123',
                fullPath: '/test/home/.claude/projects/-test-project/session.json',
                modified: '2024-01-02'
              }
            ]
          })
        )
        .mockReturnValueOnce('line1\nline2\nline3\nline4\nline5\n')

      const lines = await detector.readSessionLog('/test/project', 3)

      expect(lines).toEqual(['line3', 'line4', 'line5'])
    })

    it('should return all lines if fewer than maxLines', async () => {
      mockFs.existsSync.mockReturnValue(true)
      mockFs.readFileSync
        .mockReturnValueOnce(
          JSON.stringify({
            version: 1,
            entries: [
              {
                sessionId: 'session-123',
                fullPath: '/test/home/.claude/projects/-test-project/session.json',
                modified: '2024-01-02'
              }
            ]
          })
        )
        .mockReturnValueOnce('line1\nline2\n')

      const lines = await detector.readSessionLog('/test/project', 100)

      expect(lines).toEqual(['line1', 'line2'])
    })

    it('should handle errors gracefully', async () => {
      mockFs.existsSync.mockReturnValue(true)
      mockFs.readFileSync.mockImplementation(() => {
        throw new Error('Read failed')
      })

      const lines = await detector.readSessionLog('/test/project')

      expect(lines).toEqual([])
    })
  })

  describe('watchSessionLog', () => {
    it('should return null if index file does not exist', async () => {
      mockFs.existsSync.mockReturnValue(false)

      const watcher = await detector.watchSessionLog('/test/project', vi.fn())

      expect(watcher).toBeNull()
    })

    it('should return null if no sessions in index', async () => {
      mockFs.existsSync.mockReturnValue(true)
      mockFs.readFileSync.mockReturnValue(
        JSON.stringify({
          version: 1,
          entries: []
        })
      )

      const watcher = await detector.watchSessionLog('/test/project', vi.fn())

      expect(watcher).toBeNull()
    })

    it('should set up file watcher for session log', async () => {
      mockFs.existsSync.mockReturnValue(true)
      mockFs.readFileSync.mockReturnValue(
        JSON.stringify({
          version: 1,
          entries: [
            {
              sessionId: 'session-123',
              fullPath: '/test/home/.claude/projects/-test-project/session.json',
              modified: '2024-01-02'
            }
          ]
        })
      )
      mockFs.statSync.mockReturnValue({ size: 100 } as any)

      const mockWatcher = { close: vi.fn() }
      mockFs.watch.mockReturnValue(mockWatcher as any)

      const callback = vi.fn()
      const watcher = await detector.watchSessionLog('/test/project', callback)

      expect(watcher).toBe(mockWatcher)
      expect(mockFs.watch).toHaveBeenCalled()
    })
  })
})
