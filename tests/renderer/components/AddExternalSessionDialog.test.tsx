import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

// Mock window.electronAPI - must be defined before importing components
const mockElectronAPI = {
  refreshExternalSessions: vi.fn()
}

Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true,
  configurable: true
})

import { AddExternalSessionDialog } from '../../../src/renderer/components/AddExternalSessionDialog'
import { SessionInfo } from '../../../src/renderer/stores/sessionStore'

describe('AddExternalSessionDialog', () => {
  const mockExternalSession: SessionInfo = {
    id: 'ext-1',
    name: 'External Session',
    workingDirectory: '/test/external',
    status: 'running',
    pid: 12345,
    firstPrompt: 'Hello Claude, help me with...',
    createdAt: '2024-01-01',
    lastActiveAt: '2024-01-01'
  }

  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    onAdopt: vi.fn()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockElectronAPI.refreshExternalSessions.mockResolvedValue([])
  })

  describe('rendering', () => {
    it('should render dialog title', async () => {
      render(<AddExternalSessionDialog {...defaultProps} />)

      expect(screen.getByText('Add Existing Session')).toBeInTheDocument()
    })

    it('should render refresh button', async () => {
      render(<AddExternalSessionDialog {...defaultProps} />)

      expect(screen.getByText('Refresh')).toBeInTheDocument()
    })

    it('should show empty state when no sessions', async () => {
      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(screen.getByText('No unmanaged Claude sessions found.')).toBeInTheDocument()
      })
    })

    it('should show session count', async () => {
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([mockExternalSession])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(screen.getByText('1 session(s) found')).toBeInTheDocument()
      })
    })
  })

  describe('session list', () => {
    it('should display external sessions', async () => {
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([mockExternalSession])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(screen.getByText('Hello Claude, help me with...')).toBeInTheDocument()
      })
    })

    it('should display working directory', async () => {
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([mockExternalSession])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(screen.getByText('/test/external')).toBeInTheDocument()
      })
    })

    it('should display PID', async () => {
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([mockExternalSession])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(screen.getByText('PID: 12345')).toBeInTheDocument()
      })
    })

    it('should show PID when no firstPrompt', async () => {
      const sessionWithoutPrompt = { ...mockExternalSession, firstPrompt: undefined }
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([sessionWithoutPrompt])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        // PID appears in multiple places (label and detail), use getAllByText
        const pidElements = screen.getAllByText(/PID: 12345/)
        expect(pidElements.length).toBeGreaterThan(0)
      })
    })
  })

  describe('session selection', () => {
    it('should show name input when session selected', async () => {
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([mockExternalSession])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(screen.getByText('Hello Claude, help me with...')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByText('Hello Claude, help me with...'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('Enter a name for this session')).toBeInTheDocument()
      })
    })

    it('should pre-fill name with firstPrompt (truncated)', async () => {
      const longPromptSession = {
        ...mockExternalSession,
        firstPrompt: 'A'.repeat(100)
      }
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([longPromptSession])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        // Click on the session (displayed truncated to 60 chars + '...')
        const sessionElement = screen.getByText('A'.repeat(60) + '...')
        fireEvent.click(sessionElement)
      })

      await waitFor(() => {
        const input = screen.getByPlaceholderText(
          'Enter a name for this session'
        ) as HTMLInputElement
        expect(input.value).toHaveLength(53) // 50 chars + '...'
      })
    })

    it('should use session name when no firstPrompt', async () => {
      const sessionWithoutPrompt = { ...mockExternalSession, firstPrompt: undefined }
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([sessionWithoutPrompt])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        // PID appears in multiple places, use getAllByText
        const pidElements = screen.getAllByText(/PID:/)
        expect(pidElements.length).toBeGreaterThan(0)
      })

      // Find the session card by the font-medium class which is the main label
      const sessionLabel = screen.getAllByText(/PID:/)[0]
      const sessionCard = sessionLabel.closest('[class*="cursor-pointer"]')
      if (sessionCard) {
        fireEvent.click(sessionCard)
      }

      await waitFor(() => {
        const input = screen.getByPlaceholderText(
          'Enter a name for this session'
        ) as HTMLInputElement
        expect(input.value).toBe('External Session')
      })
    })
  })

  describe('buttons', () => {
    it('should disable Add Session button when nothing selected', () => {
      render(<AddExternalSessionDialog {...defaultProps} />)

      const addButton = screen.getByRole('button', { name: /Add Session/i })
      expect(addButton).toBeDisabled()
    })

    it('should disable Add Session button when name is empty', async () => {
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([mockExternalSession])

      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(screen.getByText('Hello Claude, help me with...')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByText('Hello Claude, help me with...'))

      // Clear the name input
      await waitFor(() => {
        const input = screen.getByPlaceholderText('Enter a name for this session')
        fireEvent.change(input, { target: { value: '' } })
      })

      const addButton = screen.getByRole('button', { name: /Add Session/i })
      expect(addButton).toBeDisabled()
    })

    it('should call onAdopt when Add Session clicked', async () => {
      const onAdopt = vi.fn()
      mockElectronAPI.refreshExternalSessions.mockResolvedValue([mockExternalSession])

      render(<AddExternalSessionDialog {...defaultProps} onAdopt={onAdopt} />)

      await waitFor(() => {
        expect(screen.getByText('Hello Claude, help me with...')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByText('Hello Claude, help me with...'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('Enter a name for this session')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByRole('button', { name: /Add Session/i }))

      await waitFor(() => {
        expect(onAdopt).toHaveBeenCalledWith('ext-1', expect.any(String))
      })
    })

    it('should call onOpenChange(false) when Cancel clicked', async () => {
      const onOpenChange = vi.fn()
      render(<AddExternalSessionDialog {...defaultProps} onOpenChange={onOpenChange} />)

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  describe('refresh', () => {
    it('should reload sessions when refresh clicked', async () => {
      render(<AddExternalSessionDialog {...defaultProps} />)

      await waitFor(() => {
        expect(mockElectronAPI.refreshExternalSessions).toHaveBeenCalledTimes(1)
      })

      fireEvent.click(screen.getByText('Refresh'))

      await waitFor(() => {
        expect(mockElectronAPI.refreshExternalSessions).toHaveBeenCalledTimes(2)
      })
    })
  })

  describe('dialog visibility', () => {
    it('should load sessions when dialog opens', async () => {
      render(<AddExternalSessionDialog {...defaultProps} open={true} />)

      await waitFor(() => {
        expect(mockElectronAPI.refreshExternalSessions).toHaveBeenCalled()
      })
    })

    it('should reset selection when dialog reopens', async () => {
      const { rerender } = render(<AddExternalSessionDialog {...defaultProps} open={true} />)

      // Close and reopen
      rerender(<AddExternalSessionDialog {...defaultProps} open={false} />)
      rerender(<AddExternalSessionDialog {...defaultProps} open={true} />)

      // Session name input should not be visible (no selection)
      expect(screen.queryByPlaceholderText('Enter a name for this session')).not.toBeInTheDocument()
    })
  })
})
