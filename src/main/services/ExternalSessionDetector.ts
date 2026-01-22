import { exec } from 'child_process'
import { promisify } from 'util'
import * as fs from 'fs'
import * as path from 'path'
import { EventEmitter } from 'events'
import type {
  ClaudeState,
  ExternalSession,
  ClaudeSessionIndex,
  ClaudeSessionEntry
} from '../../shared/types'

const execAsync = promisify(exec)

// Re-export types for consumers
export type { ClaudeState, ExternalSession, ClaudeSessionIndex, ClaudeSessionEntry }

export class ExternalSessionDetector extends EventEmitter {
  private claudeDir: string
  private pollInterval: NodeJS.Timeout | null = null
  private lastSessions: Map<number, ExternalSession> = new Map()

  constructor() {
    super()
    this.claudeDir = path.join(process.env.HOME || '', '.claude')
  }

  async detectRunningSessions(): Promise<ExternalSession[]> {
    const sessions: ExternalSession[] = []

    try {
      // Find running claude processes (excluding electron processes)
      const { stdout } = await execAsync("ps aux | grep -E '[c]laude$' | grep -v Electron")

      const lines = stdout
        .trim()
        .split('\n')
        .filter((l) => l.length > 0)

      for (const line of lines) {
        const session = await this.parseProcessLine(line)
        if (session) {
          sessions.push(session)
        }
      }
    } catch (error) {
      // No claude processes found - this is expected when none are running
      // Only log if it's an actual error (not empty result)
      if (error instanceof Error && !error.message.includes('Command failed')) {
        console.debug('Error detecting running sessions:', error.message)
      }
    }

    // Match sessions with session entries (handling multiple processes per directory)
    await this.matchSessionsWithEntries(sessions)

    return sessions
  }

  /**
   * Match detected processes with their corresponding session entries.
   * When multiple processes share the same directory, assign different session entries to each.
   * Uses process start time and session created time for accurate matching.
   */
  private async matchSessionsWithEntries(sessions: ExternalSession[]): Promise<void> {
    // Get process start times for all sessions
    const processStartTimes = new Map<number, Date>()
    for (const session of sessions) {
      const startTime = await this.getProcessStartTime(session.pid)
      if (startTime) {
        processStartTimes.set(session.pid, startTime)
      }
    }

    // Group sessions by working directory
    const byDirectory = new Map<string, ExternalSession[]>()
    for (const session of sessions) {
      const existing = byDirectory.get(session.workingDirectory) || []
      existing.push(session)
      byDirectory.set(session.workingDirectory, existing)
    }

    // For each directory, match processes with session entries based on timing
    for (const [workDir, dirSessions] of byDirectory) {
      const allEntries = this.getAllSessionEntries(workDir)
      if (allEntries.length === 0) continue

      // Track which entries have been assigned
      const usedEntryIds = new Set<string>()

      // For each process, find the session entry with created time closest to process start
      for (const session of dirSessions) {
        const processStart = processStartTimes.get(session.pid)
        if (!processStart) continue

        // Find the best matching entry (closest created time to process start, not yet used)
        let bestEntry: ClaudeSessionEntry | null = null
        let bestDiff = Infinity

        for (const entry of allEntries) {
          if (usedEntryIds.has(entry.sessionId)) continue

          // Skip entries with "No prompt" as they are likely empty sessions
          // Only use them as last resort
          const hasRealPrompt = entry.firstPrompt && entry.firstPrompt !== 'No prompt'

          const entryCreated = new Date(entry.created)
          // Only consider entries created before or within 1 minute after process start
          // (session is created shortly after process starts)
          const diff = entryCreated.getTime() - processStart.getTime()
          if (diff > 60000) continue // Skip entries created more than 1 min after process

          const absDiff = Math.abs(diff)
          // Prefer entries with real prompts - give them a big bonus
          const adjustedDiff = hasRealPrompt ? absDiff : absDiff + 1000000
          if (adjustedDiff < bestDiff) {
            bestDiff = adjustedDiff
            bestEntry = entry
          }
        }

        if (bestEntry) {
          session.sessionId = bestEntry.sessionId
          // Don't use "No prompt" as firstPrompt - treat it as empty
          session.firstPrompt =
            bestEntry.firstPrompt && bestEntry.firstPrompt !== 'No prompt'
              ? bestEntry.firstPrompt
              : undefined
          session.messageCount = bestEntry.messageCount
          session.lastModified = bestEntry.modified
          session.gitBranch = bestEntry.gitBranch
          usedEntryIds.add(bestEntry.sessionId)
        }
      }
    }
  }

