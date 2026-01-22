import { CheckCircle2, Circle, Loader2 } from 'lucide-react'
import { TodoItem } from '../stores/sessionStore'
import { cn } from '@/lib/utils'

interface TaskProgressProps {
  todos: TodoItem[]
}

export function TaskProgress({ todos }: TaskProgressProps) {
  if (todos.length === 0) {
    return null
  }

  const completed = todos.filter((t) => t.status === 'completed').length
  const total = todos.length
  const progress = Math.round((completed / total) * 100)

  return (
    <div className="border-t p-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Task Progress</span>
        <span className="text-sm text-muted-foreground">
          {completed}/{total} ({progress}%)
        </span>
      </div>

      <div className="h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="space-y-1 max-h-40 overflow-y-auto">
        {todos.map((todo, index) => (
          <div
            key={index}
            className={cn(
              'flex items-center gap-2 text-sm py-1',
              todo.status === 'completed' && 'text-muted-foreground line-through'
            )}
          >
            {todo.status === 'completed' ? (
              <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
            ) : todo.status === 'in_progress' ? (
              <Loader2 className="w-4 h-4 text-blue-500 shrink-0 animate-spin" />
            ) : (
              <Circle className="w-4 h-4 text-muted-foreground shrink-0" />
            )}
            <span className="truncate">{todo.content}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
