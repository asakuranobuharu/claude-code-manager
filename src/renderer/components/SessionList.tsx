import { useState } from 'react'
import { Plus, FolderOpen, Link } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from './ui/dialog'
import { ScrollArea } from './ui/scroll-area'
import { SessionCard } from './SessionCard'
import { AddExternalSessionDialog } from './AddExternalSessionDialog'
import { useSession } from '../hooks/useSession'

export function SessionList() {
  const { sessions, createSession, startSession, deleteSession, adoptExternalSession } =
    useSession()

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isAddExternalOpen, setIsAddExternalOpen] = useState(false)
  const [newSessionName, setNewSessionName] = useState('')
  const [newSessionDir, setNewSessionDir] = useState('')

  const handleSelectDirectory = async () => {
    const dir = await window.electronAPI.selectDirectory()
    if (dir) {
      setNewSessionDir(dir)
    }
  }

  const handleCreateSession = async () => {
    if (!newSessionName.trim() || !newSessionDir.trim()) return

    const session = await createSession(newSessionName.trim(), newSessionDir.trim())
    setIsDialogOpen(false)
    setNewSessionName('')
    setNewSessionDir('')
    // Auto-start the session (opens terminal)
    startSession(session.id)
  }

  const handleAdoptExternal = async (externalSessionId: string, name: string) => {
    await adoptExternalSession(externalSessionId, name)
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b space-y-2">
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="w-full" size="sm">
              <Plus className="w-4 h-4 mr-2" />
              New Session
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Session</DialogTitle>
              <DialogDescription>
                Create a new Claude Code session with a working directory.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Session Name</label>
                <Input
                  placeholder="My Project"
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Working Directory</label>
                <div className="flex gap-2">
                  <Input
                    placeholder="/path/to/project"
                    value={newSessionDir}
                    onChange={(e) => setNewSessionDir(e.target.value)}
                    className="flex-1"
                  />
                  <Button variant="outline" size="icon" onClick={handleSelectDirectory}>
                    <FolderOpen className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleCreateSession}
                disabled={!newSessionName.trim() || !newSessionDir.trim()}
              >
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Button
          className="w-full"
          size="sm"
          variant="outline"
          onClick={() => setIsAddExternalOpen(true)}
        >
          <Link className="w-4 h-4 mr-2" />
          Add Existing Session
        </Button>

        <AddExternalSessionDialog
          open={isAddExternalOpen}
          onOpenChange={setIsAddExternalOpen}
          onAdopt={handleAdoptExternal}
        />
      </div>

      <ScrollArea className="flex-1">
        <div className="p-2 space-y-2">
          {sessions.filter((s) => !s.isExternal).length === 0 ? (
            <div className="text-center text-muted-foreground text-sm py-8">
              No sessions yet.
              <br />
              Create one or add an existing session.
            </div>
          ) : (
            sessions
              .filter((s) => !s.isExternal)
              .map((session) => (
                <SessionCard
                  key={session.id}
                  session={session}
                  onOpenTerminal={() => startSession(session.id)}
                  onDelete={() => deleteSession(session.id)}
                />
              ))
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
