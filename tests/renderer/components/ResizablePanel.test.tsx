import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ResizablePanel } from '../../../src/renderer/components/ResizablePanel'

describe('ResizablePanel', () => {
  const defaultProps = {
    leftPanel: <div data-testid="left-panel">Left Content</div>,
    rightPanel: <div data-testid="right-panel">Right Content</div>
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('rendering', () => {
    it('should render left panel', () => {
      render(<ResizablePanel {...defaultProps} />)

      expect(screen.getByTestId('left-panel')).toBeInTheDocument()
    })

    it('should render right panel', () => {
      render(<ResizablePanel {...defaultProps} />)

      expect(screen.getByTestId('right-panel')).toBeInTheDocument()
    })

    it('should render resize handle', () => {
      const { container } = render(<ResizablePanel {...defaultProps} />)

      const handle = container.querySelector('.cursor-col-resize')
      expect(handle).toBeInTheDocument()
    })
  })

  describe('default width', () => {
    it('should use default left width of 288px', () => {
      render(<ResizablePanel {...defaultProps} />)

      const leftPanel = screen.getByTestId('left-panel').parentElement
      expect(leftPanel?.style.width).toBe('288px')
    })

    it('should use custom default width when provided', () => {
      render(<ResizablePanel {...defaultProps} defaultLeftWidth={400} />)

      const leftPanel = screen.getByTestId('left-panel').parentElement
      expect(leftPanel?.style.width).toBe('400px')
    })
  })

  describe('resize handle', () => {
    it('should change cursor style on drag', () => {
      const { container } = render(<ResizablePanel {...defaultProps} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      fireEvent.mouseDown(handle)

      expect(document.body.style.cursor).toBe('col-resize')
      expect(document.body.style.userSelect).toBe('none')
    })

    it('should reset cursor style on mouse up', () => {
      const { container } = render(<ResizablePanel {...defaultProps} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      fireEvent.mouseDown(handle)
      fireEvent.mouseUp(document)

      expect(document.body.style.cursor).toBe('')
      expect(document.body.style.userSelect).toBe('')
    })

    it('should have active style when dragging', () => {
      const { container } = render(<ResizablePanel {...defaultProps} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      fireEvent.mouseDown(handle)

      expect(handle.className).toContain('bg-primary')
    })
  })

  describe('resize behavior', () => {
    it('should update left panel width on mouse move', () => {
      const { container } = render(<ResizablePanel {...defaultProps} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      const containerDiv = container.firstChild as HTMLElement

      // Mock getBoundingClientRect
      vi.spyOn(containerDiv, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        right: 1000,
        bottom: 500,
        width: 1000,
        height: 500,
        x: 0,
        y: 0,
        toJSON: () => {}
      })

      fireEvent.mouseDown(handle)
      fireEvent.mouseMove(document, { clientX: 350 })

      const leftPanel = screen.getByTestId('left-panel').parentElement
      expect(leftPanel?.style.width).toBe('350px')
    })

    it('should respect minimum width constraint', () => {
      const { container } = render(<ResizablePanel {...defaultProps} minLeftWidth={200} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      const containerDiv = container.firstChild as HTMLElement

      vi.spyOn(containerDiv, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        right: 1000,
        bottom: 500,
        width: 1000,
        height: 500,
        x: 0,
        y: 0,
        toJSON: () => {}
      })

      fireEvent.mouseDown(handle)
      fireEvent.mouseMove(document, { clientX: 100 }) // Below min

      const leftPanel = screen.getByTestId('left-panel').parentElement
      // Should stay at default, not go below minimum
      expect(parseInt(leftPanel?.style.width || '0')).toBeGreaterThanOrEqual(200)
    })

    it('should respect maximum width constraint', () => {
      const { container } = render(<ResizablePanel {...defaultProps} maxLeftWidth={500} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      const containerDiv = container.firstChild as HTMLElement

      vi.spyOn(containerDiv, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        right: 1000,
        bottom: 500,
        width: 1000,
        height: 500,
        x: 0,
        y: 0,
        toJSON: () => {}
      })

      fireEvent.mouseDown(handle)
      fireEvent.mouseMove(document, { clientX: 600 }) // Above max

      const leftPanel = screen.getByTestId('left-panel').parentElement
      // Should stay at default or max, not exceed maximum
      expect(parseInt(leftPanel?.style.width || '0')).toBeLessThanOrEqual(500)
    })
  })

  describe('cleanup', () => {
    it('should remove event listeners on unmount', () => {
      const removeEventListenerSpy = vi.spyOn(document, 'removeEventListener')

      const { container, unmount } = render(<ResizablePanel {...defaultProps} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      fireEvent.mouseDown(handle)

      unmount()

      // Should have called removeEventListener for mousemove and mouseup
      expect(removeEventListenerSpy).toHaveBeenCalledWith('mousemove', expect.any(Function))
      expect(removeEventListenerSpy).toHaveBeenCalledWith('mouseup', expect.any(Function))
    })
  })

  describe('prevent default', () => {
    it('should prevent default on mouse down', () => {
      const { container } = render(<ResizablePanel {...defaultProps} />)

      const handle = container.querySelector('.cursor-col-resize') as HTMLElement
      const event = new MouseEvent('mousedown', { bubbles: true })
      const preventDefaultSpy = vi.spyOn(event, 'preventDefault')

      handle.dispatchEvent(event)

      expect(preventDefaultSpy).toHaveBeenCalled()
    })
  })
})
