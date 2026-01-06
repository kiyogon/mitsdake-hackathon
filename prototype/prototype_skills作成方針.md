# Prototype Skills 作成方針

## 1. 概要

今回のMITSUDAKEプロトタイプ開発で得られた知見・パターンをClaude Codeのスキルとして定義し、今後のプロトタイプ開発で再利用可能にする。

---

## 2. 開発フロー

### 2.1 全体フロー図

```
①プロジェクト開始skill
    ↓
②要件ヒアリングskill → overview.md作成
    ↓
③【人間レビュー】overview.md確認
    ↓
④プロトタイプskill → PROTOTYPE.md作成
    ↓
⑤ドキュメントレビューskill（自動）
    ↓ NG → ④へ戻る
    ↓ OK
⑥index.html作成skill
    ↓
⑦コードレビューskill（自動）
    ↓ NG → ⑥へ戻る
    ↓ OK
⑧【人間レビュー】動くものを触って確認
    ↓
⑨フィードバックskill → feedback_YYYY-MM-DD-HHmm.md作成
    ↓
④へ戻る（完了まで繰り返し）
```

### 2.2 人間のタッチポイント（2箇所のみ）

| タイミング | 対象 | 目的 |
|-----------|------|------|
| ③ | overview.md | 方向性の確認（コーディング前） |
| ⑧ | index.html | **動くものを触ってフィードバック**（コア作業） |

### 2.3 成果物

```
prototype/
├── prototype_status.md      # プロジェクト状態管理
├── overview.md              # 要件概要
├── PROTOTYPE.md             # 詳細仕様書
├── index.html               # 動作するプロトタイプ（1ファイル完結）
└── feedback/
    └── feedback_YYYY-MM-DD-HHmm.md  # フィードバック履歴
```

---

## 3. スキル定義

### 3.1 スキル一覧（7つ）

| # | スキル名 | 役割 |
|---|---------|------|
| ① | `proto-init` | プロジェクト開始・設定 |
| ② | `proto-requirements` | 要件ヒアリング・overview.md作成 |
| ④ | `proto-spec` | PROTOTYPE.md作成 |
| ⑤ | `proto-doc-review` | ドキュメントレビュー（自動） |
| ⑥ | `proto-html-builder` | index.html作成 |
| ⑦ | `proto-code-review` | コードレビュー（自動） |
| ⑨ | `proto-feedback` | フィードバック処理 |

※③⑧は人間作業のためスキルなし

### 3.2 各スキルの詳細

#### ① `proto-init`（プロジェクト開始）
```markdown
## 実行内容
- prototype_status.md を作成（プロジェクト状態管理）
- ~/.claude/settings.json にプロジェクト権限を追加
  - allow: Read/Edit/Write (プロジェクトパス/**)
  - deny: .env.local, .env, secrets/

## 出力
- prototype_status.md（状態: 開始）
```

#### ② `proto-requirements`（要件ヒアリング）
```markdown
## 実行内容
- ユーザーに質問して要件を収集
- overview.md（概要）を作成
- 不明点があればユーザーに確認

## 出力
- overview.md
- prototype_status.md更新（状態: 要件定義完了）
```

#### ④ `proto-spec`（PROTOTYPE.md作成）
```markdown
## 実行内容
- overview.mdを元にPROTOTYPE.mdを作成
- データ準備の注意点:
  - 複数発生するデータは複数件準備
  - 改行する可能性があれば改行データを準備

## 出力
- PROTOTYPE.md
- prototype_status.md更新（状態: 仕様書作成完了）
```

#### ⑤ `proto-doc-review`（ドキュメントレビュー）
```markdown
## 実行内容（自動）
- 要件網羅チェック（overview.mdの内容がPROTOTYPE.mdに反映されているか）
- 矛盾チェック（データモデルと画面仕様の整合性）
- 機能欠落チェック（前バージョンから消えた機能がないか）
- 最新情報のみチェック（廃止済み情報が残っていないか）

## 判定
- 問題あり → ④へ戻る
- 問題なし → ⑥へ進む

## 出力
- prototype_status.md更新
```

#### ⑥ `proto-html-builder`（index.html作成）
```markdown
## 実行内容
- PROTOTYPE.mdを元にindex.htmlを作成（1ファイル完結）
- デザインテンプレート適用:
  1. prototype/design/templates/README.md を確認
  2. プロジェクトの特性（ターゲット層、雰囲気）に合うテンプレートを選択
  3. 選択したテンプレート（例: retro.md）をprototype/design/style.mdにコピー
  4. style.mdの仕様に従ってCSSを実装
- ナレッジ活用:
  - うまくいったコードサンプル
  - うまくいかなかったコードサンプル（避けるべきパターン）

## デザインテンプレート選択基準
| テンプレート | 適したプロジェクト |
|-------------|-------------------|
| retro | 温かみ・落ち着き重視、30-50代向け |
| minimal | 洗練・プロ向け、ビジネス系 |
| dark | エンジニア向け、長時間利用 |
| nature | 癒し・ウェルネス系 |
| pop | 若者向け・カジュアル |

## 技術制約
- ビルドツール不使用
- 外部API不使用（モックで対応）
- localStorage のみ使用
- モバイルファースト（375px × 812px）

## 出力
- prototype/design/style.md（選択したテンプレート）
- index.html
- prototype_status.md更新（状態: 実装完了）
```

