# Google Calendar連携 セットアップガイド

## 概要

MITSUDAKEでGoogleカレンダー連携を有効にするための設定手順です。

## 1. Google Cloud Console設定

### 1.1 プロジェクト作成

1. [Google Cloud Console](https://console.cloud.google.com/) にアクセス
2. 新しいプロジェクトを作成（例: `mitsudake`）

### 1.2 Google Calendar API有効化

1. 「APIとサービス」→「ライブラリ」
2. 「Google Calendar API」を検索して有効化

### 1.3 OAuth同意画面設定

1. 「APIとサービス」→「OAuth同意画面」
2. ユーザータイプ: 「外部」を選択
3. アプリ情報:
   - アプリ名: `MITSUDAKE`
   - ユーザーサポートメール: あなたのメールアドレス
   - デベロッパー連絡先: あなたのメールアドレス
4. スコープ追加:
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `https://www.googleapis.com/auth/calendar.events.readonly`
5. テストユーザー追加（開発中は自分のGmailアドレス）

### 1.4 OAuth 2.0クライアント作成

1. 「APIとサービス」→「認証情報」
2. 「認証情報を作成」→「OAuthクライアントID」
3. アプリケーションの種類: 「ウェブアプリケーション」
4. 名前: `MITSUDAKE Web Client`
5. 承認済みリダイレクトURI:
   - 開発: `http://localhost:3000/auth/callback`
   - 本番: `https://your-domain.vercel.app/auth/callback`
   - Supabase: `https://dsklfcmghumdfxlbfjwc.supabase.co/auth/v1/callback`
6. クライアントIDとクライアントシークレットをメモ

## 2. Supabase設定

### 2.1 Google Provider有効化

1. [Supabase Dashboard](https://supabase.com/dashboard) にアクセス
2. プロジェクト「mitsdake」を選択
3. 「Authentication」→「Providers」
4. 「Google」を有効化
5. 以下を入力:
   - Client ID: Google Cloud Consoleで取得したID
   - Client Secret: Google Cloud Consoleで取得したシークレット
6. 追加スコープに以下を追加:
   ```
   https://www.googleapis.com/auth/calendar.readonly
   https://www.googleapis.com/auth/calendar.events.readonly
   ```

### 2.2 リダイレクトURL確認

Supabase側のリダイレクトURL（`https://dsklfcmghumdfxlbfjwc.supabase.co/auth/v1/callback`）が
Google Cloud Consoleの「承認済みリダイレクトURI」に追加されていることを確認

## 3. 環境変数設定

`.env.local` に以下を追加:

```bash
# Supabase (既存)
NEXT_PUBLIC_SUPABASE_URL=https://dsklfcmghumdfxlbfjwc.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Google OAuth (Supabase経由で使用)
# ※ Supabase DashboardでProvider設定済みなら不要
```

## 4. 動作確認

1. アプリを起動: `npm run dev`
2. 設定画面 → Googleでログイン
3. カレンダーアクセス許可を承認
4. メイン画面に今日の予定が表示されることを確認

## トラブルシューティング

### 「アクセスがブロックされました」エラー

- OAuth同意画面でテストユーザーに自分を追加
- スコープが正しく設定されているか確認

### カレンダーが表示されない

- Google Calendar APIが有効になっているか確認
- Supabaseでスコープが追加されているか確認
- ブラウザのコンソールでエラーを確認