  /**
   * Get the actual start time of a process
   */
  private async getProcessStartTime(pid: number): Promise<Date | null> {
    try {
      // Use ps with lstart to get the full start time
      const { stdout } = await execAsync(`ps -p ${pid} -o lstart=`)
      const timeStr = stdout.trim()
      if (!timeStr) return null

      // Parse the lstart format: "Wed Jan 21 11:46:03 2026"
      const parsed = new Date(timeStr)
      if (isNaN(parsed.getTime())) return null

      return parsed
    } catch {
      return null
    }
  }

  /**
   * Get all session entries for a working directory
   */
  private getAllSessionEntries(workingDirectory: string): ClaudeSessionEntry[] {
    const projectFolderName = workingDirectory.replace(/\//g, '-')
    const projectDir = path.join(this.claudeDir, 'projects', projectFolderName)
    const indexPath = path.join(projectDir, 'sessions-index.json')

    try {
      if (!fs.existsSync(indexPath)) {
        return []
      }

      const data = fs.readFileSync(indexPath, 'utf-8')
      const index: ClaudeSessionIndex = JSON.parse(data)

      return index.entries || []
    } catch (error) {
      console.debug(`Failed to read session entries for ${workingDirectory}:`, error)
      return []
    }
  }

  private async parseProcessLine(line: string): Promise<ExternalSession | null> {
    // Parse ps aux output
    // Format: USER PID %CPU %MEM VSZ RSS TTY STAT START TIME COMMAND
    const parts = line.trim().split(/\s+/)
    if (parts.length < 11) {
      return null
    }

    const pid = parseInt(parts[1], 10)
    const tty = parts[6]
    const startTime = parts[8]

    // Skip background/detached processes (TTY ??) - these are likely subprocesses
    if (tty === '??' || tty === '?') {
      return null
    }

    // Get working directory using lsof
    let workingDirectory = ''
    try {
      const { stdout } = await execAsync(`lsof -p ${pid} 2>/dev/null | grep cwd`)
      // Extract the path - it's the last column after the inode number
      // Format: COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME
      // The NAME (path) is at the end, after multiple spaces
      const trimmed = stdout.trim()
      // Find the path - it starts with /
      const pathMatch = trimmed.match(/\s(\/[^\s].*?)$/)
      if (pathMatch) {
        workingDirectory = pathMatch[1].trim()
      } else {
        // Alternative: split and get last non-empty part that starts with /
        const lsofParts = trimmed.split(/\s+/)
        for (let i = lsofParts.length - 1; i >= 0; i--) {
          if (lsofParts[i].startsWith('/')) {
            workingDirectory = lsofParts[i]
            break
          }
        }
      }
    } catch (error) {
      // lsof failed - process may have exited or permission denied
      console.debug(`Failed to get working directory for PID ${pid}:`, error)
    }

    if (!workingDirectory) {
      return null
    }

    // Session info will be filled in by matchSessionsWithEntries
    return {
      pid,
      workingDirectory,
      tty,
      startTime
    }
  }

  async watchSessionLog(
    workingDirectory: string,
    callback: (data: string) => void
  ): Promise<fs.FSWatcher | null> {
    const projectFolderName = workingDirectory.replace(/\//g, '-')
    const projectDir = path.join(this.claudeDir, 'projects', projectFolderName)
    const indexPath = path.join(projectDir, 'sessions-index.json')

    try {
      if (!fs.existsSync(indexPath)) {
        return null
      }

      const data = fs.readFileSync(indexPath, 'utf-8')
      const index: ClaudeSessionIndex = JSON.parse(data)

      if (!index.entries || index.entries.length === 0) {
        return null
      }

      // Get the most recent session's log file
      const sorted = index.entries.sort(
        (a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime()
      )
      const logPath = sorted[0].fullPath

      if (!fs.existsSync(logPath)) {
        return null
      }

      // Get current file size for tail-like behavior
      let lastSize = fs.statSync(logPath).size

      // Watch for changes
      const watcher = fs.watch(logPath, (eventType) => {
        if (eventType === 'change') {
          const currentSize = fs.statSync(logPath).size
          if (currentSize > lastSize) {
            // Read only the new content
            const stream = fs.createReadStream(logPath, {
              start: lastSize,
              end: currentSize - 1
            })
            let newContent = ''
            stream.on('data', (chunk) => {
              newContent += chunk.toString()
            })
            stream.on('end', () => {
              callback(newContent)
            })
            lastSize = currentSize
          }
        }
      })

      return watcher
    } catch (error) {
      console.warn(`Failed to setup log watcher for ${workingDirectory}:`, error)
      return null
    }
  }

  startPolling(intervalMs: number = 5000): void {
    if (this.pollInterval) {
      this.stopPolling()
    }

    const poll = async () => {
      const sessions = await this.detectRunningSessions()
      const currentPids = new Set(sessions.map((s) => s.pid))
      const previousPids = new Set(this.lastSessions.keys())

      // Detect new sessions
      for (const session of sessions) {
        if (!previousPids.has(session.pid)) {
          this.emit('session-started', session)
        }
      }

      // Detect ended sessions
      for (const pid of previousPids) {
        if (!currentPids.has(pid)) {
          const session = this.lastSessions.get(pid)
          if (session) {
            this.emit('session-ended', session)
          }
        }
      }

      // Update cache
      this.lastSessions.clear()
      for (const session of sessions) {
        this.lastSessions.set(session.pid, session)
      }

      this.emit('sessions-updated', sessions)
    }

    // Initial poll
    poll()

    // Set up interval
    this.pollInterval = setInterval(poll, intervalMs)
  }

  stopPolling(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval)
      this.pollInterval = null
    }
  }

  /**
   * Read the last N lines from a session log file
   */
  async readSessionLog(workingDirectory: string, maxLines: number = 100): Promise<string[]> {
    const projectFolderName = workingDirectory.replace(/\//g, '-')
    const projectDir = path.join(this.claudeDir, 'projects', projectFolderName)
    const indexPath = path.join(projectDir, 'sessions-index.json')

    try {
      if (!fs.existsSync(indexPath)) {
        return []
      }

      const data = fs.readFileSync(indexPath, 'utf-8')
      const index: ClaudeSessionIndex = JSON.parse(data)

      if (!index.entries || index.entries.length === 0) {
        return []
      }

      // Get the most recent session's log file
      const sorted = index.entries.sort(
        (a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime()
      )
      const logPath = sorted[0].fullPath

      if (!fs.existsSync(logPath)) {
        return []
      }

      // Read the log file and return last N lines
      const content = fs.readFileSync(logPath, 'utf-8')
      const lines = content.split('\n').filter((line) => line.trim().length > 0)

      return lines.slice(-maxLines)
    } catch (error) {
      console.debug(`Failed to read session log for ${workingDirectory}:`, error)
      return []
    }
  }

  /**
   * Get the latest user prompt from a session log
   * Claude's session log is JSONL format with messages
   * @param workingDirectory - The working directory to search in
   * @param sessionId - Optional specific session ID to get prompt from
   */
  getLatestUserPrompt(workingDirectory: string, sessionId?: string): string | null {
    const projectFolderName = workingDirectory.replace(/\//g, '-')
    const projectDir = path.join(this.claudeDir, 'projects', projectFolderName)
    const indexPath = path.join(projectDir, 'sessions-index.json')

    try {
      if (!fs.existsSync(indexPath)) {
        return null
      }

      const data = fs.readFileSync(indexPath, 'utf-8')
      const index: ClaudeSessionIndex = JSON.parse(data)

      if (!index.entries || index.entries.length === 0) {
        return null
      }

      let logPath: string

      if (sessionId) {
        // Find the specific session entry
        const entry = index.entries.find((e) => e.sessionId === sessionId)
        if (!entry) {
          return null
        }
        logPath = entry.fullPath
      } else {
        // Get the most recent session's log file
        const sorted = index.entries.sort(
          (a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime()
        )
        logPath = sorted[0].fullPath
      }

      if (!fs.existsSync(logPath)) {
        return null
      }

      // Read and parse JSONL to find the latest human message
      const content = fs.readFileSync(logPath, 'utf-8')
      const lines = content.split('\n').filter((line) => line.trim().length > 0)

      // Search from the end to find the latest human message
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const entry = JSON.parse(lines[i])
          // Claude's JSONL format uses "type": "human" for user messages
          if (entry.type === 'human' && entry.message) {
            // Extract text content from message
            if (typeof entry.message === 'string') {
              return entry.message
            }
            // Handle structured message format
            if (Array.isArray(entry.message)) {
              const textPart = entry.message.find(
                (m: { type: string; text?: string }) => m.type === 'text' && m.text
              )
              if (textPart) {
                return textPart.text
              }
            }
          }
        } catch {
          // Skip invalid JSON lines
          continue
        }
      }

      return null
    } catch (error) {
      console.debug(`Failed to get latest prompt for ${workingDirectory}:`, error)
      return null
    }
  }
}
