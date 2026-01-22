import { useEffect, useRef, useState } from 'react'
import { Terminal as XTerm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { SessionOutput } from '../stores/sessionStore'
import { Input } from './ui/input'
import { Button } from './ui/button'
import { Send } from 'lucide-react'
import { catppuccinMochaTheme, defaultXtermConfig } from '../theme/xterm'

interface TerminalProps {
  sessionId: string | null
  outputs: SessionOutput[]
  onSendInput: (input: string) => void
  isRunning: boolean
}

export function Terminal({ sessionId, outputs, onSendInput, isRunning }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<XTerm | null>(null)
  const lastOutputLengthRef = useRef(0)
  const [inputValue, setInputValue] = useState('')

  // Initialize xterm
  useEffect(() => {
    if (!terminalRef.current) return

    const xterm = new XTerm({
      theme: catppuccinMochaTheme,
      ...defaultXtermConfig
    })

    const fitAddon = new FitAddon()
    xterm.loadAddon(fitAddon)
    xterm.open(terminalRef.current)
    fitAddon.fit()

    xtermRef.current = xterm

    // Handle resize
    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit()
    })
    resizeObserver.observe(terminalRef.current)

    return () => {
      resizeObserver.disconnect()
      xterm.dispose()
    }
  }, [])

  // Handle session change - clear terminal
  useEffect(() => {
    if (xtermRef.current) {
      xtermRef.current.clear()
      lastOutputLengthRef.current = 0
    }
  }, [sessionId])

  // Write new outputs to terminal
  useEffect(() => {
    if (!xtermRef.current) return

    // Only write new outputs
    const newOutputs = outputs.slice(lastOutputLengthRef.current)
    for (const output of newOutputs) {
      xtermRef.current.write(output.data)
    }
    lastOutputLengthRef.current = outputs.length
  }, [outputs])

  const handleSendInput = () => {
    if (!inputValue.trim()) return
    onSendInput(inputValue)
    setInputValue('')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSendInput()
    }
  }

  if (!sessionId) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a session to view output
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col">
      <div ref={terminalRef} className="flex-1 bg-[#1e1e2e]" />
      {isRunning && (
        <div className="p-2 border-t flex gap-2">
          <Input
            placeholder="Send input to Claude..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1"
          />
          <Button size="icon" onClick={handleSendInput}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
      )}
    </div>
  )
}
