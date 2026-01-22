import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TaskProgress } from '../../../src/renderer/components/TaskProgress'
import { TodoItem } from '../../../src/renderer/stores/sessionStore'

describe('TaskProgress', () => {
  describe('empty state', () => {
    it('should return null when no todos', () => {
      const { container } = render(<TaskProgress todos={[]} />)

      expect(container.firstChild).toBeNull()
    })
  })

  describe('progress display', () => {
    it('should display completed count and total', () => {
      const todos: TodoItem[] = [
        { content: 'Task 1', status: 'completed' },
        { content: 'Task 2', status: 'pending' },
        { content: 'Task 3', status: 'in_progress' }
      ]

      render(<TaskProgress todos={todos} />)

      expect(screen.getByText('1/3 (33%)')).toBeInTheDocument()
    })

    it('should show 100% when all completed', () => {
      const todos: TodoItem[] = [
        { content: 'Task 1', status: 'completed' },
        { content: 'Task 2', status: 'completed' }
      ]

      render(<TaskProgress todos={todos} />)

      expect(screen.getByText('2/2 (100%)')).toBeInTheDocument()
    })

    it('should show 0% when none completed', () => {
      const todos: TodoItem[] = [
        { content: 'Task 1', status: 'pending' },
        { content: 'Task 2', status: 'in_progress' }
      ]

      render(<TaskProgress todos={todos} />)

      expect(screen.getByText('0/2 (0%)')).toBeInTheDocument()
    })
  })

  describe('task list', () => {
    it('should display all task contents', () => {
      const todos: TodoItem[] = [
        { content: 'First Task', status: 'pending' },
        { content: 'Second Task', status: 'completed' }
      ]

      render(<TaskProgress todos={todos} />)

      expect(screen.getByText('First Task')).toBeInTheDocument()
      expect(screen.getByText('Second Task')).toBeInTheDocument()
    })

    it('should show different icons for different statuses', () => {
      const todos: TodoItem[] = [
        { content: 'Pending Task', status: 'pending' },
        { content: 'In Progress Task', status: 'in_progress' },
        { content: 'Completed Task', status: 'completed' }
      ]

      const { container } = render(<TaskProgress todos={todos} />)

      // Check that icons are rendered (svg elements)
      const svgs = container.querySelectorAll('svg')
      expect(svgs.length).toBeGreaterThanOrEqual(3)
    })

    it('should apply line-through style to completed tasks', () => {
      const todos: TodoItem[] = [{ content: 'Completed Task', status: 'completed' }]

      render(<TaskProgress todos={todos} />)

      const taskElement = screen.getByText('Completed Task').closest('div')
      expect(taskElement?.className).toContain('line-through')
    })

    it('should not apply line-through to pending tasks', () => {
      const todos: TodoItem[] = [{ content: 'Pending Task', status: 'pending' }]

      render(<TaskProgress todos={todos} />)

      const taskElement = screen.getByText('Pending Task').closest('div')
      expect(taskElement?.className).not.toContain('line-through')
    })
  })

  describe('progress bar', () => {
    it('should render progress bar element', () => {
      const todos: TodoItem[] = [
        { content: 'Task 1', status: 'completed' },
        { content: 'Task 2', status: 'pending' }
      ]

      const { container } = render(<TaskProgress todos={todos} />)

      // Find the progress bar container and the inner bar
      const progressContainer = container.querySelector('.h-2.bg-secondary')
      expect(progressContainer).toBeInTheDocument()

      const progressBar = progressContainer?.querySelector('.h-full.bg-primary')
      expect(progressBar).toBeInTheDocument()
    })

    it('should set correct width based on completion', () => {
      const todos: TodoItem[] = [
        { content: 'Task 1', status: 'completed' },
        { content: 'Task 2', status: 'pending' }
      ]

      const { container } = render(<TaskProgress todos={todos} />)

      const progressBar = container.querySelector('.h-full.bg-primary') as HTMLElement
      expect(progressBar?.style.width).toBe('50%')
    })
  })

  describe('header', () => {
    it('should display "Task Progress" header', () => {
      const todos: TodoItem[] = [{ content: 'Task', status: 'pending' }]

      render(<TaskProgress todos={todos} />)

      expect(screen.getByText('Task Progress')).toBeInTheDocument()
    })
  })
})
