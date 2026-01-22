import { BrowserWindow, Notification } from 'electron'
import { v4 as uuidv4 } from 'uuid'
import { execSync } from 'child_process'
import { SettingsStore } from './SettingsStore'
import { ExternalSessionDetector } from './ExternalSessionDetector'
import { TerminalLauncher } from './TerminalLauncher'
import * as fs from 'fs'
import * as path from 'path'
import type {
  SessionInfo,
  SessionOutput,
  TodoItem,
  ClaudeState,
  ExternalSession
} from '../../shared/types'

// Re-export types for consumers
export type { SessionInfo, SessionOutput, TodoItem, ClaudeState }

interface SessionData {
  info: SessionInfo
  outputHistory: SessionOutput[]
}

// Log entry types for Claude session logs
interface TextContent {
  type: 'text'
  text: string
}

interface LogEntry {
  type: string
  message?: {
    content: TextContent[] | string
  }
}

export class SessionManager {
  private sessions: Map<string, SessionData> = new Map()
  private externalSessions: Map<string, SessionInfo> = new Map()
  // Track adopted external session IDs (external-{pid} -> managed session id)
  private adoptedExternalIds: Set<string> = new Set()
  private mainWindow: BrowserWindow
  private settingsStore: SettingsStore
  private historyDir: string
  private externalDetector: ExternalSessionDetector
  private terminalLauncher: TerminalLauncher
  private logWatchers: Map<string, fs.FSWatcher> = new Map()

  constructor(settingsStore: SettingsStore, mainWindow: BrowserWindow) {
    this.settingsStore = settingsStore
    this.mainWindow = mainWindow
    this.historyDir = path.join(process.env.HOME || '', '.claude-code-manager', 'history')
    this.terminalLauncher = new TerminalLauncher()

    // Ensure history directory exists
    if (!fs.existsSync(this.historyDir)) {
      fs.mkdirSync(this.historyDir, { recursive: true })
    }

    // Load saved sessions
    this.loadSessions()

    // Setup external session detection
    this.externalDetector = new ExternalSessionDetector()
    this.setupExternalSessionDetection()
  }

  private setupExternalSessionDetection(): void {
    this.externalDetector.on('sessions-updated', (sessions: ExternalSession[]) => {
      // Fire-and-forget pattern with error handling
      void this.updateExternalSessions(sessions).catch((error) => {
        console.error('Failed to update external sessions:', error)
      })
      void this.updateManagedSessionsState(sessions).catch((error) => {
        console.error('Failed to update managed sessions state:', error)
      })
    })

    this.externalDetector.on('session-started', (session: ExternalSession) => {
      this.mainWindow.webContents.send('external-session:started', session)
    })

    this.externalDetector.on('session-ended', (session: ExternalSession) => {
      this.mainWindow.webContents.send('external-session:ended', session)
      // Update managed sessions if this was a tracked session
      this.handleExternalSessionEnded(session.workingDirectory)
      // Remove from adopted set
      this.adoptedExternalIds.delete(`external-${session.pid}`)
    })

    // Start polling for external sessions
    this.externalDetector.startPolling(3000)
  }

  // Update Claude state for managed sessions based on detected external processes
  private async updateManagedSessionsState(externalSessions: ExternalSession[]): Promise<void> {
    // Create maps for lookup
    const externalByPid = new Map<number, ExternalSession>()
    // Group external sessions by directory (multiple processes can be in same directory)
    const externalByDir = new Map<string, ExternalSession[]>()
    for (const ext of externalSessions) {
      externalByPid.set(ext.pid, ext)
      const dirExternals = externalByDir.get(ext.workingDirectory) || []
      dirExternals.push(ext)
      externalByDir.set(ext.workingDirectory, dirExternals)
    }

    // Track which external PIDs have been matched to avoid double-assignment
    const matchedPids = new Set<number>()

    // First pass: match sessions that already have PID
    for (const session of this.sessions.values()) {
      if (session.info.pid) {
        const ext = externalByPid.get(session.info.pid)
        if (ext) {
          matchedPids.add(ext.pid)
          this.updateSessionFromExternal(session, ext)
        } else if (session.info.status === 'running') {
          // PID no longer exists - session has stopped
          this.markSessionStopped(session)
        }
      }
    }

    // Second pass: match sessions without PID using working directory
    for (const session of this.sessions.values()) {
      if (!session.info.pid && session.info.status === 'running') {
        const dirExternals = externalByDir.get(session.info.workingDirectory) || []
        // Find an unmatched external session for this directory
        const unmatchedExt = dirExternals.find((ext) => !matchedPids.has(ext.pid))
        if (unmatchedExt) {
          matchedPids.add(unmatchedExt.pid)
          session.info.pid = unmatchedExt.pid
          this.updateSessionFromExternal(session, unmatchedExt)
        } else {
          // No matching external session found - mark as stopped
          this.markSessionStopped(session)
        }
      }
    }
  }

