import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Terminal } from '../../../src/renderer/components/Terminal'
import { SessionOutput } from '../../../src/renderer/stores/sessionStore'

// Mock xterm.js
vi.mock('@xterm/xterm', () => ({
  Terminal: vi.fn().mockImplementation(() => ({
    loadAddon: vi.fn(),
    open: vi.fn(),
    write: vi.fn(),
    clear: vi.fn(),
    dispose: vi.fn()
  }))
}))

vi.mock('@xterm/addon-fit', () => ({
  FitAddon: vi.fn().mockImplementation(() => ({
    fit: vi.fn()
  }))
}))

describe('Terminal', () => {
  const mockOutputs: SessionOutput[] = [
    {
      sessionId: 'session-1',
      type: 'stdout',
      data: 'Hello from Claude',
      timestamp: '2024-01-01T00:00:00Z'
    }
  ]

  const defaultProps = {
    sessionId: 'session-1',
    outputs: mockOutputs,
    onSendInput: vi.fn(),
    isRunning: true
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('rendering', () => {
    it('should show placeholder when no session selected', () => {
      render(<Terminal {...defaultProps} sessionId={null} />)

      expect(screen.getByText('Select a session to view output')).toBeInTheDocument()
    })

    it('should render terminal container when session selected', () => {
      const { container } = render(<Terminal {...defaultProps} />)

      // Terminal container should exist
      const terminalDiv = container.querySelector('.bg-\\[\\#1e1e2e\\]')
      expect(terminalDiv).toBeInTheDocument()
    })

    it('should render input field when session is running', () => {
      render(<Terminal {...defaultProps} isRunning={true} />)

      expect(screen.getByPlaceholderText('Send input to Claude...')).toBeInTheDocument()
    })

    it('should not render input field when session is not running', () => {
      render(<Terminal {...defaultProps} isRunning={false} />)

      expect(screen.queryByPlaceholderText('Send input to Claude...')).not.toBeInTheDocument()
    })

    it('should render send button when running', () => {
      const { container } = render(<Terminal {...defaultProps} isRunning={true} />)

      const sendButton = container.querySelector('button')
      expect(sendButton).toBeInTheDocument()
    })
  })

  describe('input handling', () => {
    it('should call onSendInput when send button clicked', () => {
      const onSendInput = vi.fn()
      render(<Terminal {...defaultProps} onSendInput={onSendInput} />)

      const input = screen.getByPlaceholderText('Send input to Claude...')
      fireEvent.change(input, { target: { value: 'test message' } })

      const sendButton = screen.getByRole('button')
      fireEvent.click(sendButton)

      expect(onSendInput).toHaveBeenCalledWith('test message')
    })

    it('should call onSendInput when Enter pressed', () => {
      const onSendInput = vi.fn()
      render(<Terminal {...defaultProps} onSendInput={onSendInput} />)

      const input = screen.getByPlaceholderText('Send input to Claude...')
      fireEvent.change(input, { target: { value: 'test message' } })
      fireEvent.keyDown(input, { key: 'Enter' })

      expect(onSendInput).toHaveBeenCalledWith('test message')
    })

    it('should clear input after sending', () => {
      const onSendInput = vi.fn()
      render(<Terminal {...defaultProps} onSendInput={onSendInput} />)

      const input = screen.getByPlaceholderText('Send input to Claude...') as HTMLInputElement
      fireEvent.change(input, { target: { value: 'test message' } })
      fireEvent.keyDown(input, { key: 'Enter' })

      expect(input.value).toBe('')
    })

    it('should not send empty input', () => {
      const onSendInput = vi.fn()
      render(<Terminal {...defaultProps} onSendInput={onSendInput} />)

      const input = screen.getByPlaceholderText('Send input to Claude...')
      fireEvent.change(input, { target: { value: '   ' } })
      fireEvent.keyDown(input, { key: 'Enter' })

      expect(onSendInput).not.toHaveBeenCalled()
    })

    it('should not send when other keys pressed', () => {
      const onSendInput = vi.fn()
      render(<Terminal {...defaultProps} onSendInput={onSendInput} />)

      const input = screen.getByPlaceholderText('Send input to Claude...')
      fireEvent.change(input, { target: { value: 'test' } })
      fireEvent.keyDown(input, { key: 'Tab' })

      expect(onSendInput).not.toHaveBeenCalled()
    })
  })

  describe('xterm integration', () => {
    it('should initialize xterm on mount', async () => {
      const { Terminal: MockTerminal } = await import('@xterm/xterm')

      render(<Terminal {...defaultProps} />)

      expect(MockTerminal).toHaveBeenCalled()
    })

    it('should dispose xterm on unmount', async () => {
      const mockDispose = vi.fn()
      const { Terminal: MockTerminal } = await import('@xterm/xterm')
      ;(MockTerminal as any).mockImplementation(() => ({
        loadAddon: vi.fn(),
        open: vi.fn(),
        write: vi.fn(),
        clear: vi.fn(),
        dispose: mockDispose
      }))

      const { unmount } = render(<Terminal {...defaultProps} />)
      unmount()

      expect(mockDispose).toHaveBeenCalled()
    })
  })

  describe('output display', () => {
    it('should write outputs to terminal', async () => {
      const mockWrite = vi.fn()
      const { Terminal: MockTerminal } = await import('@xterm/xterm')
      ;(MockTerminal as any).mockImplementation(() => ({
        loadAddon: vi.fn(),
        open: vi.fn(),
        write: mockWrite,
        clear: vi.fn(),
        dispose: vi.fn()
      }))

      render(<Terminal {...defaultProps} />)

      // The write function should be called with the output data
      expect(mockWrite).toHaveBeenCalledWith('Hello from Claude')
    })

    it('should clear terminal when session changes', async () => {
      const mockClear = vi.fn()
      const { Terminal: MockTerminal } = await import('@xterm/xterm')
      ;(MockTerminal as any).mockImplementation(() => ({
        loadAddon: vi.fn(),
        open: vi.fn(),
        write: vi.fn(),
        clear: mockClear,
        dispose: vi.fn()
      }))

      const { rerender } = render(<Terminal {...defaultProps} />)

      // Change session
      rerender(<Terminal {...defaultProps} sessionId="session-2" />)

      expect(mockClear).toHaveBeenCalled()
    })
  })
})
