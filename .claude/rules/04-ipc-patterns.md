# IPC パターン規約

## チャンネル命名

### フォーマット

```
<domain>:<action>
```

### 既存チャンネル

#### Request-Response (Renderer → Main)

| チャンネル | 説明 |
|-----------|------|
| `session:create` | セッション作成 |
| `session:start` | セッション開始 |
| `session:stop` | セッション停止 |
| `session:restart` | セッション再起動 |
| `session:delete` | セッション削除 |
| `session:getAll` | 全セッション取得 |
| `session:get` | 特定セッション取得 |
| `session:input` | セッションへの入力送信 |
| `session:launchInTerminal` | ターミナルで起動 |
| `session:adoptExternal` | 外部セッションを採用 |
| `history:get` | セッション履歴取得 |
| `history:search` | 履歴検索 |
| `history:clear` | 履歴クリア |
| `external-sessions:getAll` | 全外部セッション取得 |
| `external-sessions:readLog` | 外部セッションログ読取 |
| `external-sessions:getUnmanaged` | 未採用外部セッション取得 |
| `settings:get` | 設定取得 |
| `settings:update` | 設定更新 |
| `settings:export` | 設定エクスポート |
| `settings:import` | 設定インポート |
| `show-notification` | ネイティブ通知表示 |
| `select-directory` | ディレクトリ選択ダイアログ |

#### Event (Main → Renderer)

| チャンネル | 説明 |
|-----------|------|
| `session:output` | 出力通知 |
| `session:status-change` | 状態変更通知 |
| `session:todo-update` | TODO 更新通知 |
| `external-sessions:updated` | 外部セッション一覧更新 |
| `external-session:started` | 外部セッション開始検出 |
| `external-session:ended` | 外部セッション終了検出 |

## Request-Response パターン

Renderer から Main への同期的なリクエスト。

### Main Process（ハンドラ）

```typescript
// src/main/ipc/session.ts
export function setupSessionIPC(ipcMain: IpcMain, sessionManager: SessionManager) {
  // 値を返す
  ipcMain.handle('session:create', async (_event, name: string, workDir: string) => {
    return sessionManager.createSession(name, workDir)
  })

  // boolean を返す
  ipcMain.handle('session:start', async (_event, sessionId: string) => {
    return sessionManager.startSession(sessionId)
  })

  // 配列を返す
  ipcMain.handle('session:get-all', async () => {
    return sessionManager.getAllSessions()
  })
}
```

### Preload Script（ブリッジ）

```typescript
// src/main/preload.ts
contextBridge.exposeInMainWorld('electronAPI', {
  createSession: (name: string, workDir: string): Promise<SessionInfo> =>
    ipcRenderer.invoke('session:create', name, workDir),

  startSession: (sessionId: string): Promise<boolean> =>
    ipcRenderer.invoke('session:start', sessionId),

  getSessions: (): Promise<SessionInfo[]> =>
    ipcRenderer.invoke('session:get-all')
})
```

### Renderer Process（呼び出し）

```typescript
// Zustand ストア内
createSession: async (name, workDir) => {
  const session = await window.electronAPI.createSession(name, workDir)
  get().addSession(session)
  return session
}

// コンポーネント内
const handleCreate = async () => {
  try {
    const session = await window.electronAPI.createSession(name, workDir)
    // 成功処理
  } catch (error) {
    // エラー処理
  }
}
```

## Event パターン

Main から Renderer への一方向通知。

### Main Process（送信）

```typescript
// src/main/services/SessionManager.ts
private notifyStatusChange(sessionId: string, status: string): void {
  this.mainWindow.webContents.send('session:status-change', {
    sessionId,
    status
  })
}
```

### Preload Script（リスナー登録）

```typescript
// src/main/preload.ts
contextBridge.exposeInMainWorld('electronAPI', {
  // イベントリスナー登録
  onSessionStatusChange: (callback: (data: StatusChangeData) => void) => {
    const handler = (_event: IpcRendererEvent, data: StatusChangeData) => {
      callback(data)
    }
    ipcRenderer.on('session:status-change', handler)

    // クリーンアップ関数を返す
    return () => {
      ipcRenderer.removeListener('session:status-change', handler)
    }
  }
})
```

### Renderer Process（購読）

```typescript
// フック内
useEffect(() => {
  const unsubscribe = window.electronAPI.onSessionStatusChange((data) => {
    updateSession(data.sessionId, { status: data.status })
  })

  return () => {
    unsubscribe()  // クリーンアップ
  }
}, [])
```

## エラーハンドリング

### Main Process

```typescript
ipcMain.handle('session:start', async (_event, sessionId: string) => {
  try {
    return await sessionManager.startSession(sessionId)
  } catch (error) {
    console.error('Failed to start session:', error)
    // エラーを返すか、false を返す
    return false
  }
})
```

### Renderer Process

```typescript
startSession: async (sessionId) => {
  try {
    const result = await window.electronAPI.startSession(sessionId)
    if (result) {
      get().updateSession(sessionId, { status: 'running' })
    }
    return result
  } catch (error) {
    console.error('Failed to start session:', error)
    // UI にエラーを通知
    return false
  }
}
```

## 型安全性

### window.d.ts（型定義）

```typescript
// src/renderer/window.d.ts
interface ElectronAPI {
  createSession: (name: string, workDir: string) => Promise<SessionInfo>
  startSession: (sessionId: string) => Promise<boolean>
  onSessionStatusChange: (callback: (data: StatusChangeData) => void) => () => void
}

interface Window {
  electronAPI: ElectronAPI
}
```

## セキュリティ

### 必須設定

```typescript
// src/main/index.ts
new BrowserWindow({
  webPreferences: {
    contextIsolation: true,   // 必須: コンテキスト分離
    nodeIntegration: false,   // 必須: Node.js 統合無効
    sandbox: false,           // プロセス管理のため false
    preload: join(__dirname, '../preload/index.js')
  }
})
```

### 入力検証

```typescript
// Main Process で入力を検証
ipcMain.handle('session:create', async (_event, name: string, workDir: string) => {
  // 入力検証
  if (!name || typeof name !== 'string') {
    throw new Error('Invalid session name')
  }
  if (!workDir || !fs.existsSync(workDir)) {
    throw new Error('Invalid working directory')
  }

  return sessionManager.createSession(name, workDir)
})
```
