---
role: design
status: active
depends_on:
  - 01_spec/requirements.md
  - 02_design/technical_architecture.md
---
# 技術スタックとバージョン

## 方針
- 採用するフレームワーク/ライブラリとバージョンはこのドキュメントに集約する。
- バージョンは原則「major/minor固定、patchのみ更新」とする。
- マネージドサービスはバージョン固定できないため「managed (versionless)」と記載する。
- ORM は使用せず、Supabase API（PostgREST / RPC）+ `@supabase/supabase-js` のみで DB にアクセスする。
- 更新時は変更理由と影響範囲を 90_decisions/decision_log.md に記録する。

## 管理対象
### 1. ランタイム／フレームワーク
| 分類 | パッケージ | バージョン | 理由 |
| --- | --- | --- | --- |
| Node.js | `node` | 22.21.1 (LTS) | Active LTS の最新パッチ、Next.js 要件(>=20.9)を満たす |
| アプリ基盤 | `next` | 16.1.1 | npm latest の安定版、セキュリティ修正を含む |
| React | `react` / `react-dom` | 19.2.3 | npm latest の安定版、Next 16 と整合 |
| TypeScript | `typescript` | 5.9.3 | npm latest の安定版 |

### 2. UI / 状態管理
| 分類 | パッケージ | バージョン | 理由 |
| --- | --- | --- | --- |
| UI Kit | `shadcn-ui` + `@radix-ui/react-*` | 0.9.5 / 1.1.15 | ジェネレータは安定版、Radix は 1.x の安定ライン |
| スタイリング | `tailwindcss` | 3.4.19 (v3-lts) | LTS タグの安定版 |
| 状態管理 | `zustand` | 5.0.9 | npm latest の安定版 |
| データ取得キャッシュ | `@tanstack/react-query` | 5.90.12 | 5.x 安定ラインの最新パッチ |

### 3. バリデーション／DBクライアント
| 分類 | パッケージ | バージョン | 理由 |
| --- | --- | --- | --- |
| スキーマ / バリデーション | `zod` | 4.2.1 | npm latest の安定版 |
| DB クライアント | `@supabase/supabase-js` | 2.89.0 | 2.x 安定ラインの最新パッチ |

### 4. 認証・課金・メール
| 分類 | パッケージ | バージョン | 理由 |
| --- | --- | --- | --- |
| 認証 | Supabase Auth + `@supabase/auth-helpers-nextjs` | 0.15.0 | 公式ヘルパの最新安定版 |
| 課金 | `stripe` | 20.1.0 | npm latest の安定版 |
| メール送信 | `resend` | 6.6.0 | npm latest の安定版 |
| HTML処理 | `jsdom` | 27.4.0 | npm latest の安定版 |

### 5. テスト / 品質
| 分類 | パッケージ | バージョン | 理由 |
| --- | --- | --- | --- |
| ユニット / IT | `vitest` | 4.0.16 | npm latest の安定版 |
| E2E | `playwright` | 1.57.0 | npm latest の安定版 |
| Lint | `eslint` + `eslint-config-next` | 9.39.2 / 16.1.1 | Next 16 と整合する最新安定版 |
| フォーマッタ | `prettier` | 3.7.4 | npm latest の安定版 |

### 6. 開発効率ツール
| 分類 | パッケージ | バージョン | 理由 |
| --- | --- | --- | --- |
| HTTP クライアント | `ky` | 1.14.2 | npm latest の安定版 |
| Dev Proxy | `msw` | 2.12.6 | npm latest の安定版 |
| ロギング | `pino` | 10.1.0 | npm latest の安定版 |
| LLM連携(OpenAI) | `openai` | 6.15.0 | 公式 SDK の最新安定版 |
| LLM連携(Anthropic) | `@anthropic-ai/sdk` | 0.71.2 | 公式 SDK の最新安定版 |
| ファイル圧縮 | `jszip` | 3.10.1 | npm latest の安定版 |
| Supabase CLI | `supabase` | 2.70.5 | npm latest の安定版 |

### 7. CI / デプロイ
| 分類 | サービス | バージョン | 理由 |
| --- | --- | --- | --- |
| CI | GitHub Actions | managed (versionless) | 標準のCI環境 |
| デプロイ | Vercel | managed (versionless) | Preview/Promote フロー |

### 8. バージョン固定ポリシー
```jsonc
// package.json 抜粋
"engines": { "node": "22.21.x" },
"dependencies": {
  "next": "16.1.1",
  "react": "19.2.3",
  "react-dom": "19.2.3",
  "typescript": "5.9.3",
  "shadcn-ui": "0.9.5",
  "@radix-ui/react-dialog": "1.1.15",
  "tailwindcss": "3.4.19",
  "@tanstack/react-query": "5.90.12",
  "zustand": "5.0.9",
  "zod": "4.2.1",
  "@supabase/supabase-js": "2.89.0",
  "@supabase/auth-helpers-nextjs": "0.15.0",
  "stripe": "20.1.0",
  "resend": "6.6.0",
  "openai": "6.15.0",
  "@anthropic-ai/sdk": "0.71.2",
  "jsdom": "27.4.0",
  "jszip": "3.10.1",
  "ky": "1.14.2",
  "msw": "2.12.6",
  "pino": "10.1.0",
  "vitest": "4.0.16",
  "playwright": "1.57.0",
  "eslint": "9.39.2",
  "eslint-config-next": "16.1.1",
  "prettier": "3.7.4",
  "supabase": "2.70.5"
}
```

## 更新ルール
- バージョンを更新したら、ここに反映したうえで差分の理由と影響を decision_log に記録する。
