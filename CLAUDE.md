# CLAUDE.md

Claude Code がこのリポジトリで作業する際のガイダンスを提供します。

## プロジェクト概要

複数の Claude Code CLI インスタンスを管理するための Electron + React デスクトップアプリケーション。

## コマンド

```bash
# 開発
npm run dev          # ホットリロード付き開発モード
npm run build        # プロダクションビルド（/out に出力）
npm run preview      # ビルド成果物のプレビュー
npm run package      # 配布パッケージ作成（/dist に出力）

# 品質チェック
npm run lint         # ESLint でコード検査
npm run lint:fix     # ESLint で自動修正
npm run fmt          # Prettier でフォーマット
npm run fmt:check    # フォーマットチェック
npm run test         # ユニットテスト実行
npm run test:watch   # ウォッチモードでテスト
```

### コード修正後の必須手順

コードを修正したら、以下を必ず実行すること:

```bash
npm run fmt && npm run lint && npm run test
```

## ディレクトリ構造

```
src/
├── main/                    # Main Process
│   ├── index.ts             # アプリライフサイクル、ウィンドウ作成
│   ├── preload.ts           # IPC ブリッジ（contextBridge）
│   ├── services/
│   │   ├── SessionManager.ts      # セッション管理の中核
│   │   ├── ExternalSessionDetector.ts  # 外部セッション検出
│   │   ├── TerminalLauncher.ts    # ターミナル起動
│   │   ├── IDEDetector.ts         # IDE 検出（VS Code, Cursor, JetBrains）
│   │   ├── SettingsStore.ts       # 設定永続化
│   │   └── StateNotificationServer.ts  # HTTP サーバ（状態通知受信）
│   └── ipc/
│       ├── session.ts       # セッション関連 IPC ハンドラ
│       └── settings.ts      # 設定関連 IPC ハンドラ
│
├── renderer/                # Renderer Process
│   ├── main.tsx             # React エントリポイント
│   ├── App.tsx              # ルートコンポーネント
│   ├── window.d.ts          # ElectronAPI 型定義
│   ├── stores/
│   │   ├── sessionStore.ts  # セッション状態管理
│   │   └── settingsStore.ts # 設定状態管理
│   ├── hooks/
│   │   └── useSession.ts    # セッション操作フック
│   ├── components/
│   │   ├── ui/              # shadcn/ui ベースコンポーネント（編集不可）
│   │   └── ...              # アプリケーションコンポーネント
│   ├── theme/
│   │   ├── xterm.ts         # xterm.js テーマ設定
│   │   └── claudeState.tsx  # Claude 状態表示設定
│   └── lib/
│       └── utils.ts         # ユーティリティ関数
│
└── shared/
    └── types.ts             # Main/Renderer 共有型定義
```

## アーキテクチャ

### プロセスモデル

```
┌──────────────────────────────────────────────────────────────────┐
│                      Main Process (Node.js)                      │
│  ┌─────────────┐  ┌──────────────────┐  ┌─────────────────────┐  │
│  │ index.ts    │  │ SessionManager   │  │ SettingsStore       │  │
│  │ (lifecycle) │  │ (orchestration)  │  │ (persistence)       │  │
│  └─────────────┘  └──────────────────┘  └─────────────────────┘  │
│         │                  │                     │               │
│         │   ┌──────────────┼─────────────────────┘               │
│         │   │              │                                     │
│         │   │  ┌───────────┴───────────────────────────────┐     │
│         │   │  │ Services                                  │     │
│         │   │  │ ├─ ExternalSessionDetector (polling)      │     │
│         │   │  │ ├─ TerminalLauncher + IDEDetector         │     │
│         │   │  │ └─ StateNotificationServer (HTTP:23847)   │     │
│         │   │  └───────────────────────────────────────────┘     │
│         │   │                                                    │
│         └───┼────────────────────────────────────────────────┐   │
│             │                                                │   │
│      ┌──────┴──────┐                                         │   │
│      │  ipc/*.ts   │ ◄───────────────────────────────────────┘   │
│      │ (handlers)  │                                             │
│      └──────┬──────┘                                             │
└─────────────│────────────────────────────────────────────────────┘
              │ IPC (invoke/send)
┌─────────────│────────────────────────────────────────────────────┐
│      ┌──────┴──────┐                                             │
│      │ preload.ts  │                                             │
│      │ (bridge)    │                                             │
│      └──────┬──────┘                                             │
│             │ window.electronAPI                                 │
│  ┌──────────┴──────────┐   ┌───────────────────────────────┐    │
│  │ Zustand Store       │ ◄─│ useSession / useSettings hook │    │
│  │ (sessionStore.ts)   │   └───────────────────────────────┘    │
│  │ (settingsStore.ts)  │                                        │
│  └──────────┬──────────┘                                        │
│             │                                                    │
│  ┌──────────┴──────────────────────────────────────────────┐    │
│  │ React Components                                        │    │
│  │ SessionList / SessionCard / Terminal / TaskProgress ... │    │
│  └─────────────────────────────────────────────────────────┘    │
│                    Renderer Process (Chromium)                   │
└──────────────────────────────────────────────────────────────────┘
```

### データフロー

1. **UI → Main**: `React Component` → `Zustand action` → `window.electronAPI.*` → `ipcRenderer.invoke()` → `IPC handler` → `Service method`
2. **Main → UI**: `Service.emit()` → `mainWindow.webContents.send()` → `preload listener` → `Zustand store update` → `React re-render`

## 主要な規約

詳細は `.claude/rules/` を参照。

### IPC チャンネル命名

`<domain>:<action>` 形式（例: `session:create`, `settings:get`）

### 型定義

`src/shared/types.ts` に共有型を定義し、Main/Renderer 両方からインポート。

### スタイリング

- Tailwind CSS + CSS 変数（`bg-background`, `text-foreground`）
- ダークモードデフォルト（Catppuccin Mocha テーマ）
- `components/ui/` は shadcn/ui 生成物のため編集不可

## 永続化

- セッション履歴: `~/.claude-code-manager/history/`
- 設定: `~/.claude-code-manager/settings.json`

## 注意事項

- External Session（外部で起動された Claude Code）の検出はポーリングベース
- StateNotificationServer はポート 23847 で HTTP リクエストを受信
- TerminalLauncher は IDE 検出（VS Code, Cursor, JetBrains 製品）に対応
