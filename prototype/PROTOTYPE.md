# PROTOTYPE.md

> 探索フェーズ用プロトタイプ仕様（UI/遷移/状態変化の検証が目的）
> **目的**: 画面イメージ・遷移・操作感を最短で確認する
> **非目的**: 自動選定・自動整理などのロジック実装、バックエンド、同期、認証

---

## 0. スコープ

### 実装する（状態遷移）
- 4画面 + 集中モード + 設定画面のUI（1ファイル完結）
- 画面遷移（タブタップ / 横スワイプ）
- **メイン**: 今やる3つ表示、各カードに「集中する」ボタン → 集中モード
- **集中モード**: カウントダウンタイマー（一時停止可）、親タスクの上位3件表示
- **メモ**: 整理済み/未整理タブ、プレビュー→追加/削除、5秒取り消し
- **タスク**: 親タスク一覧（カテゴリフィルター）→ 子タスク一覧（スワイプ完了/削除）→ 子詳細編集
- **ナレッジ**: 概要+URL、タグ（サジェスト/新規登録/削除）、OGPタイトル自動取得（モック）
- **設定**: メモ＆要約機能（モック）
- localStorage保存 / データリセット機能

### 実装しない（アルゴリズム）
- 今やる3つの最適化選定（優先度スコアはモックで持つ）
- メモの自動解析/自動分類/親タスク自動選定
- OGPタイトル実取得（モックで固定値を返す）
- ネットワーク通信、DB、ログイン

---

## 1. 技術前提

| 項目 | 内容 |
|------|------|
| 技術スタック | HTML/CSS/JS（素、ビルド不要） |
| 動作環境 | ローカル（ブラウザで直接開く） |
| データ保存 | localStorage（DB不使用） |
| 対象デバイス | スマホのみ（375px × 812px） |
| ファイル構成 | `index.html` の1ファイル完結 |

---

## 2. 実装時の必須ルール

> 詳細は `prototype/knowledge.md` を参照

### HTML構造
```html
<div class="phone-frame">           <!-- 375px, overflow:hidden, position:relative -->
  <div class="slider">              <!-- overflow:hidden -->
    <div class="slider-inner">      <!-- display:flex, transform で移動 -->
      <div class="screen">...</div>
    </div>
  </div>
  <!-- モーダル/パネル類はここ（slider外、phone-frame内） -->
</div>
```

### CSS必須設定
```css
.phone-frame { position: relative; overflow: hidden; }
.slider { overflow: hidden; }
.slider-inner { display: flex; transition: transform 0.3s; }
.screen { flex: 0 0 375px; }
/* モーダルは position: absolute（fixedは使わない） */
```

### スワイプ実装
- CSS scroll-snap は使わない（PCブラウザで動作しない）
- JSでマウスドラッグ + タッチイベントを実装
- 有効領域: ヘッダー + 画面左右端24pxのみ（textareaと競合防止）
- 判定: 横移動 ≥50px かつ 縦移動 ≤30px

---

## 3. スタイリング

> 詳細は `prototype/design/style.md` を参照

### コンセプト: 紙の手帳
デジタルなのにアナログ道具のような温かみを感じるデザイン。

### カラー（抜粋）
- 背景: クリーム `#FAF8F5`
- サーフェス: 生成り `#F5F1EB`
- 本文: ダークブラウン `#3D3630`
- アクセント: テラコッタ `#C4785C`
- 成功: オリーブ `#7D8B6A`
- 警告: マスタード `#D4A84B`（「使えた」バッジ）
- 危険: ダスティレッド `#C45C5C`（期限超過）

### タイポ/余白
- Font: `"Rounded Mplus 1c", "Hiragino Maru Gothic ProN", system-ui`
- ベース文字: 14px
- 余白: 4 / 8 / 12 / 16 / 24（4px基準）
- 角丸: ボタン/チップ 16px、カード 12px、入力 8px
- 区切り: 影なし（ボトムシートのみ軽い影）、罫線 `#E5DFD6`

---

## 4. データモデル

### ParentTask（親タスク）
```js
{ id, title, category, updatedAt }
// category: "仕事" | "プライベート" | "その他"
```

