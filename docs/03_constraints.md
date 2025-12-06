# 非機能要件・制約
role: core-spec
status: active
priority: highest

> 他ドキュメントと矛盾した場合は本書を正とする。

## パフォーマンス
- 概況画面表示: 3秒以内（must）
- インボックス追加: 1秒以内（must）
- Gemini評価（100タスク）: 10秒以内（should）
- データ同期: 5秒以内（should）

## 可用性・運用
- サービス稼働率: 99%以上（should）
- PWAでオフライン閲覧を可能にする（should）
- 日次自動バックアップ（should）
- ブラウザ: Chrome/Safari/Edge最新版対応（must）

## セキュリティ
- 認証: Google OAuth 2.0（must）
- 通信: HTTPS必須（must）
- APIキー: サーバー環境変数で安全に管理（must）
- トークン管理: サーバー側保存を原則とし、クライアント保管は避ける（must）

## コスト・モデル選択
- Gemini APIの月額利用料は100円以下を目安に抑える（must）。詳細試算はarchive参照。
- デフォルトモデルは gemini-1.5-flash（must）。精度重視時は gemini-1.5-pro を検討（should）。
- レート/トークン対策: バッチ分割、キャッシュ、評価頻度の段階制御を実施（should）。

## スケジューリング
- 毎朝6:00に自動でGemini評価を実行（must）。タイムゾーン: Asia/Tokyo。
- 自動評価失敗時は前回スコアを使用し、再評価を促す（must）。

## 実装スタンス
- 旧アーキテクチャのコードスニペット（仮想スクロール、暗号化設定など）は参考実装として archive に隔離し、現行仕様には含めない。
- 情報削除は禁止。不要または未確定の内容は docs/99_archive/ へ移動し decision_log で経緯を残す。
