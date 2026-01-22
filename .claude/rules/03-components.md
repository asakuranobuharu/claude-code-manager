# コンポーネント規約

## ディレクトリ構造

```
src/renderer/components/
├── ui/                    # shadcn/ui ベースコンポーネント（編集しない）
│   ├── button.tsx
│   ├── dialog.tsx
│   ├── input.tsx
│   ├── scroll-area.tsx
│   ├── separator.tsx
│   ├── switch.tsx
│   ├── tabs.tsx
│   └── ...
├── Terminal.tsx           # xterm.js ターミナル（入力フィールド付き）
├── SessionList.tsx        # セッション一覧、新規作成ダイアログ
├── SessionCard.tsx        # 個別セッション表示、Claude 状態表示
├── TaskProgress.tsx       # TODO プログレスバー
├── ResizablePanel.tsx     # リサイズ可能スプリットパネル
├── SettingsPanel.tsx      # 設定パネル（Tabs UI）
├── AddExternalSessionDialog.tsx  # 外部セッション採用ダイアログ
└── ...
```

## コンポーネント分類

### UI コンポーネント (`components/ui/`)

- shadcn/ui からの生成物
- **基本的に編集しない**
- カスタマイズが必要な場合は、ラッパーコンポーネントを作成

```typescript
// Good: ラッパーで拡張
export function PrimaryButton({ children, ...props }: ButtonProps) {
  return <Button variant="default" {...props}>{children}</Button>
}

// Bad: ui/button.tsx を直接編集
```

### アプリケーションコンポーネント (`components/*.tsx`)

- ビジネスロジックを含む
- Zustand ストアに接続
- IPC 呼び出しを行う

## コンポーネントパターン

### 基本構造

```typescript
import { useState } from 'react'
import { useSessionStore } from '../stores/sessionStore'
import { Button } from './ui/button'
import { Card } from './ui/card'

interface SessionCardProps {
  session: SessionInfo
  onSelect: (id: string) => void
  isSelected?: boolean
}

export function SessionCard({
  session,
  onSelect,
  isSelected = false
}: SessionCardProps) {
  // 1. Hooks（最初に配置）
  const [isHovered, setIsHovered] = useState(false)
  const { startSession } = useSessionStore()

  // 2. ハンドラ
  const handleClick = () => {
    onSelect(session.id)
  }

  const handleStart = async () => {
    await startSession(session.id)
  }

  // 3. 早期リターン
  if (!session) {
    return null
  }

  // 4. レンダリング
  return (
    <Card
      onClick={handleClick}
      className={cn('cursor-pointer', isSelected && 'border-primary')}
    >
      {/* ... */}
    </Card>
  )
}
```

### 条件付きレンダリング

```typescript
// Good: 早期リターン
if (loading) {
  return <Skeleton />
}

if (error) {
  return <ErrorMessage error={error} />
}

return <MainContent />

// Good: 三項演算子（シンプルな場合）
return (
  <div>
    {isLoading ? <Spinner /> : <Content />}
  </div>
)

// Good: && 演算子（表示/非表示）
return (
  <div>
    {isRunning && <StatusIndicator />}
  </div>
)
```

### リスト表示

```typescript
export function SessionList({ sessions }: Props) {
  if (sessions.length === 0) {
    return <EmptyState message="セッションがありません" />
  }

  return (
    <div className="space-y-2">
      {sessions.map((session) => (
        <SessionCard
          key={session.id}  // 必ず一意のキーを指定
          session={session}
        />
      ))}
    </div>
  )
}
```

## Terminal コンポーネント

xterm.js を使用する特殊なコンポーネント。入力フィールドを持ち、セッションへの入力送信が可能。

### Props

```typescript
interface TerminalProps {
  sessionId: string | null
  outputs: SessionOutput[]
  onSendInput: (input: string) => void
  isRunning: boolean
}
```

### 初期化

```typescript
useEffect(() => {
  if (!terminalRef.current) return

  const xterm = new XTerm({
    theme: { /* Catppuccin Mocha */ },
    fontSize: 13,
    fontFamily: 'Menlo, Monaco, "Courier New", monospace',
    scrollback: 10000
  })

  const fitAddon = new FitAddon()
  xterm.loadAddon(fitAddon)
  xterm.open(terminalRef.current)
  fitAddon.fit()

  return () => {
    xterm.dispose()  // 必ずクリーンアップ
  }
}, [])
```

### リサイズ対応

```typescript
useEffect(() => {
  const resizeObserver = new ResizeObserver(() => {
    fitAddon.fit()
  })
  resizeObserver.observe(terminalRef.current)

  return () => {
    resizeObserver.disconnect()
  }
}, [])
```

### 入力機能

```typescript
// Enter キーまたは送信ボタンで入力送信
const handleSend = () => {
  if (input.trim() && isRunning) {
    onSendInput(input)
    setInput('')
  }
}
```

## ダイアログパターン

Radix UI Dialog を使用。

```typescript
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from './ui/dialog'

export function CreateSessionDialog() {
  const [open, setOpen] = useState(false)

  const handleSubmit = async (data: FormData) => {
    await createSession(data)
    setOpen(false)  // 成功時に閉じる
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>新規セッション</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>セッションを作成</DialogTitle>
        </DialogHeader>
        <SessionForm onSubmit={handleSubmit} />
      </DialogContent>
    </Dialog>
  )
}
```

## SessionCard コンポーネント

セッションの状態と Claude の状態を表示。

### Claude 状態表示

```typescript
const claudeStateConfig = {
  working: { label: '作業中', icon: <Loader2 />, color: 'text-blue-500' },
  awaiting_confirmation: { label: '確認待ち', icon: <AlertCircle />, color: 'text-yellow-500' },
  idle: { label: '待機中', icon: <Coffee />, color: 'text-green-500' },
  stopped: { label: '終了', icon: <Square />, color: 'text-gray-500' }
}
```

- 確認待ち状態では `animate-blink-border` クラスで点滅アニメーション

## アイコン

lucide-react を使用。

```typescript
import { Play, Square, RefreshCw, Trash2, Loader2, AlertCircle, Coffee } from 'lucide-react'

// サイズは className で指定
<Play className="w-4 h-4" />
<Square className="w-4 h-4" />
```

## アクセシビリティ

```typescript
// キーボード操作
<Button onKeyDown={(e) => e.key === 'Enter' && handleAction()}>

// aria ラベル
<Button aria-label="セッションを開始">
  <Play className="w-4 h-4" />
</Button>

// フォーカス管理
<Input autoFocus />
```

## パフォーマンス

### メモ化

```typescript
// 高コストな計算
const sortedSessions = useMemo(
  () => sessions.sort((a, b) => /* ... */),
  [sessions]
)

// コールバック（子への Props として渡す場合）
const handleSelect = useCallback((id: string) => {
  selectSession(id)
}, [selectSession])
```

### 遅延ロード

```typescript
// 大きなコンポーネント
const Terminal = lazy(() => import('./Terminal'))

// 使用時
<Suspense fallback={<Skeleton />}>
  <Terminal />
</Suspense>
```
