import { describe, it, expect, beforeEach, vi } from 'vitest'

// Use vi.hoisted() to create mock that can be used in vi.mock factory
const { mockExecAsync } = vi.hoisted(() => ({
  mockExecAsync: vi.fn()
}))

// Mock child_process
vi.mock('child_process', () => ({
  exec: vi.fn()
}))

// Mock util to return our mock function
vi.mock('util', () => ({
  promisify: () => mockExecAsync
}))

import { IDEDetector, ideDetector } from '../../../src/main/services/IDEDetector'

describe('IDEDetector', () => {
  let detector: IDEDetector

  beforeEach(() => {
    vi.clearAllMocks()
    mockExecAsync.mockReset()
    detector = new IDEDetector()
  })

  describe('getParentIDE', () => {
    it('should return IDE name when running in VS Code', async () => {
      mockExecAsync.mockResolvedValueOnce({
        stdout: '1234 /Applications/Visual Studio Code.app/Contents/MacOS/Electron'
      })

      const result = await detector.getParentIDE(5678)

      expect(result).toBe('Visual Studio Code')
    })

    it('should return IDE name when running in Cursor', async () => {
      mockExecAsync.mockResolvedValueOnce({
        stdout: '1234 /Applications/Cursor.app/Contents/MacOS/Cursor'
      })

      const result = await detector.getParentIDE(5678)

      expect(result).toBe('Cursor')
    })

    it('should return IDE name when running in GoLand', async () => {
      mockExecAsync.mockResolvedValueOnce({
        stdout: '1234 /Applications/GoLand.app/Contents/MacOS/goland'
      })

      const result = await detector.getParentIDE(5678)

      expect(result).toBe('GoLand')
    })

    it('should walk up process tree to find IDE', async () => {
      mockExecAsync
        .mockResolvedValueOnce({
          stdout: '2000 /bin/bash'
        })
        .mockResolvedValueOnce({
          stdout: '1500 /Applications/Cursor.app/Contents/MacOS/Cursor'
        })

      const result = await detector.getParentIDE(5678)

      expect(result).toBe('Cursor')
      expect(mockExecAsync).toHaveBeenCalledTimes(2)
    })

    it('should return null when not running in known IDE', async () => {
      mockExecAsync
        .mockResolvedValueOnce({ stdout: '2 /sbin/launchd' })
        .mockResolvedValueOnce({ stdout: '1 /sbin/init' })

      const result = await detector.getParentIDE(5678)

      expect(result).toBeNull()
    })

    it('should return null on error', async () => {
      mockExecAsync.mockRejectedValue(new Error('Process not found'))

      const result = await detector.getParentIDE(5678)

      expect(result).toBeNull()
    })

    it('should stop at max depth', async () => {
      // Always return a non-IDE process with valid parent
      mockExecAsync.mockResolvedValue({ stdout: '100 /some/process' })

      const result = await detector.getParentIDE(5678)

      expect(result).toBeNull()
      expect(mockExecAsync).toHaveBeenCalledTimes(5) // maxDepth = 5
    })
  })

  describe('activateApp', () => {
    it('should return true on successful activation', async () => {
      mockExecAsync.mockResolvedValue({ stdout: '' })

      const result = await detector.activateApp('Visual Studio Code')

      expect(result).toBe(true)
      expect(mockExecAsync).toHaveBeenCalledWith(expect.stringContaining('osascript'))
    })

    it('should return false on failure', async () => {
      mockExecAsync.mockRejectedValue(new Error('App not found'))

      const result = await detector.activateApp('Unknown App')

      expect(result).toBe(false)
    })
  })

  describe('isRunningInIDE', () => {
    it('should return true when running in IDE', async () => {
      mockExecAsync.mockResolvedValueOnce({
        stdout: '1234 /Applications/Cursor.app/Contents/MacOS/Cursor'
      })

      const result = await detector.isRunningInIDE(5678)

      expect(result).toBe(true)
    })

    it('should return false when not running in IDE', async () => {
      mockExecAsync.mockResolvedValue({ stdout: '1 /sbin/init' })

      const result = await detector.isRunningInIDE(5678)

      expect(result).toBe(false)
    })
  })

  describe('singleton instance', () => {
    it('should export a singleton instance', () => {
      expect(ideDetector).toBeInstanceOf(IDEDetector)
    })
  })
})
