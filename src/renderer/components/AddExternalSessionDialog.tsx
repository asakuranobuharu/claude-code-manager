import { useState, useEffect } from 'react'
import { Terminal, Folder, Plus, RefreshCw } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from './ui/dialog'
import { ScrollArea } from './ui/scroll-area'
import { SessionInfo } from '../stores/sessionStore'

interface AddExternalSessionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdopt: (externalSessionId: string, name: string) => void
}

export function AddExternalSessionDialog({
  open,
  onOpenChange,
  onAdopt
}: AddExternalSessionDialogProps) {
  const [sessions, setSessions] = useState<SessionInfo[]>([])
  const [selectedSession, setSelectedSession] = useState<SessionInfo | null>(null)
  const [sessionName, setSessionName] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const loadSessions = async () => {
    setIsLoading(true)
    try {
      const unmanagedSessions = await window.electronAPI.refreshExternalSessions()
      setSessions(unmanagedSessions)
    } catch (error) {
      console.error('Failed to load external sessions:', error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadSessions()
      setSelectedSession(null)
      setSessionName('')
    }
  }, [open])

  const handleSelect = (session: SessionInfo) => {
    setSelectedSession(session)
    // Use latestPrompt or firstPrompt or directory name as default name
    const prompt = session.latestPrompt || session.firstPrompt
    const defaultName = prompt
      ? prompt.substring(0, 50) + (prompt.length > 50 ? '...' : '')
      : session.name
    setSessionName(defaultName)
  }

  // Helper to get display prompt
  const getDisplayPrompt = (session: SessionInfo): string | null => {
    return session.latestPrompt || session.firstPrompt || null
  }

  const handleAdopt = () => {
    if (!selectedSession || !sessionName.trim()) return
    onAdopt(selectedSession.id, sessionName.trim())
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add Existing Session</DialogTitle>
          <DialogDescription>
            Select a Claude session running in your terminal to add to management.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">
              {sessions.length} session(s) found
            </span>
            <Button variant="ghost" size="sm" onClick={loadSessions} disabled={isLoading}>
              <RefreshCw className={`w-4 h-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>

          {sessions.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              {isLoading ? (
                <p>Loading...</p>
              ) : (
                <>
                  <Terminal className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>No unmanaged Claude sessions found.</p>
                  <p className="text-xs mt-1">Start Claude in a terminal to see it here.</p>
                </>
              )}
            </div>
          ) : (
            <ScrollArea className="h-[280px] border rounded-md">
              <div className="p-2 space-y-2">
                {sessions.map((session) => {
                  const displayPrompt = getDisplayPrompt(session)
                  return (
                    <div
                      key={session.id}
                      className={`p-3 rounded-lg cursor-pointer transition-colors border ${
                        selectedSession?.id === session.id
                          ? 'bg-accent border-accent-foreground/20'
                          : 'bg-card border-transparent hover:bg-accent/50'
                      }`}
                      onClick={() => handleSelect(session)}
                    >
                      <div className="flex items-start gap-2 mb-1">
                        <Terminal className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-sm break-words">
                            {session.name || `PID: ${session.pid}`}
                          </div>
                          {displayPrompt && (
                            <div
                              className="text-xs text-muted-foreground truncate mt-0.5"
                              title={displayPrompt}
                            >
                              {displayPrompt.length > 60
                                ? displayPrompt.substring(0, 60) + '...'
                                : displayPrompt}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-start gap-1 text-xs text-muted-foreground">
                        <Folder className="w-3 h-3 flex-shrink-0 mt-0.5" />
                        <span className="break-all">{session.workingDirectory}</span>
                      </div>
                      {session.pid && (
                        <div className="text-xs text-muted-foreground mt-1 ml-5">
                          PID: {session.pid}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </ScrollArea>
          )}

          {selectedSession && (
            <div className="mt-4 space-y-2">
              <label className="text-sm font-medium">Session Name</label>
              <Input
                placeholder="Enter a name for this session"
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleAdopt} disabled={!selectedSession || !sessionName.trim()}>
            <Plus className="w-4 h-4 mr-2" />
            Add Session
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