  private updateSessionFromExternal(session: SessionData, ext: ExternalSession): void {
    let needsSave = false

    // Update session name to repo (branch) format
    const repoName = path.basename(session.info.workingDirectory)
    const newName = ext.gitBranch ? `${repoName} (${ext.gitBranch})` : repoName
    if (session.info.name !== newName) {
      session.info.name = newName
      needsSave = true
    }

    // Update latest prompt only if sessionId is available (to avoid showing wrong session's prompt)
    if (ext.sessionId) {
      const latestPrompt = this.externalDetector.getLatestUserPrompt(
        session.info.workingDirectory,
        ext.sessionId
      )
      if (latestPrompt && session.info.latestPrompt !== latestPrompt) {
        session.info.latestPrompt = latestPrompt
        needsSave = true
      }
    }

    if (session.info.status !== 'running') {
      session.info.status = 'running'
      session.info.pid = ext.pid
      session.info.lastActiveAt = new Date().toISOString()
      if (session.info.claudeState === 'stopped') {
        session.info.claudeState = 'idle'
      }
      needsSave = true
      this.notifyStatusChange(session.info.id, 'running', session.info.claudeState)
    } else if (session.info.pid !== ext.pid) {
      session.info.pid = ext.pid
      needsSave = true
    }

    if (needsSave) {
      this.saveSessions()
    }
  }

  private markSessionStopped(session: SessionData): void {
    session.info.status = 'stopped'
    session.info.claudeState = 'stopped'
    session.info.pid = undefined
    session.info.lastActiveAt = new Date().toISOString()
    this.notifyStatusChange(session.info.id, 'stopped', 'stopped')
    this.saveSessions()
  }

  private async updateExternalSessions(sessions: ExternalSession[]): Promise<void> {
    // Save old states before clearing
    const oldStates = new Map<string, ClaudeState>()
    for (const [id, session] of this.externalSessions) {
      oldStates.set(id, session.claudeState)
    }

    // Clear old external sessions
    this.externalSessions.clear()

    // Stop old log watchers
    for (const watcher of this.logWatchers.values()) {
      watcher.close()
    }
    this.logWatchers.clear()

    // Add new external sessions
    for (const ext of sessions) {
      const id = `external-${ext.pid}`

      // Get latest prompt only if sessionId is available (to avoid showing wrong session's prompt)
      const latestPrompt = ext.sessionId
        ? this.externalDetector.getLatestUserPrompt(ext.workingDirectory, ext.sessionId)
        : null

      // Use repository name + branch for session name
      const repoName = path.basename(ext.workingDirectory)
      const name = ext.gitBranch ? `${repoName} (${ext.gitBranch})` : repoName

      // Get existing state if available (from previous poll or hooks)
      const claudeState = oldStates.get(id) || 'idle'

      const info: SessionInfo = {
        id,
        name,
        workingDirectory: ext.workingDirectory,
        status: 'running',
        claudeState,
        createdAt: ext.lastModified || new Date().toISOString(),
        lastActiveAt: ext.lastModified || new Date().toISOString(),
        isExternal: true,
        pid: ext.pid,
        firstPrompt: ext.firstPrompt,
        latestPrompt: latestPrompt || undefined
      }

      this.externalSessions.set(id, info)

      // Setup log watching for this session (fire-and-forget)
      void this.setupLogWatcher(id, ext.workingDirectory).catch((error) => {
        console.warn(`Failed to setup log watcher for ${id}:`, error)
      })
    }

    // Notify renderer
    this.mainWindow.webContents.send('external-sessions:updated', this.getExternalSessions())
  }

