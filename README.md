# Claude Code Manager

複数の Claude Code CLI インスタンスを同時に管理・監視できる Electron デスクトップアプリケーション。

## 概要

Claude Code Manager は、複数の Claude Code セッションを1つのウィンドウで効率的に管理するためのツールです。各セッションのターミナル出力をリアルタイムで確認し、タスクの進捗状況を視覚的に把握できます。

## 特徴

- **複数セッション管理**: 複数の Claude Code インスタンスを同時に起動・管理
- **リアルタイムターミナル**: xterm.js によるフル機能のターミナル表示
- **タスク進捗追跡**: Claude Code のタスクリスト（TODO）をパースして進捗を可視化
- **セッション履歴**: 過去のセッションを保存・復元
- **ダークモード対応**: Catppuccin テーマベースの洗練されたダークUI

## 必要条件

- Node.js 18 以上
- [Claude Code CLI](https://claude.ai/code) がインストール済みで、`claude` コマンドがパスに通っていること

## インストール

```bash
# 依存関係のインストール
npm install

# 開発モードで起動
npm run dev
```

## ビルド

```bash
# プロダクションビルド
npm run build

# 配布可能なパッケージを作成
npm run package
```

ビルド成果物は以下に出力されます：
- `out/` - プロダクションビルド
- `dist/` - 配布用パッケージ（DMG, NSIS, AppImage）

## 使い方

1. アプリを起動
2. 「新規セッション」ボタンをクリック
3. 作業ディレクトリを選択
4. Claude Code がターミナルで起動
5. アプリでセッションの状態を確認

### 既存セッションの追加

すでにターミナルで実行中の Claude Code セッションも管理対象に追加できます：

1. 「既存セッションを追加」ボタンをクリック
2. 検出されたセッション一覧から追加したいセッションを選択
3. 「Add Session」をクリック

## Hooks セットアップ（推奨）

Claude Code の状態をリアルタイムで正確に検出するため、Hooks の設定を推奨します。

### セットアップ

```bash
# Hooks をセットアップ
./scripts/setup-hooks.sh
```

### アンインストール

```bash
# Hooks を削除
./scripts/uninstall-hooks.sh
```

### Hooks で検出される状態

| 状態 | 説明 |
|------|------|
| 待機中 (idle) | Claude が入力待ち |
| 確認待ち (awaiting_confirmation) | 権限確認や質問に対する回答待ち |
| 作業中 (working) | Claude が処理中 |
| 終了 (stopped) | セッションが終了 |

### 動作の仕組み

1. `setup-hooks.sh` が `~/.claude/settings.json` に Hooks を設定
2. Claude Code が特定の状態に遷移すると、Hooks スクリプトが呼び出される
3. Hooks スクリプトが Admin App に HTTP リクエストを送信
4. Admin App がリアルタイムで状態を更新

### 前提条件

- `jq` コマンドが必要: `brew install jq`
- Admin App が起動している状態で、新しい Claude Code セッションを開始すると状態が同期されます

## 開発コマンド

| コマンド | 説明 |
|---------|------|
| `npm run dev` | ホットリロード付き開発モード |
| `npm run build` | プロダクションビルド |
| `npm run preview` | ビルド成果物のプレビュー |
| `npm run package` | 配布パッケージ作成 |
| `npm run test` | ユニットテスト実行 |
| `npm run test:watch` | テストをウォッチモードで実行 |

## アーキテクチャ

### プロセスモデル

- **Main Process** (`src/main/`): Node.js プロセス
  - `ClaudeProcess.ts`: Claude CLI の子プロセス管理
  - `SessionManager.ts`: 複数セッションのオーケストレーション
  - `SettingsStore.ts`: 設定の永続化

- **Renderer Process** (`src/renderer/`): React UI
  - Zustand による状態管理
  - xterm.js によるターミナル表示
  - shadcn/ui コンポーネント

### データの永続化

- セッション履歴: `~/.claude-code-admin/history/`
- 設定: `~/.claude-code-admin/settings.json`

## 技術スタック

- **フレームワーク**: Electron 33 + React 18
- **ビルドツール**: electron-vite
- **状態管理**: Zustand
- **UI**: shadcn/ui + Radix Primitives
- **スタイリング**: Tailwind CSS
- **ターミナル**: xterm.js
- **テスト**: Vitest

## ライセンス

MIT