### Category（カテゴリ）
```js
// 固定値（プロトタイプでは変更不可）
const categories = ["仕事", "プライベート", "その他"];
```

### Task（子タスク）
```js
{ id, title, parentId, status, dueType, estimateMin, priorityScore, completionCriteria, updatedAt }
// status: "active" | "waiting" | "someday" | "done"
// dueType: "overdue" | "today" | "tomorrow" | "week" | "someday"
// priorityScore: 0-100（モックで固定値）
// completionCriteria: 完了条件（「3つを更新」時にAIが生成、手動変更不可）
```

### Knowledge
```js
{ id, title, url, tags, updatedAt }
// title: 概要（空の場合あり、OGPタイトルで補完）
// url: URL（任意）
// tags: ["コーディング", "画像", ...]
```

### Tag
```js
{ id, name }
// デフォルト: コーディング, 画像, 動画, プロンプト, その他AI, 料理, その他
```

### Memo
```js
{ sorted: string, unsorted: string }
// sorted: 整理済みメモ（タブで小さく表示）
// unsorted: 未整理メモ
```

### AppState
```js
{
  focusTaskId,           // 集中モード対象
  focusTimerRunning,     // カウントダウン実行中か
  currentParentId,       // タスク画面で選択中の親
  knowledgeTagFilter,    // ナレッジのタグフィルタ
  memoTab,               // "sorted" | "unsorted"
  todayFocusIds,         // 今やる3つのタスクID配列
  todayFocusNeedsUpdate  // true: 再計算が必要（タスク完了/追加/削除後）
}
```

### TodaySchedule（モック用）
```js
{ time, title }
// Googleカレンダー連携のモック表示用
// 例: { time: "10:00", title: "週次ミーティング" }
```

### UserProfile（設定画面用モック）
```js
{
  profileMemo: string,    // 自分の情報メモ
  profileSummary: string  // 要約結果（モック固定値）
}
```

---

## 5. localStorage仕様

- key: `mitsudake_proto_v4`
- 保存: `{ parentTasks, tasks, memo, knowledge, tags, appState, todaySchedule, userProfile }` を1つのJSONで保存
- 起動時: keyあり→復元、なし→モック投入
- リセット: メニューに「データリセット」→confirm→localStorage削除→モック再投入

---

## 6. モックデータ