#### ⑦ `proto-code-review`（コードレビュー）
```markdown
## 実行内容（自動）
- コード品質チェック（ナレッジ活用）
- PROTOTYPE.mdとの整合性チェック（仕様が反映されているか）

## 判定
- 問題あり → ⑥へ戻る
- 問題なし → ⑧（人間レビュー）へ進む

## 出力
- prototype_status.md更新
```

#### ⑨ `proto-feedback`（フィードバック処理）
```markdown
## 実行内容
- ユーザーからのフィードバックを受け取る
- feedback/feedback_YYYY-MM-DD-HHmm.md を作成
- 不明点があればユーザーに確認

## フィードバック受け取り方法
- ファイルで受け取った場合: そのまま処理
- チャットで受け取った場合: ファイルを自動作成してから処理

## 次のステップ
- 常に④（PROTOTYPE.md作成）へ戻る

## 出力
- feedback/feedback_YYYY-MM-DD-HHmm.md
- prototype_status.md更新（状態: フィードバック受領）
```

---

## 4. ディレクトリ構成

```
skills/
├── proto-init/
│   └── skill.md
├── proto-requirements/
│   └── skill.md
├── proto-spec/
│   ├── skill.md
│   └── templates/
│       └── PROTOTYPE_TEMPLATE.md
├── proto-doc-review/
│   ├── skill.md
│   └── checklists/
│       ├── coverage_checklist.md
│       ├── consistency_checklist.md
│       └── feature_diff_checklist.md
├── proto-html-builder/
│   ├── skill.md
│   ├── knowledge/
│   │   ├── css_patterns.md
│   │   ├── js_patterns.md
│   │   ├── good_samples.md      # うまくいったコード
│   │   └── bad_samples.md       # うまくいかなかったコード
│   └── design/                  # ※ prototype/design への参照
│       ├── design.md            # デザイン生成プロンプト
│       ├── style.md             # 適用中のデザイン仕様
│       └── templates/           # デザインテンプレート集
│           ├── README.md        # テンプレート一覧・比較
│           ├── retro.md         # 紙の手帳スタイル
│           ├── minimal.md       # ミニマルスタイル
│           ├── dark.md          # ダークスタイル
│           ├── nature.md        # ナチュラルスタイル
│           └── pop.md           # ポップスタイル
├── proto-code-review/
│   └── skill.md
└── proto-feedback/
    ├── skill.md
    └── templates/
        └── feedback_template.md
```

---

## 5. ナレッジ

### 5.1 デザインテンプレート（prototype/design/）
プロジェクトに合ったデザインを選択して適用する。

| テンプレート | コンセプト | 主なカラー | ターゲット |
|-------------|-----------|-----------|-----------|
| retro | 紙の手帳 | クリーム + テラコッタ | 30-50代 |
| minimal | 余白の美学 | 白 + 黒 | プロ向け |
| dark | 夜の作業部屋 | ダーク + ブルー | エンジニア |
| nature | 森の中の小屋 | アイボリー + グリーン | ウェルネス |
| pop | カラフルな文房具 | 白 + パープル | 若者向け |

**適用手順:**
1. README.mdでテンプレート比較
2. プロジェクトに合うものを選択
3. 選択したテンプレートをstyle.mdにコピー
4. style.mdの仕様に従ってCSS実装

### 5.2 CSSパターン
- phone-frame レイアウト
- スライダー（横スワイプ）
- ボトムシート
- モーダルダイアログ
- アコーディオン
- トースト通知
- チップ/タグ

### 5.3 JSパターン
- localStorage 永続化（バージョン管理）
- タッチ/マウス スワイプ
- 画面遷移（タブ + スワイプ）
- フォーム状態管理
- タイマー

### 5.4 デザイントークン
- カラーパレット
- タイポグラフィ
- スペーシング
- 角丸

---

## 6. 実装ステップ

### Phase 1: ナレッジ抽出
- [ ] 今回のindex.htmlからCSSパターンを抽出
- [ ] 今回のindex.htmlからJSパターンを抽出
- [ ] うまくいった/いかなかったコードサンプルを整理
- [ ] デザイントークンを整理

### Phase 2: テンプレート作成
- [ ] PROTOTYPE_TEMPLATE.md 作成
- [ ] feedback_template.md 作成

### Phase 3: スキル定義（7つ）
- [ ] project-init/skill.md
- [ ] requirements/skill.md
- [ ] prototype-spec/skill.md
- [ ] doc-review/skill.md + チェックリスト
- [ ] html-builder/skill.md
- [ ] code-review/skill.md
- [ ] feedback/skill.md

### Phase 4: テスト
- [ ] 別プロジェクトで試用
- [ ] フロー全体の動作確認

### Phase 5: 改善
- [ ] 実際に使ってフィードバック収集
- [ ] パターン追加・改善

---

## 7. 参考

- 今回のプロトタイプ: `/prototype/index.html`
- 仕様書: `/prototype/PROTOTYPE.md`
- フィードバック履歴: `/prototype/feedback/`
