import { useState, useEffect } from 'react'
import { Settings, Terminal as TerminalIcon } from 'lucide-react'
import { Button } from './components/ui/button'
import { Separator } from './components/ui/separator'
import { SessionList } from './components/SessionList'
import { Terminal } from './components/Terminal'
import { TaskProgress } from './components/TaskProgress'
import { SettingsPanel } from './components/SettingsPanel'
import { ResizablePanel } from './components/ResizablePanel'
import { useSession } from './hooks/useSession'
import { useSettingsStore } from './stores/settingsStore'

function App() {
  const { selectedSession, selectedSessionId, selectedOutputs, selectedTodos, sendInput } =
    useSession()
  const { loadSettings, settings } = useSettingsStore()
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  // Apply theme
  useEffect(() => {
    const root = document.documentElement
    if (settings.theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      root.classList.toggle('dark', prefersDark)
    } else {
      root.classList.toggle('dark', settings.theme === 'dark')
    }
  }, [settings.theme])

  const handleSendInput = (input: string) => {
    if (selectedSessionId) {
      sendInput(selectedSessionId, input)
    }
  }

  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      {/* Title Bar (macOS-style draggable area) */}
      <div className="h-12 bg-background border-b flex items-center justify-between px-4 app-drag-region">
        <div className="flex items-center gap-2 pl-16">
          <TerminalIcon className="w-5 h-5 text-primary" />
          <span className="font-semibold">Claude Code Manager</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSettingsOpen(true)}
          className="no-drag"
        >
          <Settings className="w-5 h-5" />
        </Button>
      </div>

      <ResizablePanel
        defaultLeftWidth={288}
        minLeftWidth={200}
        maxLeftWidth={500}
        leftPanel={<SessionList />}
        rightPanel={
          <>
            {/* Session Header */}
            {selectedSession && (
              <div className="h-10 border-b flex items-center px-4 bg-muted/30">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      selectedSession.status === 'running'
                        ? 'bg-green-500'
                        : selectedSession.status === 'error'
                          ? 'bg-red-500'
                          : 'bg-gray-500'
                    }`}
                  />
                  <span className="font-medium">{selectedSession.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {selectedSession.workingDirectory}
                  </span>
                </div>
              </div>
            )}

            {/* Terminal */}
            <div className="flex-1 overflow-hidden">
              <Terminal
                sessionId={selectedSessionId}
                outputs={selectedOutputs}
                onSendInput={handleSendInput}
                isRunning={selectedSession?.status === 'running'}
              />
            </div>

            {/* Task Progress */}
            {selectedTodos.length > 0 && <TaskProgress todos={selectedTodos} />}
          </>
        }
      />

      {/* Status Bar */}
      <div className="h-6 bg-primary text-primary-foreground flex items-center px-4 text-xs">
        <span>Claude Code Manager v1.0.0</span>
        <Separator orientation="vertical" className="mx-3 h-4 bg-primary-foreground/30" />
        <span>
          {selectedSession
            ? `${selectedSession.name} - ${selectedSession.status}`
            : 'No session selected'}
        </span>
      </div>

      {/* Settings Panel */}
      <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}

export default App