  private async setupLogWatcher(sessionId: string, workingDirectory: string): Promise<void> {
    const watcher = await this.externalDetector.watchSessionLog(workingDirectory, (data) => {
      // Parse the JSONL data and extract relevant info
      try {
        const lines = data.trim().split('\n')
        for (const line of lines) {
          if (!line) continue
          const entry = JSON.parse(line)
          // Extract assistant messages or tool outputs
          if (entry.type === 'assistant' || entry.type === 'tool_result') {
            this.mainWindow.webContents.send('session:output', {
              sessionId,
              type: 'stdout',
              data: this.formatLogEntry(entry),
              timestamp: new Date().toISOString()
            })
          }
        }
      } catch (error) {
        // Send raw data if parsing fails
        console.warn('Failed to parse log entry as JSON:', error)
        this.mainWindow.webContents.send('session:output', {
          sessionId,
          type: 'stdout',
          data,
          timestamp: new Date().toISOString()
        })
      }
    })

    if (watcher) {
      this.logWatchers.set(sessionId, watcher)
    }
  }

  private formatLogEntry(entry: LogEntry): string {
    if (entry.type === 'assistant' && entry.message?.content) {
      const content = entry.message.content
      if (Array.isArray(content)) {
        return content
          .filter((c): c is TextContent => c.type === 'text')
          .map((c) => c.text)
          .join('\n')
      }
      return String(content)
    }
    return JSON.stringify(entry, null, 2)
  }

  getExternalSessions(): SessionInfo[] {
    return Array.from(this.externalSessions.values())
  }

  async readExternalSessionLog(sessionId: string): Promise<string[]> {
    const session = this.externalSessions.get(sessionId)
    if (!session) {
      return []
    }
    return this.externalDetector.readSessionLog(session.workingDirectory, 100)
  }

  createSession(name: string, workingDirectory: string): SessionInfo {
    const id = uuidv4()
    const now = new Date().toISOString()

    const info: SessionInfo = {
      id,
      name,
      workingDirectory,
      status: 'stopped',
      claudeState: 'stopped',
      createdAt: now,
      lastActiveAt: now
    }

    this.sessions.set(id, {
      info,
      outputHistory: []
    })

    this.saveSessions()
    return info
  }

  async startSession(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return false
    }

    // If session is already running, show the terminal with the specific tab
    if (session.info.status === 'running') {
      if (session.info.pid) {
        return this.terminalLauncher.showTerminalWithPid(session.info.pid)
      }
      return this.terminalLauncher.showTerminal()
    }

    // Launch claude in a new terminal window
    const launched = await this.terminalLauncher.launchInTerminal(
      session.info.workingDirectory,
      'claude'
    )

    if (launched) {
      // The session will be detected by ExternalSessionDetector
      // For now, mark it as running (will be confirmed when detected)
      session.info.status = 'running'
      session.info.claudeState = 'idle'
      session.info.lastActiveAt = new Date().toISOString()
      this.notifyStatusChange(sessionId, 'running', 'idle')
      this.saveSessions()

      // Setup log watching for this working directory
      await this.setupLogWatcher(sessionId, session.info.workingDirectory)
    }