```js
const parentTasks = [
  { id: 1, title: "新規プロジェクト提案", category: "仕事", updatedAt: Date.now() },
  { id: 2, title: "週次ミーティング準備", category: "仕事", updatedAt: Date.now() },
  { id: 3, title: "クライアント対応", category: "仕事", updatedAt: Date.now() },
  { id: 4, title: "経費精算", category: "プライベート", updatedAt: Date.now() },
  { id: 5, title: "趣味の時間", category: "その他", updatedAt: Date.now() },
];

const tasks = [
  { id: 1, title: "企画書の構成を決める", parentId: 1, status: "active", dueType: "today", estimateMin: 30, priorityScore: 85, completionCriteria: "構成案をNotionに3パターン書き出す", updatedAt: Date.now() },
  { id: 2, title: "競合調査をまとめる", parentId: 1, status: "active", dueType: "week", estimateMin: 60, priorityScore: 70, completionCriteria: "競合5社の比較表を作成する", updatedAt: Date.now() },
  { id: 3, title: "資料の印刷", parentId: 2, status: "active", dueType: "tomorrow", estimateMin: 15, priorityScore: 75, completionCriteria: "10部印刷して会議室に置く", updatedAt: Date.now() },
  { id: 4, title: "アジェンダ作成", parentId: 2, status: "done", dueType: "today", estimateMin: 20, priorityScore: 80, completionCriteria: "Slackで共有完了", updatedAt: Date.now() },
  { id: 5, title: "返信メールを書く", parentId: 3, status: "active", dueType: "today", estimateMin: 20, priorityScore: 90, completionCriteria: "送信ボタンを押す", updatedAt: Date.now() },
  { id: 6, title: "領収書をまとめる", parentId: 4, status: "waiting", dueType: "week", estimateMin: 10, priorityScore: 40, completionCriteria: "経理に提出完了", updatedAt: Date.now() },
  { id: 7, title: "週末の予定を決める", parentId: 5, status: "someday", dueType: "someday", estimateMin: 15, priorityScore: 20, completionCriteria: "カレンダーに予定を入れる", updatedAt: Date.now() },
];

const memo = {
  sorted: "整理済みメモ1\n整理済みメモ2",
  unsorted: "新しいアイデア: ○○について調べる\n買い物: USB-Cハブ"
};

const tags = [
  { id: 1, name: "コーディング" },
  { id: 2, name: "画像" },
  { id: 3, name: "動画" },
  { id: 4, name: "プロンプト" },
  { id: 5, name: "その他AI" },
  { id: 6, name: "料理" },
  { id: 7, name: "その他" },
];

const knowledge = [
  { id: 1, title: "朝イチで重いタスクをやると集中できる", url: "", tags: [1, 5], updatedAt: Date.now() },
  { id: 2, title: "週次レビューは金曜15時が最適", url: "", tags: [7], updatedAt: Date.now() },
  { id: 3, title: "", url: "https://twitter.com/example/status/123", tags: [4], updatedAt: Date.now() }, // OGPで補完
];

const appState = {
  focusTaskId: null,
  focusTimerRunning: false,
  currentParentId: null,
  knowledgeTagFilter: null,
  memoTab: "unsorted",
  todayFocusIds: [5, 1, 3],  // 返信メール, 企画書構成, 資料印刷
  todayFocusNeedsUpdate: false
};

const todaySchedule = [
  { time: "10:00", title: "週次ミーティング" },
  { time: "14:00", title: "1on1" },
  { time: "16:00", title: "クライアントMTG" },
];

const userProfile = {
  profileMemo: "",
  profileSummary: "あなたは効率を重視するタイプです。朝の時間を活用し、重要なタスクを先に片付けることで生産性が上がります。週次レビューを習慣化すると、タスクの見落としが減ります。"
};
```

---

## 7. 画面構成

```
[メイン] ⇄ [メモ] ⇄ [タスク] ⇄ [ナレッジ]
   ↓（今やるボタン）
[集中モード（オーバーレイ）]

[タスク] → [親詳細（子一覧）] → [子詳細（編集）]
```

### 7.1 メイン（今やる3つ）
- **ヘッダー行**: 「今やる「3つだけ」」と「3つを更新」ボタンを**横並び**
  - 左: タイトル
  - 右: 「3つを更新」ボタン + 設定アイコン（→設定画面へ）
- **「3つを更新」ボタン**:
  - 押すと今やる3つを再計算（優先順位 + タスク選定ロジック）
  - 既に計算済みで変更がなければ更新されない
  - タスク完了/追加/削除後に押すと再計算される
- 3枚カード（スクロールなし）:
  - 親タスク名（小）
  - **子タスク名（大きく表示）** + **「集中する」ボタン**（同じ行に配置）
  - 見積もり時間、期限ラベル
  - 「集中する」ボタン → 集中モードへ
- **下部: 待ち＆スケジュール（横並び）**:
  - **左: 「待ち中」セクション**
    - status="waiting" のタスクを小さく表示
    - タップで「待ち解除確認ダイアログ」を表示（7.6参照）
    - 0件の場合は非表示（スケジュールがフル幅に）
  - **右: 今日のスケジュール**（モック表示）
    - Googleカレンダー連携のモック
    - 固定データ: "10:00 週次ミーティング", "14:00 1on1" など
    - 折り返し表示OK

### 7.2 メモ
- **タブ**: 整理済み（小さく）/ 未整理（メイン）
- 未整理タブ: フルスクリーン textarea
- 整理整頓ボタン → ボトムシートでプレビュー
- **登録種別**: 2種類のみ
  - **ナレッジ**: 知見・参考情報として登録
  - **タスク**: やることとして登録
