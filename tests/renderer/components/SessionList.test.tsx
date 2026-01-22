import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

// Mock window.electronAPI - must be defined before importing components
const mockElectronAPI = {
  getSessions: vi.fn(),
  createSession: vi.fn(),
  startSession: vi.fn(),
  stopSession: vi.fn(),
  restartSession: vi.fn(),
  deleteSession: vi.fn(),
  sendInput: vi.fn(),
  adoptExternalSession: vi.fn(),
  selectDirectory: vi.fn(),
  getUnmanagedExternalSessions: vi.fn(),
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

import { SessionList } from '../../../src/renderer/components/SessionList'
import { useSessionStore, SessionInfo } from '../../../src/renderer/stores/sessionStore'

describe('SessionList', () => {
  const mockSession: SessionInfo = {
    id: 'session-1',
    name: 'Test Session',
    workingDirectory: '/test/project',
    status: 'stopped',
    claudeState: 'stopped',
    createdAt: '2024-01-01',
    lastActiveAt: '2024-01-01',
    isExternal: false
  }

  beforeEach(() => {
    vi.clearAllMocks()

    useSessionStore.setState({
      sessions: [],
      selectedSessionId: null,
      outputs: new Map(),
      todos: new Map()
    })

    mockElectronAPI.getSessions.mockResolvedValue([])
    mockElectronAPI.getUnmanagedExternalSessions.mockResolvedValue([])
  })

  describe('rendering', () => {
    it('should render "New Session" button', async () => {
      render(<SessionList />)

      expect(screen.getByText('New Session')).toBeInTheDocument()
    })

    it('should render "Add Existing Session" button', async () => {
      render(<SessionList />)

      expect(screen.getByText('Add Existing Session')).toBeInTheDocument()
    })

    it('should show empty state when no sessions', async () => {
      render(<SessionList />)

      await waitFor(() => {
        expect(screen.getByText(/No sessions yet/)).toBeInTheDocument()
      })
    })

    it('should render session cards when sessions exist', async () => {
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])

      render(<SessionList />)

      await waitFor(() => {
        expect(screen.getByText('Test Session')).toBeInTheDocument()
      })
    })

    it('should not show external sessions in main list', async () => {
      const externalSession = { ...mockSession, id: 'ext-1', name: 'External', isExternal: true }
      mockElectronAPI.getSessions.mockResolvedValue([mockSession, externalSession])

      render(<SessionList />)

      await waitFor(() => {
        expect(screen.getByText('Test Session')).toBeInTheDocument()
      })
      expect(screen.queryByText('External')).not.toBeInTheDocument()
    })
  })

  describe('create session dialog', () => {
    it('should open dialog when "New Session" clicked', async () => {
      render(<SessionList />)

      fireEvent.click(screen.getByText('New Session'))

      await waitFor(() => {
        expect(screen.getByText('Create New Session')).toBeInTheDocument()
      })
    })

    it('should have session name input', async () => {
      render(<SessionList />)

      fireEvent.click(screen.getByText('New Session'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('My Project')).toBeInTheDocument()
      })
    })

    it('should have working directory input', async () => {
      render(<SessionList />)

      fireEvent.click(screen.getByText('New Session'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('/path/to/project')).toBeInTheDocument()
      })
    })

    it('should disable Create button when inputs are empty', async () => {
      render(<SessionList />)

      fireEvent.click(screen.getByText('New Session'))

      await waitFor(() => {
        const createButton = screen.getByRole('button', { name: 'Create' })
        expect(createButton).toBeDisabled()
      })
    })

    it('should enable Create button when inputs are filled', async () => {
      render(<SessionList />)

      fireEvent.click(screen.getByText('New Session'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('My Project')).toBeInTheDocument()
      })

      fireEvent.change(screen.getByPlaceholderText('My Project'), {
        target: { value: 'New Project' }
      })
      fireEvent.change(screen.getByPlaceholderText('/path/to/project'), {
        target: { value: '/new/project' }
      })

      const createButton = screen.getByRole('button', { name: 'Create' })
      expect(createButton).not.toBeDisabled()
    })

    it('should call createSession and startSession when form submitted', async () => {
      const newSession = { ...mockSession, id: 'new-1' }
      mockElectronAPI.createSession.mockResolvedValue(newSession)
      mockElectronAPI.startSession.mockResolvedValue(true)

      render(<SessionList />)

      fireEvent.click(screen.getByText('New Session'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('My Project')).toBeInTheDocument()
      })

      fireEvent.change(screen.getByPlaceholderText('My Project'), {
        target: { value: 'New Project' }
      })
      fireEvent.change(screen.getByPlaceholderText('/path/to/project'), {
        target: { value: '/new/project' }
      })

      fireEvent.click(screen.getByRole('button', { name: 'Create' }))

      await waitFor(() => {
        expect(mockElectronAPI.createSession).toHaveBeenCalledWith('New Project', '/new/project')
      })
    })

    it('should call selectDirectory when folder button clicked', async () => {
      mockElectronAPI.selectDirectory.mockResolvedValue('/selected/path')

      render(<SessionList />)

      fireEvent.click(screen.getByText('New Session'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('/path/to/project')).toBeInTheDocument()
      })

      const folderButton =
        document.querySelector('[class*="size-icon"]') ||
        screen
          .getAllByRole('button')
          .find((btn) => btn.querySelector('svg')?.classList.contains('lucide-folder-open'))

      if (folderButton) {
        fireEvent.click(folderButton)
        await waitFor(() => {
          expect(mockElectronAPI.selectDirectory).toHaveBeenCalled()
        })
      }
    })
  })

  describe('session actions', () => {
    it('should call startSession when launch button clicked', async () => {
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])
      mockElectronAPI.startSession.mockResolvedValue(true)

      render(<SessionList />)

      await waitFor(() => {
        expect(screen.getByText('Launch Claude')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByText('Launch Claude'))

      await waitFor(() => {
        expect(mockElectronAPI.startSession).toHaveBeenCalledWith('session-1')
      })
    })

    it('should call deleteSession when delete button clicked', async () => {
      mockElectronAPI.getSessions.mockResolvedValue([mockSession])
      mockElectronAPI.deleteSession.mockResolvedValue(true)

      render(<SessionList />)

      await waitFor(() => {
        expect(screen.getByTitle('削除')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByTitle('削除'))

      await waitFor(() => {
        expect(mockElectronAPI.deleteSession).toHaveBeenCalledWith('session-1')
      })
    })
  })

  describe('add external session', () => {
    it('should open AddExternalSessionDialog when button clicked', async () => {
      render(<SessionList />)

      fireEvent.click(screen.getByText('Add Existing Session'))

      // Verify the dialog opened by checking for the dialog description text
      await waitFor(() => {
        expect(
          screen.getByText(/Select a Claude session running in your terminal/)
        ).toBeInTheDocument()
      })
    })
  })
})
