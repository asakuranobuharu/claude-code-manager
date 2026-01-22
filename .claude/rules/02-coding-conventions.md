# コーディング規約

## TypeScript

### 型定義

```typescript
// Good: 明示的な型定義
interface SessionInfo {
  id: string
  name: string
  status: 'stopped' | 'running' | 'error'
}

// Bad: any の使用
const data: any = getData()

// Good: unknown + 型ガード
const data: unknown = getData()
if (isSessionInfo(data)) {
  // data は SessionInfo 型
}
```

### インターフェース命名

```typescript
// Good: プレフィックスなし
interface SessionInfo { }
interface SessionStore { }

// Bad: I プレフィックス
interface ISessionInfo { }
```

### 関数命名

```typescript
// イベントハンドラ: handle + 動詞
function handleClick() { }
function handleSessionStart() { }

// 非同期操作: 動詞 + 名詞
async function createSession() { }
async function fetchSettings() { }

// 述語関数: is/has/can + 形容詞/名詞
function isRunning() { }
function hasPermission() { }
```

### エラーハンドリング

```typescript
// Main Process
try {
  await riskyOperation()
} catch (error) {
  console.error('Operation failed:', error)
  // 適切なエラー状態を返す
  return { success: false, error: String(error) }
}

// Renderer Process
try {
  await window.electronAPI.someAction()
} catch (error) {
  // ユーザーに通知
  toast.error('操作に失敗しました')
}
```

## React

### コンポーネント定義

```typescript
// Good: 関数コンポーネント + 型付き Props
interface SessionCardProps {
  session: SessionInfo
  onSelect: (id: string) => void
  isSelected?: boolean
}

export function SessionCard({ session, onSelect, isSelected = false }: SessionCardProps) {
  return (...)
}

// Bad: React.FC（推論の問題あり）
const SessionCard: React.FC<Props> = ({ session }) => { }
```

### フック命名

```typescript
// Good: use プレフィックス
function useSession(sessionId: string) { }
function useSettings() { }

// Bad: プレフィックスなし
function getSession() { }
```

### イベントハンドラ

```typescript
// 内部ハンドラ: handle + イベント
const handleClick = () => { }
const handleSubmit = (e: FormEvent) => { }

// Props: on + イベント
interface Props {
  onClick: () => void
  onSubmit: (data: FormData) => void
}
```

### 状態管理

```typescript
// ローカル状態: useState
const [isOpen, setIsOpen] = useState(false)

// グローバル状態: Zustand
const sessions = useSessionStore((state) => state.sessions)
const { createSession } = useSessionStore()
```

## Zustand

### ストア構造

```typescript
interface SessionStore {
  // State（データ）
  sessions: SessionInfo[]
  selectedSessionId: string | null

  // Actions（同期）
  selectSession: (id: string) => void
  updateSession: (id: string, updates: Partial<SessionInfo>) => void

  // Async Actions（IPC 呼び出し）
  loadSessions: () => Promise<void>
  createSession: (name: string, workDir: string) => Promise<SessionInfo>
}
```

### セレクタの使用

```typescript
// Good: 必要な部分のみ購読
const sessions = useSessionStore((state) => state.sessions)
const selectedId = useSessionStore((state) => state.selectedSessionId)

// Bad: ストア全体を購読（不要な再レンダリング）
const store = useSessionStore()
```

## CSS / Tailwind

### クラス順序

1. レイアウト（flex, grid, position）
2. サイズ（w, h, p, m）
3. 見た目（bg, border, shadow）
4. タイポグラフィ（text, font）
5. インタラクション（hover, focus）

```tsx
<div className="flex items-center gap-2 p-4 bg-card rounded-lg text-sm hover:bg-accent">
```

### カラー

```tsx
// Good: セマンティックな CSS 変数
className="bg-background text-foreground"
className="bg-card text-card-foreground"
className="border-border"

// Bad: ハードコードされた色
className="bg-[#1e1e2e]"  // 例外的に Terminal のみ許可
```

### レスポンシブ

```tsx
// モバイルファーストで記述
className="w-full md:w-1/2 lg:w-1/3"
```

## ファイル構成

### 命名規則

| 種類 | 命名 | 例 |
|-----|------|-----|
| コンポーネント | PascalCase | `SessionCard.tsx` |
| フック | camelCase | `useSession.ts` |
| ストア | camelCase + Store | `sessionStore.ts` |
| ユーティリティ | camelCase | `utils.ts` |
| 型定義 | camelCase + .d | `window.d.ts` |

### インポート順序

1. React / 外部ライブラリ
2. 内部モジュール（絶対パス）
3. 相対パス
4. 型のみのインポート

```typescript
import { useState, useEffect } from 'react'
import { create } from 'zustand'

import { useSessionStore } from '../stores/sessionStore'
import { Button } from './ui/button'

import type { SessionInfo } from '../../shared/types'
```

## Lint & Format

### Prettier（フォーマット）

```json
{
  "semi": false,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "none",
  "printWidth": 100
}
```

### ESLint（リント）

主なルール:

- `@typescript-eslint/no-unused-vars`: 未使用変数禁止（`_` プレフィックスで例外化）
- `@typescript-eslint/no-explicit-any`: `any` は警告（`unknown` を推奨）
- `no-console`: `console.log` は警告（`warn`, `error`, `debug` は許可）
- `react-hooks/rules-of-hooks`: フックの使用ルール必須
- `react-hooks/exhaustive-deps`: 依存配列の警告

### コード修正後の必須手順

```bash
npm run fmt && npm run lint && npm run test
```
