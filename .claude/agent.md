# Claude Code Admin - 実装ガイド

このドキュメントは Claude Code がこのプロジェクトで効率的に作業するためのガイドです。

## プロジェクト理解のための重要ファイル

新機能の実装前に必ず確認すべきファイル:

| 目的 | ファイル |
|-----|---------|
| アーキテクチャ全体 | `CLAUDE.md` |
| セッション管理の実装 | `src/main/services/SessionManager.ts` |
| IPC パターン | `src/main/ipc/session.ts`, `src/main/preload.ts` |
| 状態管理 | `src/renderer/stores/sessionStore.ts` |
| UI コンポーネント例 | `src/renderer/components/SessionCard.tsx` |

## 実装フロー

### 新機能追加時

```
1. 要件の理解
   ↓
2. 影響範囲の特定（Main/Renderer/両方）
   ↓
3. 既存の類似実装を確認
   ↓
4. Main Process の実装
   - Service にビジネスロジック追加
   - IPC ハンドラ追加
   - Preload にブリッジ追加
   ↓
5. Renderer Process の実装
   - Zustand ストアにアクション追加
   - コンポーネント作成/更新
   ↓
6. テスト
   - npm run test
   - npm run dev で動作確認
```

### バグ修正時

```
1. 再現手順の確認
   ↓
2. ログ確認（Main: console, Renderer: DevTools）
   ↓
3. 関連コードの特定
   - IPC 通信問題 → preload.ts, ipc/*.ts
   - 状態管理問題 → stores/*.ts
   - UI 問題 → components/*.tsx
   ↓
4. 修正と検証
```

## よくあるタスクの実装パターン

### 新しいセッション操作を追加

例: セッションの名前変更機能

```typescript
// 1. SessionManager にメソッド追加
// src/main/services/SessionManager.ts
renameSession(sessionId: string, newName: string): boolean {
  const session = this.sessions.get(sessionId)
  if (!session) return false
  session.info.name = newName
  this.saveSessions()
  return true
}

// 2. IPC ハンドラ追加
// src/main/ipc/session.ts
ipcMain.handle('session:rename', async (_event, sessionId: string, newName: string) => {
  return sessionManager.renameSession(sessionId, newName)
})

// 3. Preload にブリッジ追加
// src/main/preload.ts
renameSession: (sessionId: string, newName: string) =>
  ipcRenderer.invoke('session:rename', sessionId, newName)

// 4. Zustand アクション追加
// src/renderer/stores/sessionStore.ts
renameSession: async (sessionId: string, newName: string) => {
  const result = await window.electronAPI.renameSession(sessionId, newName)
  if (result) {
    get().updateSession(sessionId, { name: newName })
  }
  return result
}

// 5. コンポーネントで使用
const { renameSession } = useSessionStore()
await renameSession(session.id, 'New Name')
```

### 新しい設定項目を追加

```typescript
// 1. SettingsStore の型に追加
// src/main/services/SettingsStore.ts
interface Settings {
  // 既存の設定...
  newSetting: boolean  // 新規追加
}

// デフォルト値を設定
private getDefaultSettings(): Settings {
  return {
    // 既存...
    newSetting: true
  }
}

// 2. Renderer の型にも追加
// src/renderer/stores/settingsStore.ts

// 3. UI に設定項目を追加
// src/renderer/components/SettingsPanel.tsx
```

### 新しい UI コンポーネントを追加

```bash
# shadcn/ui コンポーネントを追加する場合
npx shadcn-ui@latest add <component-name>
```

```typescript
// アプリケーションコンポーネントを追加する場合
// src/renderer/components/NewComponent.tsx

import { Button } from './ui/button'
import { useSessionStore } from '../stores/sessionStore'

interface NewComponentProps {
  // Props を定義
}

export function NewComponent({ ... }: NewComponentProps) {
  const { sessions } = useSessionStore()

  return (
    // JSX
  )
}
```

## トラブルシューティング

### IPC が動作しない

1. チャンネル名が一致しているか確認（`session:action` 形式）
2. `preload.ts` に API が追加されているか確認
3. Main Process でハンドラが登録されているか確認

### 状態が更新されない

1. Zustand アクションが `set()` を呼んでいるか確認
2. セレクタが正しく状態を参照しているか確認
3. IPC 呼び出しが成功しているか確認

### スタイルが適用されない

1. Tailwind クラス名が正しいか確認
2. CSS 変数（`bg-background` など）を使用しているか確認
3. `cn()` ヘルパーで条件付きクラスを結合しているか確認

## 禁止事項

- `components/ui/` 内のファイルを直接編集しない
- `any` 型の使用を避ける
- Main Process で DOM 操作をしない
- Renderer Process で Node.js API を直接使用しない
- IPC チャンネル名に typo がないか常に確認

## 推奨事項

- 実装前に既存コードを確認してパターンに従う
- 型定義を先に書いてから実装する
- エラーハンドリングを忘れない
- コミット前に `npm run test` を実行
- 大きな変更は小さなステップに分割
