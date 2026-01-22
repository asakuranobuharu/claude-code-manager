import { X, Folder, Terminal, Play, ExternalLink } from 'lucide-react'
import { Button } from './ui/button'
import { cn } from '@/lib/utils'
import { SessionInfo } from '../stores/sessionStore'
import { claudeStateConfig } from '../theme/claudeState'

interface SessionCardProps {
  session: SessionInfo
  onOpenTerminal: () => void
  onDelete: () => void
}

export function SessionCard({ session, onOpenTerminal, onDelete }: SessionCardProps) {
  const isRunning = session.status === 'running'
  const claudeState = session.claudeState || 'stopped'
  const stateConfig = claudeStateConfig[claudeState]

  const isAwaitingConfirmation = claudeState === 'awaiting_confirmation'

  return (
    <div
      className={cn(
        'p-3 rounded-lg transition-colors border relative overflow-visible',
        'bg-card border-border',
        isAwaitingConfirmation && 'animate-blink-border'
      )}
    >
      {/* Header with Claude state and delete button */}
      <div className="flex items-start gap-2 mb-2">
        <div className={cn('mt-1 flex-shrink-0', stateConfig.color)}>{stateConfig.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="font-medium text-sm break-words">{session.name}</div>
          {(() => {
            const prompt = session.latestPrompt || session.firstPrompt
            if (!prompt) return null
            return (
              <div className="text-xs text-muted-foreground truncate mt-0.5" title={prompt}>
                {prompt.length > 60 ? prompt.substring(0, 60) + '...' : prompt}
              </div>
            )
          })()}
          <span className={cn('text-xs', stateConfig.color)}>{stateConfig.label}</span>
        </div>
        {/* Delete button */}
        <Button
          size="sm"
          variant="ghost"
          className="h-6 w-6 p-0 flex-shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
          title="削除"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Working directory */}
      <div className="flex items-start gap-1 text-xs text-muted-foreground mb-2">
        <Folder className="w-3 h-3 mt-0.5 flex-shrink-0" />
        <span className="break-all">{session.workingDirectory}</span>
      </div>

      {/* PID if running */}
      {session.pid && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground mb-3">
          <Terminal className="w-3 h-3 flex-shrink-0" />
          <span>PID: {session.pid}</span>
        </div>
      )}

      {/* Action button */}
      <Button
        size="sm"
        variant={isRunning ? 'outline' : 'default'}
        className="w-full h-8"
        onClick={onOpenTerminal}
      >
        {isRunning ? (
          <>
            <ExternalLink className="w-3 h-3 mr-2" />
            Show Terminal
          </>
        ) : (
          <>
            <Play className="w-3 h-3 mr-2" />
            Launch Claude
          </>
        )}
      </Button>
    </div>
  )
}