- プレビュー候補:
  - 種別選択（ナレッジ / タスク）
  - **タスクの場合**:
    - 親タスク候補を表示（モック固定）
    - 「変更」で親タスク選択可能
    - **親タスク未選択 → 親タスクとして登録される**
    - 期限を選択: "今日" | "明日" | "今週" | "いつか"
  - **ナレッジの場合**:
    - タグ選択
  - 「追加」→ tasks/knowledgeに追加、メモから削除し整理済みへ
  - 「削除」→ 候補を破棄
  - **5秒以内の取り消し機能**（トースト）

### 7.3 タスク（親タスク一覧）
- **カテゴリフィルター**（チップ横スクロール）:
  - 「すべて」| 「仕事」| 「プライベート」| 「その他」
  - 選択中のカテゴリで親タスクをフィルタリング
- リスト表示:
  - タイトル
  - 進捗（例: 3/12）
  - 次の一手: 子タスク名1行
- 親タスクタップ → 親詳細（子一覧）へ遷移

### 7.3.1 親詳細（子タスク一覧）
- ヘッダー: 親タスク名、戻るボタン
- 子タスクリスト（優先順位順）:
  - 子タスク名、見積もり、期限ラベル
  - **左スワイプ: 完了**
  - **右スワイプ: 削除**
- 子タスクタップ → 子詳細へ遷移

### 7.3.2 子詳細（編集画面）
- 編集可能項目:
  - タイトル
  - 見積もり時間
  - 期限（dueType選択）
  - ステータス
  - 親タスク移動
- 「保存」「削除」ボタン

### 7.4 ナレッジ
- タグフィルタ（チップ横スクロール）
- カード:
  - 概要（title）
  - URL（あれば表示、タップで開く）
  - タグ（複数表示）
- 概要が空の場合: OGPタイトルをモック表示
- カードタップ → 編集ボトムシート:
  - 概要編集
  - URL編集
  - タグ選択（サジェスト + 新規作成）
  - 「削除」ボタン
- タグ管理: 新規登録 / 削除可能

### 7.5 集中モード
- **「これだけやれ」**（大きく表示）
- 上部: 親タスク名（小）
- 中央: **子タスク名（大きく強調表示）**
- **補足情報**（小さく表示）:
  - 予想時間（estimateMin）
  - 〆切（dueType）
  - 完了条件（completionCriteria）※AI生成、手動変更不可
- **カウントダウンタイマー**: 見積もり時間から開始
  - 一時停止 / 再開ボタン
  - 時間超過時: 色が変わる（赤系）
- 「詳細を見る」→ 親タスクに紐づく上位3件の子タスク表示
- 下部ボタン:
  - **「完了した」ボタン** → status=done、トースト、メインへ戻る
  - **「待ち」ボタン** → status=waiting、待ち中セクションへ移動、メインへ戻る
- 左上: ×（閉じる）

### 7.6 待ち解除確認ダイアログ
- **トリガー**: メイン画面の「待ち中」セクションのタスクをタップ
- **表示内容**:
  - タスク名（大きく）
  - 「返事が来ましたか？」
- **ボタン**:
  - **「はい」** → status を "active" に変更、todayFocusNeedsUpdate を true に、ダイアログを閉じる
  - **「詳細を見る」** → 子詳細（編集画面）へ遷移
  - **「まだ待ち」** → 何もせずダイアログを閉じる
- **UI**: センター配置のモーダルダイアログ（ボトムシートではない）

### 7.7 設定画面
- **アクセス**: メイン画面右上の設定アイコンをタップ
- **ヘッダー**: 「設定」、戻るボタン（×）
- **タブ**: 「メモ」|「要約」
- **メモタブ**:
  - 自分の情報を入力する textarea
  - 「要約する」ボタン（タップで要約タブへ遷移、要約を生成）
  - 説明: 「あなたの情報を入力してください。AIがタスク管理に役立つアドバイスを生成します。」
- **要約タブ**:
  - AI生成の要約を表示（モック固定値）
  - 「再生成」ボタン（プロトタイプでは動作しない）
- **データリセット**ボタン（画面下部）

---

## 8. 検証ポイント

