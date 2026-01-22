/**
 * Shared type definitions for Main/Renderer processes
 * Main/Renderer 間で共有する型定義
 */

// Claude Code の状態
export type ClaudeState = 'working' | 'awaiting_confirmation' | 'idle' | 'stopped'

// セッション情報
export interface SessionInfo {
  id: string
  name: string
  workingDirectory: string
  status: 'stopped' | 'running' | 'error'
  claudeState: ClaudeState
  createdAt: string
  lastActiveAt: string
  isExternal?: boolean
  pid?: number
  firstPrompt?: string
  latestPrompt?: string // 最新のユーザープロンプト
  adoptedFromExternal?: boolean
}

// セッション出力
export interface SessionOutput {
  sessionId: string
  type: 'stdout' | 'stderr'
  data: string
  timestamp: string
}

// TODO アイテム
export interface TodoItem {
  content: string
  status: 'pending' | 'in_progress' | 'completed'
}

// アプリケーション設定
export interface Settings {
  defaultModel: string
  theme: 'dark' | 'light' | 'system'
  notificationsEnabled: boolean
  notificationSound: boolean
  autoSaveHistory: boolean
  maxHistoryItems: number
}

// デフォルト設定
export const defaultSettings: Settings = {
  defaultModel: 'claude-sonnet-4-20250514',
  theme: 'dark',
  notificationsEnabled: true,
  notificationSound: true,
  autoSaveHistory: true,
  maxHistoryItems: 10000
}

// 外部セッション（検出されたセッション）
export interface ExternalSession {
  pid: number
  workingDirectory: string
  tty: string
  startTime: string
  sessionId?: string
  firstPrompt?: string
  messageCount?: number
  lastModified?: string
  claudeState?: ClaudeState
  gitBranch?: string
}

// Claude セッションインデックス
export interface ClaudeSessionIndex {
  version: number
  entries: ClaudeSessionEntry[]
}

// Claude セッションエントリ
export interface ClaudeSessionEntry {
  sessionId: string
  fullPath: string
  fileMtime: number
  firstPrompt: string
  messageCount: number
  created: string
  modified: string
  gitBranch: string
  projectPath: string
  isSidechain: boolean
}

// 状態通知（hooks からの通知）
export interface StateNotification {
  pid: number
  workingDirectory: string
  state: ClaudeState
  matcher: string
  message?: string
  timestamp: string
}
