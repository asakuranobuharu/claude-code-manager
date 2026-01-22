import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SessionCard } from '../../../src/renderer/components/SessionCard'
import { SessionInfo } from '../../../src/renderer/stores/sessionStore'

describe('SessionCard', () => {
  const mockSession: SessionInfo = {
    id: 'session-1',
    name: 'Test Session',
    workingDirectory: '/test/project',
    status: 'stopped',
    claudeState: 'stopped',
    createdAt: '2024-01-01',
    lastActiveAt: '2024-01-01'
  }

  const defaultProps = {
    session: mockSession,
    onOpenTerminal: vi.fn(),
    onDelete: vi.fn()
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('rendering', () => {
    it('should render session name', () => {
      render(<SessionCard {...defaultProps} />)

      expect(screen.getByText('Test Session')).toBeInTheDocument()
    })

    it('should render working directory', () => {
      render(<SessionCard {...defaultProps} />)

      expect(screen.getByText('/test/project')).toBeInTheDocument()
    })

    it('should render PID when running', () => {
      const runningSession = { ...mockSession, status: 'running' as const, pid: 12345 }
      render(<SessionCard {...defaultProps} session={runningSession} />)

      expect(screen.getByText('PID: 12345')).toBeInTheDocument()
    })

    it('should not render PID when stopped', () => {
      render(<SessionCard {...defaultProps} />)

      expect(screen.queryByText(/PID:/)).not.toBeInTheDocument()
    })

    it('should render firstPrompt when present', () => {
      const sessionWithPrompt = { ...mockSession, firstPrompt: 'Help me fix a bug' }
      render(<SessionCard {...defaultProps} session={sessionWithPrompt} />)

      expect(screen.getByText('Help me fix a bug')).toBeInTheDocument()
    })

    it('should truncate long firstPrompt', () => {
      const longPrompt = 'A'.repeat(100)
      const sessionWithLongPrompt = { ...mockSession, firstPrompt: longPrompt }
      render(<SessionCard {...defaultProps} session={sessionWithLongPrompt} />)

      // Should show truncated version (60 chars + '...')
      expect(screen.getByText('A'.repeat(60) + '...')).toBeInTheDocument()
    })

    it('should show full firstPrompt in title attribute', () => {
      const longPrompt = 'A'.repeat(100)
      const sessionWithLongPrompt = { ...mockSession, firstPrompt: longPrompt }
      render(<SessionCard {...defaultProps} session={sessionWithLongPrompt} />)

      const promptElement = screen.getByText('A'.repeat(60) + '...')
      expect(promptElement).toHaveAttribute('title', longPrompt)
    })

    it('should not render firstPrompt when not present', () => {
      render(<SessionCard {...defaultProps} />)

      // No truncate class element for firstPrompt
      const sessionName = screen.getByText('Test Session')
      const parent = sessionName.parentElement
      expect(parent?.querySelectorAll('.truncate').length).toBe(0)
    })
  })

  describe('claude state display', () => {
    it('should show "終了" for stopped state', () => {
      render(<SessionCard {...defaultProps} />)

      expect(screen.getByText('終了')).toBeInTheDocument()
    })

    it('should show "作業中" for working state', () => {
      const workingSession = { ...mockSession, claudeState: 'working' as const }
      render(<SessionCard {...defaultProps} session={workingSession} />)

      expect(screen.getByText('作業中')).toBeInTheDocument()
    })

    it('should show "確認待ち" for awaiting_confirmation state', () => {
      const awaitingSession = { ...mockSession, claudeState: 'awaiting_confirmation' as const }
      render(<SessionCard {...defaultProps} session={awaitingSession} />)

      expect(screen.getByText('確認待ち')).toBeInTheDocument()
    })

    it('should show "待機中" for idle state', () => {
      const idleSession = { ...mockSession, claudeState: 'idle' as const }
      render(<SessionCard {...defaultProps} session={idleSession} />)

      expect(screen.getByText('待機中')).toBeInTheDocument()
    })
  })

  describe('action button', () => {
    it('should show "Launch Claude" button when stopped', () => {
      render(<SessionCard {...defaultProps} />)

      expect(screen.getByText('Launch Claude')).toBeInTheDocument()
    })

    it('should show "Show Terminal" button when running', () => {
      const runningSession = { ...mockSession, status: 'running' as const }
      render(<SessionCard {...defaultProps} session={runningSession} />)

      expect(screen.getByText('Show Terminal')).toBeInTheDocument()
    })

    it('should call onOpenTerminal when button clicked', () => {
      const onOpenTerminal = vi.fn()
      render(<SessionCard {...defaultProps} onOpenTerminal={onOpenTerminal} />)

      fireEvent.click(screen.getByText('Launch Claude'))

      expect(onOpenTerminal).toHaveBeenCalled()
    })
  })

  describe('delete button', () => {
    it('should call onDelete when delete button clicked', () => {
      const onDelete = vi.fn()
      render(<SessionCard {...defaultProps} onDelete={onDelete} />)

      const deleteButton = screen.getByTitle('削除')
      fireEvent.click(deleteButton)

      expect(onDelete).toHaveBeenCalled()
    })

    it('should stop propagation when delete button clicked', () => {
      const onDelete = vi.fn()
      const onOpenTerminal = vi.fn()
      render(<SessionCard {...defaultProps} onDelete={onDelete} onOpenTerminal={onOpenTerminal} />)

      const deleteButton = screen.getByTitle('削除')
      fireEvent.click(deleteButton)

      // onOpenTerminal should not be called
      expect(onOpenTerminal).not.toHaveBeenCalled()
    })
  })

  describe('awaiting confirmation visual', () => {
    it('should have blink animation class when awaiting confirmation', () => {
      const awaitingSession = { ...mockSession, claudeState: 'awaiting_confirmation' as const }
      const { container } = render(<SessionCard {...defaultProps} session={awaitingSession} />)

      const card = container.firstChild as HTMLElement
      expect(card.className).toContain('animate-blink-border')
    })

    it('should not have blink animation for other states', () => {
      const { container } = render(<SessionCard {...defaultProps} />)

      const card = container.firstChild as HTMLElement
      expect(card.className).not.toContain('animate-blink-border')
    })
  })
})