### 遷移/操作感
- [ ] タブタップで迷わず移動できる
- [ ] 横スワイプが自然（textarea/リストと競合しない）
- [ ] 集中モードが"余計な要素が消える"感覚になる
- [ ] タスク画面の階層遷移（親→子→詳細）が迷わない

### メイン
- [ ] 3カードの視認性は十分
- [ ] タスク名が大きく表示され読みやすい
- [ ] 「集中する」ボタンの意図が伝わる
- [ ] 「3つを更新」ボタンの発見しやすさ
- [ ] 待ち＆スケジュールの横並びレイアウトが使いやすい
- [ ] 設定アイコンが発見しやすい

### メモ
- [ ] 整理済み/未整理タブの切替が直感的
- [ ] 種別選択（ナレッジ/タスク）が直感的
- [ ] 親タスク選択UIが使いやすい
- [ ] 親タスク未選択で親タスク登録が分かりやすい
- [ ] 期限選択（いつかを含む）が直感的
- [ ] 5秒取り消しが発見しやすい

### タスク
- [ ] カテゴリフィルターが使いやすい
- [ ] 親一覧→子一覧の遷移が自然
- [ ] スワイプ完了/削除が発見しやすい
- [ ] 子詳細への導線が明確

### ナレッジ
- [ ] タグフィルタが使いやすい
- [ ] URL表示とOGP補完が分かりやすい
- [ ] タグのサジェスト/新規作成が直感的

### 集中モード
- [ ] 「これだけやれ」の強調が効果的
- [ ] タスク名が大きく表示され集中できる
- [ ] 完了条件の表示が有用
- [ ] カウントダウンの視認性
- [ ] 一時停止/再開が分かりやすい
- [ ] 「完了」「待ち」ボタンの使い分けが明確
- [ ] 「詳細を見る」で表示される情報が有用

### 待ち解除フロー
- [ ] 「待ち中」タスクのタップで確認ダイアログが表示される
- [ ] 「返事が来ましたか？」の意図が伝わる
- [ ] 3つのボタンの役割が明確
- [ ] 「はい」後にタスクがアクティブに戻る

### 設定画面
- [ ] メイン画面からの遷移が発見しやすい
- [ ] メモ/要約タブの切替が直感的
- [ ] 要約機能の意図が伝わる
- [ ] データリセットが発見しやすい

---

## 9. 検証ログ

### 2025-12-29（v1検証）
- 実施環境: ローカル / Chrome / Mac
- 結果: 基本的な画面遷移・操作感は確認できた
- 気づき:
  - 「今日やる」より「今やる」の方がコンセプトに合う
  - タスク画面は親→子の階層が必要
  - 集中画面にカウントダウンが欲しい
  - メモの整理済み/未整理の分離が必要
  - ナレッジにURL+タグ機能が必要
- 次のアクション: PROTOTYPE.md更新、index.html v2作成

### 2025-12-29（v2検証）
- 実施環境: ローカル / Chrome / Mac
- 結果: v2実装完了、追加フィードバックあり
- 気づき:
  - 「3つを更新」ボタンで手動再計算が必要
  - 集中画面に「これだけやれ」の強調表示が欲しい
  - 「待ち」状態への遷移ボタンが必要
  - 完了条件（completionCriteria）の表示が必要
  - Googleカレンダー連携（モック）でスケジュール表示
  - メモ→タスク追加時に期限選択が必要
- 次のアクション: PROTOTYPE.md v3更新、index.html v3作成

### 2025-12-29（v3→v4検証）
- 実施環境: ローカル / Chrome / Mac
- 結果: v3フィードバックを反映しv4へ
- 気づき:
  - レイアウト最適化（タイトル＆ボタン横並び、待ち＆スケジュール横並び）
  - 「今やる」→「集中する」に変更
  - カテゴリフィルター追加（タスク画面）
  - 設定画面追加（メモ＆要約機能モック）
  - メモ画面で種別選択（ナレッジ/タスク）を明確化
  - 親タスク未選択→親タスク登録フロー
  - dueType "なし"→"いつか"
- 次のアクション: index.html v4作成

### YYYY-MM-DD:
- 実施環境:
- 結果:
- 気づき:
- 次のアクション:
