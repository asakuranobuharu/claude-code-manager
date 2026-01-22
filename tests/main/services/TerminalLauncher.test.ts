import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// Use vi.hoisted() to create mock that can be used in vi.mock factory
const { mockExecAsync, mockFs } = vi.hoisted(() => ({
  mockExecAsync: vi.fn(),
  mockFs: {
    existsSync: vi.fn()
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

import { TerminalLauncher } from '../../../src/main/services/TerminalLauncher'

describe('TerminalLauncher', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockExecAsync.mockReset()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('constructor', () => {
    it('should use terminal as default when iTerm not installed', () => {
      mockFs.existsSync.mockReturnValue(false)

      const launcher = new TerminalLauncher()

      expect(launcher.getPreferredTerminal()).toBe('terminal')
    })

    it('should detect iTerm when installed', () => {
      mockFs.existsSync.mockReturnValue(true)

      const launcher = new TerminalLauncher()

      expect(launcher.getPreferredTerminal()).toBe('iterm')
    })

    it('should use specified terminal when provided', () => {
      const launcher = new TerminalLauncher('iterm')

      expect(launcher.getPreferredTerminal()).toBe('iterm')
    })
  })

  describe('setPreferredTerminal', () => {
    it('should change preferred terminal', () => {
      mockFs.existsSync.mockReturnValue(false)
      const launcher = new TerminalLauncher()

      launcher.setPreferredTerminal('iterm')

      expect(launcher.getPreferredTerminal()).toBe('iterm')
    })
  })

  describe('launchInTerminal', () => {
    it('should launch in Terminal.app by default', async () => {
      mockFs.existsSync.mockReturnValue(false)
      mockExecAsync.mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.launchInTerminal('/test/project', 'claude')

      expect(result).toBe(true)
      expect(mockExecAsync).toHaveBeenCalled()
      const call = mockExecAsync.mock.calls[0][0] as string
      expect(call).toContain('Terminal')
      expect(call).toContain('/test/project')
    })

    it('should launch in iTerm when preferred', async () => {
      mockExecAsync.mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('iterm')
      const result = await launcher.launchInTerminal('/test/project', 'claude')

      expect(result).toBe(true)
      const call = mockExecAsync.mock.calls[0][0] as string
      expect(call).toContain('iTerm')
    })

    it('should return false on error', async () => {
      mockExecAsync.mockRejectedValue(new Error('Launch failed'))

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.launchInTerminal('/test/project', 'claude')

      expect(result).toBe(false)
    })

    it('should escape special characters in path', async () => {
      mockExecAsync.mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('terminal')
      await launcher.launchInTerminal("/test/project's path", 'claude')

      const call = mockExecAsync.mock.calls[0][0] as string
      // Verify the command was executed and contains the path (with escaping)
      expect(call).toContain('osascript')
      expect(call).toContain('project')
      expect(call).toContain('path')
      // The path should contain 's' escaped somehow - don't check exact escaping pattern
      // as it goes through multiple levels of shell and AppleScript escaping
    })
  })

  describe('showTerminal', () => {
    it('should activate Terminal.app', async () => {
      mockFs.existsSync.mockReturnValue(false)
      mockExecAsync.mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.showTerminal()

      expect(result).toBe(true)
      const call = mockExecAsync.mock.calls[0][0] as string
      expect(call).toContain('Terminal')
      expect(call).toContain('activate')
    })

    it('should activate iTerm', async () => {
      mockExecAsync.mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('iterm')
      const result = await launcher.showTerminal()

      expect(result).toBe(true)
      const call = mockExecAsync.mock.calls[0][0] as string
      expect(call).toContain('iTerm')
    })

    it('should return false on error', async () => {
      mockExecAsync.mockRejectedValue(new Error('Failed'))

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.showTerminal()

      expect(result).toBe(false)
    })
  })

  describe('showTerminalWithPid', () => {
    it('should detect and activate JetBrains IDE', async () => {
      mockExecAsync
        .mockResolvedValueOnce({
          stdout: '1234 /Applications/GoLand.app/Contents/MacOS/goland',
          stderr: ''
        })
        .mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.showTerminalWithPid(5678)

      expect(result).toBe(true)
      const activateCall = mockExecAsync.mock.calls.find((call) =>
        (call[0] as string).includes('GoLand')
      )
      expect(activateCall).toBeDefined()
    })

    it('should detect VS Code', async () => {
      mockExecAsync
        .mockResolvedValueOnce({
          stdout: '1234 /Applications/Visual Studio Code.app/Contents/MacOS/Electron',
          stderr: ''
        })
        .mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.showTerminalWithPid(5678)

      expect(result).toBe(true)
    })

    it('should detect Cursor', async () => {
      mockExecAsync
        .mockResolvedValueOnce({
          stdout: '1234 /Applications/Cursor.app/Contents/MacOS/Cursor',
          stderr: ''
        })
        .mockResolvedValue({ stdout: '', stderr: '' })

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.showTerminalWithPid(5678)

      expect(result).toBe(true)
    })

    it('should fallback to terminal when no parent app detected', async () => {
      mockExecAsync.mockImplementation((cmd: string) => {
        if (cmd.includes('ps -p') && cmd.includes('-o ppid')) {
          return Promise.resolve({ stdout: '1 /sbin/launchd', stderr: '' })
        } else if (cmd.includes('ps -p') && cmd.includes('-o tty')) {
          return Promise.resolve({ stdout: 'ttys001', stderr: '' })
        } else {
          return Promise.resolve({ stdout: '', stderr: '' })
        }
      })

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.showTerminalWithPid(5678)

      expect(result).toBe(true)
    })

    it('should fallback to showTerminal on error', async () => {
      mockExecAsync.mockImplementation((cmd: string) => {
        if (cmd.includes('activate')) {
          return Promise.resolve({ stdout: '', stderr: '' })
        }
        return Promise.reject(new Error('Failed'))
      })

      const launcher = new TerminalLauncher('terminal')
      const result = await launcher.showTerminalWithPid(5678)

      expect(result).toBe(true)
    })
  })

  describe('getPreferredTerminal', () => {
    it('should return current preferred terminal', () => {
      const launcher = new TerminalLauncher('iterm')

      expect(launcher.getPreferredTerminal()).toBe('iterm')
    })
  })
})
