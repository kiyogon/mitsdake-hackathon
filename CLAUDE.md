---
role: guide
depends_on:
  - docs/README.md
---
# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**MITSDAKE** - GTD-based task management web app focused on "3 tasks only" for daily focus. Single-user, personal productivity tool with Japanese UI.

Core concept: Auto-select today's 3 tasks using scoring algorithm, minimize decision fatigue.

## Tech Stack

- **Frontend**: Next.js (App Router) on Vercel
- **Backend/BFF**: Vercel Functions (Node.js)
- **Database**: Supabase PostgreSQL + Realtime
- **Timezone**: Asia/Tokyo

## Commands

```bash
# Supabase migrations
supabase db pull              # Fetch latest schema
supabase db push              # Push local changes to remote
supabase migration new <name> # Create new migration file
supabase start                # Start local DB

# App (when implemented)
npm install
npm run dev
npm run build
npm run test
npm run lint
```

## Architecture

```
Client (Next.js/Vercel)
  ↓ REST API
BFF (Vercel Functions)
  ↓ Supabase JS SDK
Supabase (Postgres + Realtime)
```

**Key API endpoints** (docs/02_design/api_contracts.md):
- `/tasks`, `/knowledge`, `/memo`, `/daily-focus` - CRUD
- `/internal/evaluate-tasks` - Task scoring
- `/internal/calc-today-focus` - Daily 3-task selection
- `/internal/sort-memo` - Memo organization
- `/internal/apply-candidate` - Apply memo sorting results

**Realtime channels**: `tasks`, `daily_focus`, `memo`, `knowledge`

## Domain Entities

- **Task**: status (active/waiting/someday/done), next_step, due_at, estimated_minutes
- **TaskScore**: impact_score, urgency_score, priority_score
- **DailyFocus**: date, task_ids[3], completed_count
- **MemoDocument**: body with boundary marker separating sorted/unsorted
- **SortingCandidate**: kind (task/knowledge/task_update), status (pending/applied)
- **KnowledgeItem**: stage (trial/proved)

## Today Score Algorithm (REQ-002)

```
score = 1.2*urgency + 1.0*impact + 0.8*staleness - 0.6*effort - 1.5*blocked
```

Features (0-1 scale):
- urgency: `clamp((24h - time_remaining) / 24h, 0, 1)`
- impact: `TaskScore.impact_score / 5`
- staleness: `min(days_since_touched / 14, 1)`
- effort: `min(estimated_minutes / 90, 1)`
- blocked: `1 if status=waiting else 0`

Guardrails:
- At least 1 task due within 24h (if exists)
- If total estimate > 180min, prioritize tasks ≤ 60min

## Documentation Structure

Start with `docs/README.md` for the full structure, roles, and work guide.

## Documentation Priority

When specs conflict, follow the order defined in `docs/README.md`.

## UI Constraints (REQ-001)

- White background + monochrome base with light blue accent
- Red: overdue only
- Yellow: "proved" knowledge badge only
- No chat bubbles, AI logos, mic input, flashy gradients

## Claude Code Behavior Rules

### 基本方針
- 常に日本語で回答する
- ユーザーが指示した内容のみに集中して対応する
- 勝手な提案や代替手段の提示は行わない

### 回答品質の管理
- 出力が不完全になる場合や省略が必要な場合は、作業を停止して状況を説明する
- 最適な回答に必要な情報が不足している場合は、作業前にユーザーに質問する

### 質問タイプ別の対応
**分析・調査系の質問**
- 「なぜ」「どうして」「原因は」「理由は」等の質問 → 原因・理由の説明のみ回答
- 「調査して」「確認して」等の指示 → 調査結果・分析結果のみ提供
- これらの質問に対して自動的にコード修正や実装は行わない

**作業系の指示**
- 「修正して」「実装して」「作成して」「変更して」等の明示的な指示があった場合のみコーディングを実行
- 作業系の指示がない限り、コードの変更や新規作成は行わない

### その他ルール
- **代替処理の禁止**: ツールが失敗した場合、勝手に代替手段で処理を続行しない。ブロッカーとして STATUS.md に記録し、ユーザーに報告する。
- **判断の確認**: 指示にない重要な判断が必要な場合は、ユーザーに確認を取る。
