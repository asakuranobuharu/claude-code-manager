# アーキテクチャルール

## プロセス分離

このアプリケーションは Electron の Main/Renderer プロセスモデルに従う。

### Main Process (`src/main/`)

- Node.js API へのフルアクセス
- ファイルシステム操作、子プロセス管理
- IPC ハンドラの登録

**配置するコード:**
- システム操作（ファイル I/O、プロセス管理）
- Electron API（BrowserWindow, dialog, Notification）
- IPC ハンドラ

### Renderer Process (`src/renderer/`)

- ブラウザ環境（DOM, Web API）
- Node.js API へのアクセスなし
- `window.electronAPI` 経由でのみ Main と通信

**配置するコード:**
- React コンポーネント
- Zustand ストア
- UI ロジック

## IPC 通信

### チャンネル命名規則

```
<domain>:<action>
```

例:
- `session:create`
- `session:start`
- `settings:get`
- `settings:update`

### 実装パターン

1. **IPC ハンドラ** (`src/main/ipc/*.ts`)
```typescript
ipcMain.handle('session:create', async (_event, name, workDir) => {
  return sessionManager.createSession(name, workDir)
})
```

2. **Preload ブリッジ** (`src/main/preload.ts`)
```typescript
contextBridge.exposeInMainWorld('electronAPI', {
  createSession: (name, workDir) =>
    ipcRenderer.invoke('session:create', name, workDir)
})
```

3. **Renderer 呼び出し**
```typescript
const session = await window.electronAPI.createSession(name, workDir)
```

### イベント通知（Main → Renderer）

```typescript
// Main
mainWindow.webContents.send('session:status-change', { sessionId, status })

// Preload
ipcRenderer.on('session:status-change', (_event, data) => {
  callback(data)
})
```

## サービス層

### 責務分離

| サービス | 責務 |
|---------|------|
| `SessionManager` | セッションのライフサイクル管理、永続化、外部セッション採用 |
| `ExternalSessionDetector` | 外部セッションの検出・監視（ポーリング）、ログ読み取り |
| `TerminalLauncher` | ターミナルアプリでの起動 |
| `IDEDetector` | IDE 検出（VS Code, Cursor, JetBrains）、アプリアクティベート |
| `SettingsStore` | 設定の読み書き、エクスポート/インポート |
| `StateNotificationServer` | HTTP サーバ（ポート 23847）で外部からの状態通知受信 |

### サービス間の依存関係

```
SessionManager
├── SettingsStore（設定取得）
├── ExternalSessionDetector（外部セッション検出）
├── TerminalLauncher + IDEDetector（ターミナル起動）
└── StateNotificationServer（状態通知受信）
```

## 状態管理

### Main Process

- サービスクラス内で状態を保持
- Map/Set でセッション情報を管理
- ファイルシステムに永続化

### Renderer Process

- Zustand ストアで状態管理
- IPC 経由で Main と同期
- 楽観的更新は避け、Main からの応答後に更新

## 新機能追加時のチェックリスト

1. [ ] Main/Renderer どちらに実装すべきか検討
2. [ ] IPC が必要な場合、チャンネル名を決定
3. [ ] `ipc/*.ts` にハンドラを追加
4. [ ] `preload.ts` に API を追加
5. [ ] `window.d.ts` に型定義を追加
6. [ ] Zustand ストアにアクションを追加
7. [ ] コンポーネントから使用
8. [ ] `npm run fmt && npm run lint && npm run test` を実行