    return launched
  }

  async launchInTerminal(workingDirectory: string): Promise<boolean> {
    return this.terminalLauncher.launchInTerminal(workingDirectory, 'claude')
  }

  stopSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return false
    }

    // For terminal-based sessions, we cannot directly stop the process
    // The user must close the terminal manually
    // Just update the status tracking
    session.info.status = 'stopped'
    session.info.claudeState = 'stopped'
    session.info.lastActiveAt = new Date().toISOString()
    this.notifyStatusChange(sessionId, 'stopped', 'stopped')
    this.saveSessions()

    // Close log watcher
    const watcher = this.logWatchers.get(sessionId)
    if (watcher) {
      watcher.close()
      this.logWatchers.delete(sessionId)
    }

    return true
  }

  async restartSession(sessionId: string): Promise<boolean> {
    // For terminal-based sessions, just launch a new terminal
    const session = this.sessions.get(sessionId)
    if (!session) {
      return false
    }

    return this.startSession(sessionId)
  }

  // Adopt an external session into managed sessions
  adoptExternalSession(externalSessionId: string, name?: string): SessionInfo | null {
    const externalSession = this.externalSessions.get(externalSessionId)
    if (!externalSession) {
      return null
    }

    // Check if already adopted
    if (this.adoptedExternalIds.has(externalSessionId)) {
      // Find the existing managed session
      for (const session of this.sessions.values()) {
        if (
          session.info.workingDirectory === externalSession.workingDirectory &&
          session.info.status === 'running'
        ) {
          return session.info
        }
      }
    }

    // Create a new managed session from the external one
    const id = uuidv4()
    const now = new Date().toISOString()

    const info: SessionInfo = {
      id,
      name: name || externalSession.name,
      workingDirectory: externalSession.workingDirectory,
      status: 'running',
      claudeState: externalSession.claudeState || 'idle',
      createdAt: now,
      lastActiveAt: now,
      pid: externalSession.pid,
      firstPrompt: externalSession.firstPrompt,
      adoptedFromExternal: true
    }

    this.sessions.set(id, {
      info,
      outputHistory: []
    })

    // Track the adoption
    this.adoptedExternalIds.add(externalSessionId)

    // Setup log watching (fire-and-forget)
    void this.setupLogWatcher(id, info.workingDirectory).catch((error) => {
      console.warn(`Failed to setup log watcher for adopted session ${id}:`, error)
    })

    this.saveSessions()
    return info
  }

  // Get external sessions that haven't been adopted
  getUnmanagedExternalSessions(): SessionInfo[] {
    const unmanagedSessions: SessionInfo[] = []

    // Collect all PIDs that are already managed
    const managedPids = new Set<number>()
    for (const managed of this.sessions.values()) {
      if (managed.info.pid && managed.info.status === 'running') {
        managedPids.add(managed.info.pid)
      }
    }

    for (const [id, session] of this.externalSessions) {
      // Check if this external session is already adopted by ID
      if (this.adoptedExternalIds.has(id)) {
        continue
      }

      // Check if this PID is already managed
      if (session.pid && managedPids.has(session.pid)) {
        continue
      }

      unmanagedSessions.push(session)
    }

    return unmanagedSessions
  }

  // Refresh external sessions by triggering immediate detection
  async refreshExternalSessions(): Promise<SessionInfo[]> {
    const sessions = await this.externalDetector.detectRunningSessions()
    await this.updateExternalSessions(sessions)
    return this.getUnmanagedExternalSessions()
  }

  deleteSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return false
    }

    // Close log watcher if exists
    const watcher = this.logWatchers.get(sessionId)
    if (watcher) {
      watcher.close()
      this.logWatchers.delete(sessionId)
    }

    // Delete history file
    const historyFile = path.join(this.historyDir, `${sessionId}.json`)
    if (fs.existsSync(historyFile)) {
      fs.unlinkSync(historyFile)
    }

    this.sessions.delete(sessionId)
    this.saveSessions()
    return true
  }

  getSession(sessionId: string): SessionInfo | null {
    const session = this.sessions.get(sessionId)
    return session ? session.info : null
  }

  /**
   * Update session name
   */
  updateSessionName(sessionId: string, name: string): SessionInfo | null {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return null
    }

    session.info.name = name
    session.info.lastActiveAt = new Date().toISOString()
    this.saveSessions()

    // Notify renderer
    this.mainWindow.webContents.send('session:status-change', {
      sessionId,
      status: session.info.status,
      claudeState: session.info.claudeState,
      name: session.info.name
    })

    return session.info
  }

  /**
   * Get latest user prompt from session log
   */
  getLatestPrompt(sessionId: string): string | null {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return null
    }

    return this.externalDetector.getLatestUserPrompt(session.info.workingDirectory)
  }

  /**
   * Refresh latest prompt for a session and update the session info
   */
  refreshLatestPrompt(sessionId: string): SessionInfo | null {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return null
    }

    const latestPrompt = this.externalDetector.getLatestUserPrompt(session.info.workingDirectory)
    if (latestPrompt) {
      session.info.latestPrompt = latestPrompt
    }

    return session.info
  }

  getAllSessions(): SessionInfo[] {
    const internal = Array.from(this.sessions.values()).map((s) => s.info)
    const external = this.getExternalSessions()
    return [...internal, ...external]
  }

  sendInput(sessionId: string, input: string): boolean {
    // For terminal-based sessions, we cannot send input directly
    // The user must interact with the terminal
    console.log(`Input for session ${sessionId}: ${input}`)
    return false
  }

  getSessionHistory(sessionId: string): SessionOutput[] {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return []
    }

    // Load from file if history is empty
    if (session.outputHistory.length === 0) {
      const historyFile = path.join(this.historyDir, `${sessionId}.json`)
      if (fs.existsSync(historyFile)) {
        try {
          const data = fs.readFileSync(historyFile, 'utf-8')
          session.outputHistory = JSON.parse(data)
        } catch (error) {
          console.error(`Failed to load history for session ${sessionId}:`, error)
        }
      }
    }

    return session.outputHistory
  }

  searchHistory(query: string): SessionOutput[] {
    const results: SessionOutput[] = []
    const lowerQuery = query.toLowerCase()

    for (const session of this.sessions.values()) {
      for (const output of session.outputHistory) {
        if (output.data.toLowerCase().includes(lowerQuery)) {
          results.push(output)
        }
      }
    }

    return results
  }

  clearHistory(sessionId?: string): boolean {
    if (sessionId) {
      const session = this.sessions.get(sessionId)
      if (session) {
        session.outputHistory = []
        const historyFile = path.join(this.historyDir, `${sessionId}.json`)
        if (fs.existsSync(historyFile)) {
          fs.unlinkSync(historyFile)
        }
      }
    } else {
      // Clear all history
      for (const session of this.sessions.values()) {
        session.outputHistory = []
      }
      // Delete all history files
      const files = fs.readdirSync(this.historyDir)
      for (const file of files) {
        fs.unlinkSync(path.join(this.historyDir, file))
      }
    }
    return true
  }

  stopAllSessions(): void {
    // For terminal-based sessions, we just clean up our tracking
    // The actual terminal processes continue running

    // Stop external session detection
    this.externalDetector.stopPolling()

    // Close all log watchers
    for (const watcher of this.logWatchers.values()) {
      watcher.close()
    }
    this.logWatchers.clear()
  }

  private handleOutput(sessionId: string, type: 'stdout' | 'stderr', data: string): void {
    const session = this.sessions.get(sessionId)
    if (!session) return

    const output: SessionOutput = {
      sessionId,
      type,
      data,
      timestamp: new Date().toISOString()
    }

    // Add to history
    session.outputHistory.push(output)

    // Keep history limited
    const maxHistory = this.settingsStore.get().maxHistoryItems || 10000
    if (session.outputHistory.length > maxHistory) {
      session.outputHistory = session.outputHistory.slice(-maxHistory)
    }

    // Save history periodically
    if (this.settingsStore.get().autoSaveHistory) {
      this.saveSessionHistory(sessionId)
    }

    // Send to renderer
    this.mainWindow.webContents.send('session:output', output)
  }

  // Handle when an external session ends (detected by polling)
  handleExternalSessionEnded(workingDirectory: string): void {
    // Find any managed sessions with this working directory
    for (const session of this.sessions.values()) {
      if (session.info.workingDirectory === workingDirectory && session.info.status === 'running') {
        session.info.status = 'stopped'
        session.info.claudeState = 'stopped'
        session.info.lastActiveAt = new Date().toISOString()
        this.notifyStatusChange(session.info.id, 'stopped', 'stopped')
        this.saveSessions()

        // Show notification if enabled
        const settings = this.settingsStore.get()
        if (settings.notificationsEnabled) {
          if (Notification.isSupported()) {
            new Notification({
              title: 'Session Ended',
              body: `Session "${session.info.name}" has ended`
            }).show()
          }
        }
      }
    }
  }

  private handleTodoUpdate(sessionId: string, todos: TodoItem[]): void {
    this.mainWindow.webContents.send('session:todo-update', { sessionId, todos })
  }

  private notifyStatusChange(sessionId: string, status: string, claudeState?: ClaudeState): void {
    this.mainWindow.webContents.send('session:status-change', { sessionId, status, claudeState })
  }

  /**
   * Show desktop notification based on Claude state change
   */
  private showStateChangeNotification(
    sessionName: string,
    previousState: ClaudeState,
    newState: ClaudeState
  ): void {
    const settings = this.settingsStore.get()
    if (!settings.notificationsEnabled || !Notification.isSupported()) {
      return
    }

    let title: string | null = null
    let body: string | null = null

    // Notification for awaiting confirmation (user input needed)
    if (newState === 'awaiting_confirmation') {
      title = 'Awaiting Confirmation'
      body = `"${sessionName}" needs your input`
    }
    // Notification for task completion (working -> idle)
    else if (previousState === 'working' && newState === 'idle') {
      title = 'Task Completed'
      body = `"${sessionName}" has completed the task`
    }

    if (title && body) {
      new Notification({
        title,
        body
      }).show()
    }
  }

  private saveSessionHistory(sessionId: string): void {
    const session = this.sessions.get(sessionId)
    if (!session) return

    const historyFile = path.join(this.historyDir, `${sessionId}.json`)
    fs.writeFileSync(historyFile, JSON.stringify(session.outputHistory, null, 2))
  }

  private saveSessions(): void {
    const sessionsFile = path.join(this.historyDir, 'sessions.json')
    const sessionsData = Array.from(this.sessions.values()).map((s) => s.info)
    fs.writeFileSync(sessionsFile, JSON.stringify(sessionsData, null, 2))
  }

  private loadSessions(): void {
    const sessionsFile = path.join(this.historyDir, 'sessions.json')
    if (fs.existsSync(sessionsFile)) {
      try {
        const data = fs.readFileSync(sessionsFile, 'utf-8')
        const sessionsData: SessionInfo[] = JSON.parse(data)
        for (const info of sessionsData) {
          // Check if the saved PID is still running
          if (info.pid && this.isProcessRunning(info.pid)) {
            // Process is still running, keep status
            info.status = 'running'
            // Keep claudeState as is, or default to idle
            if (info.claudeState === 'stopped') {
              info.claudeState = 'idle'
            }
          } else {
            // Process is not running, reset to stopped
            info.status = 'stopped'
            info.claudeState = 'stopped'
            info.pid = undefined
          }
          this.sessions.set(info.id, {
            info,
            outputHistory: []
          })
        }
      } catch (error) {
        console.error('Failed to load sessions from file:', error)
      }
    }
  }

  /**
   * Check if a process with the given PID is running
   */
  private isProcessRunning(pid: number): boolean {
    try {
      // Use ps to check if the process exists and is a claude process
      const result = execSync(`ps -p ${pid} -o comm=`, { encoding: 'utf-8' }).trim()
      return result.includes('claude')
    } catch {
      // Process doesn't exist
      return false
    }
  }

  // Handle state notification from hooks
  handleStateNotification(notification: {
    pid: number
    workingDirectory: string
    state: ClaudeState
    matcher: string
    message?: string
    timestamp: string
  }): void {
    console.log('Received state notification:', notification)

    // Map matcher to ClaudeState
    let newState: ClaudeState = 'idle'
    switch (notification.matcher) {
      case 'idle_prompt':
      case 'Stop':
        // Claude finished responding or is idle
        newState = 'idle'
        break
      case 'SessionEnd':
        // Session ended
        newState = 'stopped'
        break
      case 'permission_prompt':
      case 'tool_permission_prompt':
      case 'user_question_prompt':
      case 'elicitation_dialog':
      case 'AskUserQuestion':
        newState = 'awaiting_confirmation'
        break
      case 'PostToolUse':
      case 'PreToolUse':
      case 'UserPromptSubmit':
        // For tool use or user prompt submission, set to working state
        // (unless it's AskUserQuestion which is handled above)
        newState = 'working'
        break
      default:
        newState = notification.state || 'idle'
    }

    // Find session by PID
    let foundSession: SessionData | undefined
    const normalizedNotificationDir = notification.workingDirectory.replace(/\/+$/, '')

    // First, check managed sessions by PID
    for (const session of this.sessions.values()) {
      if (session.info.pid === notification.pid) {
        // Verify working directory also matches (PID can be reused by OS)
        const normalizedSessionDir = session.info.workingDirectory.replace(/\/+$/, '')
        if (normalizedSessionDir === normalizedNotificationDir) {
          foundSession = session
        } else {
          // PID matches but directory doesn't - PID is stale, clear it
          console.warn(
            `PID ${notification.pid} matched session "${session.info.name}" but directory mismatch. ` +
              `Session: ${session.info.workingDirectory}, Notification: ${notification.workingDirectory}. Clearing stale PID.`
          )
          session.info.pid = undefined
        }
        break
      }
    }

    // If not found, check by working directory
    // Only consider sessions without PID set (to avoid assigning to wrong session)
    if (!foundSession) {
      const candidateSessions: SessionData[] = []

      for (const session of this.sessions.values()) {
        const normalizedSessionDir = session.info.workingDirectory.replace(/\/+$/, '')
        if (
          normalizedSessionDir === normalizedNotificationDir &&
          session.info.status === 'running' &&
          !session.info.pid // Only match sessions without PID
        ) {
          candidateSessions.push(session)
        }
      }

      // If multiple candidates, prefer the most recently started one
      if (candidateSessions.length > 0) {
        candidateSessions.sort((a, b) => {
          const timeA = new Date(a.info.lastActiveAt).getTime()
          const timeB = new Date(b.info.lastActiveAt).getTime()
          return timeB - timeA // Most recent first
        })
        foundSession = candidateSessions[0]
        foundSession.info.pid = notification.pid
      }
    }

    // Update the session state
    if (foundSession) {
      console.log(`Found session: ${foundSession.info.name} (id: ${foundSession.info.id})`)
      const previousState = foundSession.info.claudeState
      if (previousState !== newState) {
        console.log(`Updating claudeState: ${previousState} -> ${newState}`)
        foundSession.info.claudeState = newState
        foundSession.info.lastActiveAt = new Date().toISOString()

        // Handle SessionEnd - mark session as stopped
        if (newState === 'stopped') {
          foundSession.info.status = 'stopped'
          foundSession.info.pid = undefined
          this.notifyStatusChange(foundSession.info.id, 'stopped', newState)
        } else {
          foundSession.info.status = 'running'
          this.notifyStatusChange(foundSession.info.id, 'running', newState)
        }
        this.saveSessions()

        // Show notifications based on state change
        this.showStateChangeNotification(foundSession.info.name, previousState, newState)
      }
    } else {
      // Log for debugging when session is not found
      const managedSessions = Array.from(this.sessions.values()).map((s) => ({
        id: s.info.id,
        name: s.info.name,
        pid: s.info.pid,
        workingDirectory: s.info.workingDirectory,
        status: s.info.status
      }))
      console.log(
        `Session not found for notification. PID: ${notification.pid}, workDir: ${notification.workingDirectory}`
      )
      console.log('Current managed sessions:', JSON.stringify(managedSessions, null, 2))
    }

    // Also update external sessions
    const externalId = `external-${notification.pid}`
    const externalSession = this.externalSessions.get(externalId)
    if (externalSession && externalSession.claudeState !== newState) {
      const previousExternalState = externalSession.claudeState
      externalSession.claudeState = newState
      this.mainWindow.webContents.send('external-sessions:updated', this.getExternalSessions())

      // Show notification for external session if managed session was not found
      if (!foundSession) {
        this.showStateChangeNotification(externalSession.name, previousExternalState, newState)
      }
    }

    // Emit event for debugging/logging
    this.mainWindow.webContents.send('state-notification', notification)
  }
}
