# テスト規約

## テストスタック

- **Vitest**: テストランナー
- **React Testing Library**: コンポーネントテスト
- **jsdom**: DOM シミュレーション

## ファイル配置

```
tests/
├── main/
│   └── services/
│       ├── SessionManager.test.ts
│       ├── SettingsStore.test.ts
│       └── ...
└── renderer/
    ├── components/
    │   ├── SessionCard.test.tsx
    │   └── ...
    ├── stores/
    │   └── sessionStore.test.ts
    └── setup.ts
```

## 命名規則

- テストファイル: `*.test.ts` または `*.test.tsx`
- describe: 対象のクラス/関数/コンポーネント名
- it/test: 期待する動作を説明

```typescript
describe('SessionManager', () => {
  describe('createSession', () => {
    it('should create a new session with the given name', () => {
      // ...
    })

    it('should generate a unique ID for each session', () => {
      // ...
    })
  })
})
```

## Main Process テスト

### サービステスト

```typescript
// src/main/services/SessionManager.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { SessionManager } from './SessionManager'

// モック
vi.mock('fs')
vi.mock('electron', () => ({
  BrowserWindow: vi.fn()
}))

describe('SessionManager', () => {
  let sessionManager: SessionManager
  let mockSettingsStore: any
  let mockMainWindow: any

  beforeEach(() => {
    mockSettingsStore = {
      get: vi.fn(() => ({ maxHistoryItems: 1000 }))
    }
    mockMainWindow = {
      webContents: {
        send: vi.fn()
      }
    }
    sessionManager = new SessionManager(mockSettingsStore, mockMainWindow)
  })

  describe('createSession', () => {
    it('should create a session with correct properties', () => {
      const session = sessionManager.createSession('Test', '/path/to/dir')

      expect(session).toMatchObject({
        name: 'Test',
        workingDirectory: '/path/to/dir',
        status: 'stopped'
      })
      expect(session.id).toBeDefined()
    })
  })
})
```

## Renderer Process テスト

### コンポーネントテスト

```typescript
// src/renderer/components/SessionCard.test.tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SessionCard } from './SessionCard'

describe('SessionCard', () => {
  const mockSession = {
    id: '1',
    name: 'Test Session',
    workingDirectory: '/test',
    status: 'stopped' as const,
    claudeState: 'stopped' as const,
    createdAt: '2024-01-01',
    lastActiveAt: '2024-01-01'
  }

  it('should render session name', () => {
    render(<SessionCard session={mockSession} onSelect={vi.fn()} />)

    expect(screen.getByText('Test Session')).toBeInTheDocument()
  })

  it('should call onSelect when clicked', () => {
    const onSelect = vi.fn()
    render(<SessionCard session={mockSession} onSelect={onSelect} />)

    fireEvent.click(screen.getByRole('button'))

    expect(onSelect).toHaveBeenCalledWith('1')
  })

  it('should show running indicator when session is running', () => {
    const runningSession = { ...mockSession, status: 'running' as const }
    render(<SessionCard session={runningSession} onSelect={vi.fn()} />)

    expect(screen.getByTestId('status-indicator')).toHaveClass('bg-green-500')
  })
})
```

### Zustand ストアテスト

```typescript
// src/renderer/stores/sessionStore.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useSessionStore } from './sessionStore'

// electronAPI モック
vi.stubGlobal('window', {
  electronAPI: {
    createSession: vi.fn(),
    getSessions: vi.fn()
  }
})

describe('sessionStore', () => {
  beforeEach(() => {
    // ストアをリセット
    useSessionStore.setState({
      sessions: [],
      selectedSessionId: null
    })
  })

  describe('selectSession', () => {
    it('should update selectedSessionId', () => {
      useSessionStore.getState().selectSession('session-1')

      expect(useSessionStore.getState().selectedSessionId).toBe('session-1')
    })
  })

  describe('createSession', () => {
    it('should add new session to the list', async () => {
      const mockSession = { id: '1', name: 'Test' }
      vi.mocked(window.electronAPI.createSession).mockResolvedValue(mockSession)

      await useSessionStore.getState().createSession('Test', '/path')

      expect(useSessionStore.getState().sessions).toContainEqual(mockSession)
    })
  })
})
```

## テストパターン

### Arrange-Act-Assert

```typescript
it('should update session status', () => {
  // Arrange: 準備
  const session = createMockSession()
  sessionManager.addSession(session)

  // Act: 実行
  sessionManager.updateSession(session.id, { status: 'running' })

  // Assert: 検証
  expect(sessionManager.getSession(session.id)?.status).toBe('running')
})
```

### 非同期テスト

```typescript
it('should load sessions from API', async () => {
  // Arrange
  const mockSessions = [createMockSession()]
  vi.mocked(window.electronAPI.getSessions).mockResolvedValue(mockSessions)

  // Act
  await useSessionStore.getState().loadSessions()

  // Assert
  expect(useSessionStore.getState().sessions).toEqual(mockSessions)
})
```

### エラーケース

```typescript
it('should handle API errors gracefully', async () => {
  // Arrange
  vi.mocked(window.electronAPI.startSession).mockRejectedValue(new Error('Failed'))

  // Act
  const result = await useSessionStore.getState().startSession('invalid-id')

  // Assert
  expect(result).toBe(false)
})
```

## コマンド

```bash
# フォーマット・リント・テスト（コード修正後は必ず実行）
npm run fmt && npm run lint && npm run test

# 個別実行
npm run fmt          # Prettier でフォーマット
npm run fmt:check    # フォーマットチェックのみ
npm run lint         # ESLint でコード検査
npm run lint:fix     # ESLint で自動修正
npm run test         # 全テスト実行
npm run test:watch   # ウォッチモード
npm run test:coverage  # カバレッジ計測

# 特定ファイル
npm run test -- SessionManager.test.ts
```

## コード修正後の必須手順

コードを修正したら、**必ず**以下を実行すること:

```bash
npm run fmt && npm run lint && npm run test
```

エラーや警告がある場合は修正してからコミットすること。

## 注意事項

- Electron API のモックは必須
- DOM 操作テストは jsdom 環境で実行
- 非同期テストは必ず `await` を使用
- テストは独立して実行できるように `beforeEach` でリセット
- `@ts-ignore` は使用せず `@ts-expect-error` を使用（理由をコメントで記載）
