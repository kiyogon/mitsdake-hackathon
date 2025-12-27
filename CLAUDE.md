# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**MITSUDAKE** - GTD-based task management web app focused on "3 tasks only" for daily focus. Single-user, personal productivity tool with Japanese UI.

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

```
docs/
├── 01_spec/          # Requirements (what to build)
│   ├── overview.md
│   ├── glossary.md
│   ├── requirements.md
│   ├── constraints.md
│   └── use_cases.md
├── 02_design/        # Design (how to build)
│   ├── domain_model.md
│   ├── basic_design.md
│   ├── detailed_design.md
│   ├── ui_flows.md
│   ├── api_contracts.md
│   └── technical_architecture.md
├── 03_prompts/       # AI evaluation prompts
├── 04_impl/          # Implementation plan
├── 05_test/          # Test plan
└── 90_decisions/     # Decision log

supabase/             # Database (see supabase/README.md)
├── config.toml
├── migrations/
└── README.md
```

## Documentation Priority

When specs conflict, follow the order defined in `docs/01_spec/overview.md`.

## UI Constraints (REQ-001)

- White background + monochrome base with light blue accent
- Red: overdue only
- Yellow: "proved" knowledge badge only
- No chat bubbles, AI logos, mic input, flashy gradients
