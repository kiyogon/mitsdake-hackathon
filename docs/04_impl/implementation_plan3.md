# 実装計画 Phase 3: ユースケース刷新対応

> **作成日**: 2026-01-12
> **前提**: [implementation_plan2.md](./implementation_plan2.md) の Phase 10-14 を基盤とする
> **対象**: use_cases.md の刷新に伴う差分実装

## 概要

### 今回の変更点（use_cases.md 刷新）

| 項目 | 旧仕様（Phase 2） | 新仕様（Phase 3） |
|------|------------------|------------------|
| 集中モードボタン | 「あとで」ボタン | **「保留」ボタン**（経過時間を保存） |
| プロファイル用語 | プロファイル / AI要約 | **プロフィールメモ / AI整理済みプロフィール** |
| タスク候補操作 | やる / 捨てる | **タスクへ / スキップ** |
| ノート候補操作 | ノート行き / 捨てる | **ノートへ / スキップ** |
| 候補処理後フロー | 即時反映 | **「3つだけを更新しますか？」ダイアログ** |
| 3つだけ画面下部 | スケジュールのみ | **待ち（2カラム）+ スケジュール（2カラム）** |
| やること表示 | タブ切り替え | **表示切り替え**（タブではない） |
| 雑メモ画面構成 | 未整理タブ / やることタブ | **雑メモ / やること 表示切り替え** |

### 技術的な変更点

1. **タイマー経過時間の保存機能追加**
2. **候補適用後の確認ダイアログフロー追加**
3. **3つだけ画面の待ちリスト表示追加**
4. **用語・ラベルの一括変更**

---

## Phase 15: DB追加マイグレーション

### 15.0 todos テーブルへの waiting ステータス追加

```sql
-- supabase/migrations/20260112000000_add_waiting_status.sql

-- Phase 2 の todos テーブルには waiting ステータスが未定義のため追加
-- 「待ち」リスト（UC-002）で使用する
ALTER TABLE todos DROP CONSTRAINT todos_status_check;
ALTER TABLE todos ADD CONSTRAINT todos_status_check
  CHECK (status IN ('active', 'waiting', 'completed', 'deleted'));

COMMENT ON COLUMN todos.status IS 'やることのステータス。active: アクティブ、waiting: 待ち、completed: 完了、deleted: 削除済み';
```

### 15.1 todos テーブルへの経過時間カラム追加

```sql
-- supabase/migrations/20260112000001_add_elapsed_seconds.sql

-- 経過時間保存用カラム追加（保留ボタン対応）
ALTER TABLE todos ADD COLUMN elapsed_seconds INTEGER DEFAULT 0;

COMMENT ON COLUMN todos.elapsed_seconds IS '集中モードでの累計経過時間（秒）。保留ボタンで保存される。';
```

### 15.2 sorting_candidates テーブルへの session_id カラム追加と status 制約更新

```sql
-- supabase/migrations/20260112000002_update_sorting_candidates.sql

-- AI整理セッションを識別するカラム追加
ALTER TABLE sorting_candidates ADD COLUMN session_id UUID;

CREATE INDEX idx_sorting_candidates_session ON sorting_candidates(session_id);

COMMENT ON COLUMN sorting_candidates.session_id IS 'AI整理実行時に生成されるセッションID。同一整理セッション内の候補を識別する。';

-- status 制約を更新（discard/restored → skipped に変更）
-- Phase 2 では pending/applied/discarded/restored だったが、
-- Phase 3 では pending/applied/skipped に統一
ALTER TABLE sorting_candidates DROP CONSTRAINT sorting_candidates_status_check;
ALTER TABLE sorting_candidates ADD CONSTRAINT sorting_candidates_status_check
  CHECK (status IN ('pending', 'applied', 'skipped'));

-- 既存データのマイグレーション（discarded/restored → skipped）
UPDATE sorting_candidates SET status = 'skipped' WHERE status IN ('discarded', 'restored');

COMMENT ON COLUMN sorting_candidates.status IS '候補のステータス。pending: 未処理、applied: 採用済み、skipped: スキップ（雑メモに戻す）';
```

### 15.3 user_profiles テーブルのカラム名変更

```sql
-- supabase/migrations/20260112000003_rename_profile_columns.sql

-- 用語変更: profile_memo → profile_memo（変更なし）
-- 用語変更: profile_summary → ai_organized_profile
ALTER TABLE user_profiles RENAME COLUMN profile_summary TO ai_organized_profile;

COMMENT ON COLUMN user_profiles.ai_organized_profile IS '【AI】整理済みプロフィール。プロフィールメモをAIが整理した結果。';
```

---

## Phase 16: API差分実装

### 16.1 保留ボタン対応（経過時間保存）

#### `app/api/todos/[id]/hold/route.ts` - 新規

```typescript
import { withAuth } from '@/lib/api/auth';
import { NextResponse } from 'next/server';

// POST: やること保留（経過時間保存）
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  return withAuth(async (supabase, userId) => {
    const { elapsed_seconds } = await request.json();

    // バリデーション
    if (typeof elapsed_seconds !== 'number' || elapsed_seconds < 0) {
      return {
        success: false,
        error: { code: 'INVALID_INPUT', message: 'elapsed_seconds は0以上の整数である必要があります' }
      };
    }

    const todoId = params.id;

    // 既存の経過時間を取得
    const { data: todo, error: fetchError } = await supabase
      .from('todos')
      .select('elapsed_seconds')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !todo) {
      return {
        success: false,
        error: { code: 'NOT_FOUND', message: 'やることが見つかりません' }
      };
    }

    // 経過時間を累積
    const newElapsedSeconds = (todo.elapsed_seconds || 0) + elapsed_seconds;

    // 更新
    const { error: updateError } = await supabase
      .from('todos')
      .update({
        elapsed_seconds: newElapsedSeconds,
        last_action_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', todoId)
      .eq('user_id', userId);

    if (updateError) throw updateError;

    return {
      success: true,
      data: { elapsed_seconds: newElapsedSeconds },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

### 16.2 候補適用後の確認フロー対応

#### `app/api/internal/apply-candidate/route.ts` - 修正

**action パラメータの定義**:
- `apply`: やること/ノートとして採用する
- `skip`: 雑メモに元のテキストを戻す（Phase 2 の `restore` を置換）

> **注**: Phase 2 で定義されていた `discard`（完全破棄）と `restore`（雑メモに戻す）は廃止。
> use_cases.md UC-004 に基づき、「スキップ」は常に雑メモに元のテキストが残る動作とする。

```typescript
import { withAuth } from '@/lib/api/auth';

// POST: 整理候補の適用
export async function POST(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { candidate_id, action } = await request.json();

    // action のバリデーション（apply / skip のみ許可）
    const validActions = ['apply', 'skip'];
    if (!validActions.includes(action)) {
      return {
        success: false,
        error: { code: 'INVALID_ACTION', message: `action は ${validActions.join(', ')} のいずれかである必要があります` }
      };
    }

    const { data: candidate, error } = await supabase
      .from('sorting_candidates')
      .select('*')
      .eq('id', candidate_id)
      .eq('user_id', userId)
      .single();

    if (error || !candidate) {
      return {
        success: false,
        error: { code: 'NOT_FOUND', message: '候補が見つかりません' }
      };
    }

    let createdId: string | undefined;

    if (action === 'apply') {
      if (candidate.kind === 'todo') {
        // Todo を作成
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('user_id', userId)
          .single();

        const nextStep = await generateNextStepWithAI(candidate.title, profile);

        const { data: todo } = await supabase
          .from('todos')
          .insert({
            user_id: userId,
            title: candidate.title,
            due_date: candidate.suggested_due_date,
            next_step: nextStep,
          })
          .select()
          .single();

        createdId = todo?.id;
      } else {
        // Note を作成
        const { data: note } = await supabase
          .from('notes')
          .insert({
            user_id: userId,
            content: candidate.original_text,
          })
          .select()
          .single();

        createdId = note?.id;
      }

      await supabase
        .from('sorting_candidates')
        .update({ status: 'applied', applied_at: new Date().toISOString() })
        .eq('id', candidate_id);

    } else if (action === 'skip') {
      // スキップ: 雑メモに元のテキストを戻す
      const { data: memo } = await supabase
        .from('raw_memos')
        .select('content')
        .eq('user_id', userId)
        .single();

      const newContent = (memo?.content || '') + '\n' + candidate.original_text;

      await supabase
        .from('raw_memos')
        .upsert({ user_id: userId, content: newContent.trim(), updated_at: new Date().toISOString() })
        .eq('user_id', userId);

      await supabase
        .from('sorting_candidates')
        .update({ status: 'skipped' })
        .eq('id', candidate_id);
    }

    // 適用後、残りの pending 候補数をチェック
    const { count: pendingTodoCount } = await supabase
      .from('sorting_candidates')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'pending')
      .eq('kind', 'todo');

    const { count: pendingNoteCount } = await supabase
      .from('sorting_candidates')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'pending')
      .eq('kind', 'note');

    // やること候補が全て処理され、1件以上適用された場合
    const { count: appliedTodoCount } = await supabase
      .from('sorting_candidates')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'applied')
      .eq('kind', 'todo')
      .eq('session_id', candidate.session_id);

    return {
      success: true,
      data: {
        created_id: createdId,
        pending_todo_count: pendingTodoCount || 0,
        pending_note_count: pendingNoteCount || 0,
        should_prompt_daily_focus_update: (
          pendingTodoCount === 0 &&
          (appliedTodoCount || 0) > 0
        ),
      },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

### 16.3 雑メモ整理API - session_id 対応

#### `app/api/internal/sort-memo/route.ts` - 修正

```typescript
import { v4 as uuidv4 } from 'uuid';

// 変更点: セッションIDを生成し、候補に付与する

export async function POST(request: Request) {
  return withAuth(async (supabase, userId) => {
    // セッションIDを生成（同一整理セッション内の候補を識別）
    const sessionId = uuidv4();

    // ... 既存のAI整理処理 ...

    // 候補をDBに保存（session_id を付与）
    const candidatesToInsert = aiCandidates.map(c => ({
      user_id: userId,
      session_id: sessionId,
      kind: c.kind,
      original_text: c.original_text,
      title: c.title,
      suggested_due_date: c.suggested_due_date,
      status: 'pending',
      created_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from('sorting_candidates')
      .insert(candidatesToInsert);

    if (error) throw error;

    return {
      success: true,
      data: {
        session_id: sessionId,
        candidates: candidatesToInsert,
      },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

### 16.4 待ちリスト取得API

#### `app/api/todos/waiting/route.ts` - 新規

```typescript
import { withAuth } from '@/lib/api/auth';

// GET: 待ちリスト取得（status=waiting）
export async function GET(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { data: waitingTodos, error } = await supabase
      .from('todos')
      .select('id, title, due_date, next_step, created_at')
      .eq('user_id', userId)
      .eq('status', 'waiting')
      .order('created_at', { ascending: false });

    if (error) throw error;

    return {
      success: true,
      data: { waiting_todos: waitingTodos || [] },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

### 16.5 待ちからアクティブへの status 変更 API

#### `app/api/todos/[id]/activate/route.ts` - 新規

```typescript
import { withAuth } from '@/lib/api/auth';
import { NextResponse } from 'next/server';

// POST: 待ち状態のやることをアクティブに戻す
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  return withAuth(async (supabase, userId) => {
    const todoId = params.id;

    // 対象のやることを取得
    const { data: todo, error: fetchError } = await supabase
      .from('todos')
      .select('id, status')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !todo) {
      return {
        success: false,
        error: { code: 'NOT_FOUND', message: 'やることが見つかりません' }
      };
    }

    // status=waiting のみ activate 可能
    if (todo.status !== 'waiting') {
      return {
        success: false,
        error: { code: 'INVALID_STATUS', message: '待ち状態のやることのみアクティブにできます' }
      };
    }

    // status を active に変更
    const { error: updateError } = await supabase
      .from('todos')
      .update({
        status: 'active',
        last_action_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', todoId)
      .eq('user_id', userId);

    if (updateError) throw updateError;

    return {
      success: true,
      data: { status: 'active' },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

### 16.6 プロフィール API カラム名対応

#### `app/api/profile/route.ts` - 修正

```typescript
// GET: プロフィール取得
export async function GET(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { data: profile, error } = await supabase
      .from('user_profiles')
      .select('profile_memo, ai_organized_profile, updated_at')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;

    return {
      success: true,
      data: {
        profile_memo: profile?.profile_memo || '',
        ai_organized_profile: profile?.ai_organized_profile || '',
        updated_at: profile?.updated_at || null,
      },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}

// PUT: プロフィールメモ更新
export async function PUT(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { profile_memo } = await request.json();

    const { error } = await supabase
      .from('user_profiles')
      .upsert({
        user_id: userId,
        profile_memo,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    if (error) throw error;

    return {
      success: true,
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

#### `app/api/profile/organize/route.ts` - 新規（旧summarizeを置換）

```typescript
import { withAuth } from '@/lib/api/auth';
import { organizeProfileWithAI } from '@/lib/ai/gemini-v2';

// POST: 【AI】プロフィール整理
export async function POST(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { data: profile, error: fetchError } = await supabase
      .from('user_profiles')
      .select('profile_memo')
      .eq('user_id', userId)
      .single();

    if (fetchError || !profile?.profile_memo) {
      return {
        success: false,
        error: { code: 'NO_PROFILE', message: 'プロフィールメモが未設定です' }
      };
    }

    // 【AI】整理実行
    const aiOrganizedProfile = await organizeProfileWithAI(profile.profile_memo);

    const { error: updateError } = await supabase
      .from('user_profiles')
      .update({
        ai_organized_profile: aiOrganizedProfile,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    if (updateError) throw updateError;

    return {
      success: true,
      data: { ai_organized_profile: aiOrganizedProfile },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

---

## Phase 17: AI連携差分実装

### 17.1 プロンプト更新

#### `lib/ai/prompts-v2.ts` - 新規

```typescript
// 用語変更を反映したプロンプト

export const SELECT_DAILY_FOCUS_PROMPT_V2 = `
あなたはやること推進のエキスパートです。GTDとタスク管理の概念に基づき、
以下のやることリストから「今やるべき3つ」を選んでください。

【選定基準】
1. 早めに手を付けるべきものを優先
   - 期限が近いもの
   - 長期間放置されているもの
2. ユーザーがやりたくなさそうなものを優先
   - 億劫そうなやること
   - 先延ばしにしがちなやること

【プロフィール情報】
{aiOrganizedProfile}

【やることリスト】
{todoList}

【出力形式】
JSON形式で3件のtodo_idを返してください。
{"todo_ids": ["id1", "id2", "id3"]}
`;

export const GENERATE_NEXT_STEP_PROMPT_V2 = `
あなたはやること推進のコーチです。
以下のやることを始めるための「最初の一手（Baby Step）」を提案してください。

【やること】
{todoTitle}

【プロフィール情報】
{aiOrganizedProfile}

【要件】
- 5分以内で完了できる具体的な行動
- 道具や場所を明示（例: "Notionを開いて"、"メールアプリで"）
- 成果物を明示（例: "タイトルを書く"、"1件送る"）

【出力形式】
{"next_step": "具体的な行動"}
`;

export const SORT_MEMO_PROMPT_V2 = `
あなたは雑メモ整理のエキスパートです。
以下の雑メモから「やること」と「ノート（知識メモ）」を抽出してください。

【雑メモ】
{rawMemoContent}

【プロフィール情報】
{aiOrganizedProfile}

【抽出ルール】
- やること: 行動を伴うもの、期限があるもの
- ノート: 知識、参考情報、レシピなど
- 期限の認識:
  - "明日" → 翌日の日付
  - "明後日" → 2日後
  - "今度の土曜日" → 次の土曜日
  - "来週" → 来週の月曜日
  - 認識できない場合は null

【今日の日付】
{today}

【出力形式】
{
  "candidates": [
    {
      "original_text": "元のテキスト",
      "kind": "todo" | "note",
      "title": "抽出されたタイトル",
      "suggested_due_date": "YYYY-MM-DD" | null
    }
  ]
}
`;

export const ORGANIZE_PROFILE_PROMPT = `
以下のプロフィールメモを整理してください。
やること選定の参考になるよう、性格や作業スタイルの特徴を簡潔にまとめてください。

【プロフィールメモ】
{profileMemo}

【出力形式】
{"ai_organized_profile": "整理されたプロフィール（150文字以内）"}
`;
```

### 17.2 AI関数更新

#### `lib/ai/gemini-v2.ts` - 新規

```typescript
import {
  generateWithRetry,
  safeParseJson,
} from './client';
import {
  SELECT_DAILY_FOCUS_PROMPT_V2,
  GENERATE_NEXT_STEP_PROMPT_V2,
  SORT_MEMO_PROMPT_V2,
  ORGANIZE_PROFILE_PROMPT,
} from './prompts-v2';

interface UserProfileV2 {
  profile_memo: string;
  ai_organized_profile: string;
}

// 【AI】3つだけ選定
export async function selectDailyFocusWithAI(
  todos: Todo[],
  profile: UserProfileV2 | null
): Promise<string[]> {
  const todoList = todos.map(t => ({
    id: t.id,
    title: t.title,
    due_date: t.due_date,
    last_action_at: t.last_action_at,
    elapsed_seconds: t.elapsed_seconds || 0,
  }));

  const prompt = SELECT_DAILY_FOCUS_PROMPT_V2
    .replace('{aiOrganizedProfile}', profile?.ai_organized_profile || '（プロフィール未設定）')
    .replace('{todoList}', JSON.stringify(todoList, null, 2));

  try {
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<{ todo_ids: string[] }>(text);

    if (!json || !Array.isArray(json.todo_ids)) {
      console.error('Invalid AI response:', text);
      return todos.slice(0, 3).map(t => t.id);
    }

    return json.todo_ids;
  } catch (error) {
    console.error('AI selection failed:', error);
    return todos.slice(0, 3).map(t => t.id);
  }
}

// 【AI】次の一手生成
export async function generateNextStepWithAI(
  title: string,
  profile: UserProfileV2 | null
): Promise<string> {
  const prompt = GENERATE_NEXT_STEP_PROMPT_V2
    .replace('{todoTitle}', title)
    .replace('{aiOrganizedProfile}', profile?.ai_organized_profile || '（プロフィール未設定）');

  try {
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<{ next_step: string }>(text);

    if (!json || !json.next_step) {
      return `「${title}」を始める準備をする`;
    }

    return json.next_step;
  } catch (error) {
    console.error('AI next step generation failed:', error);
    return `「${title}」を始める準備をする`;
  }
}

// 【AI】雑メモ整理
export async function sortMemoWithAI(
  content: string,
  profile: UserProfileV2 | null
): Promise<SortingCandidate[]> {
  const today = new Date().toISOString().split('T')[0];
  const prompt = SORT_MEMO_PROMPT_V2
    .replace('{rawMemoContent}', content)
    .replace('{aiOrganizedProfile}', profile?.ai_organized_profile || '（プロフィール未設定）')
    .replace('{today}', today);

  try {
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<{ candidates: SortingCandidate[] }>(text);

    if (!json || !Array.isArray(json.candidates)) {
      return [];
    }

    return json.candidates;
  } catch (error) {
    console.error('AI sort memo failed:', error);
    return [];
  }
}

// 【AI】プロフィール整理（旧: summarizeProfileWithAI）
// 出力は150文字以内に制限（REQ-007: 3つだけ選定の参考情報として活用しやすい長さ）
const MAX_PROFILE_LENGTH = 150;

export async function organizeProfileWithAI(profileMemo: string): Promise<string> {
  const prompt = ORGANIZE_PROFILE_PROMPT
    .replace('{profileMemo}', profileMemo);

  try {
    const text = await generateWithRetry(prompt);
    const json = safeParseJson<{ ai_organized_profile: string }>(text);

    if (!json || !json.ai_organized_profile) {
      return profileMemo.slice(0, MAX_PROFILE_LENGTH);
    }

    // AI応答が150文字を超えた場合も切り捨て（プロンプトで指示しているが念のため検証）
    const result = json.ai_organized_profile;
    if (result.length > MAX_PROFILE_LENGTH) {
      console.warn(`AI organized profile exceeded ${MAX_PROFILE_LENGTH} chars, truncating`);
      return result.slice(0, MAX_PROFILE_LENGTH);
    }

    return result;
  } catch (error) {
    console.error('AI organize profile failed:', error);
    return profileMemo.slice(0, MAX_PROFILE_LENGTH);
  }
}
```

---

## Phase 18: UI差分実装

### 18.1 集中モード - 保留ボタン対応

#### `components/focus/FocusMode.tsx` - 修正

> **実装方針**: 既存の FocusMode.tsx（Phase 2 実装）をベースに差分を適用する。
> 既存のスタイル・レイアウトは維持し、以下の変更のみ行う。

**変更点**:
1. 「あとで」→「保留」にラベル変更
2. 保留時に経過時間をAPIに送信
3. 「できた」押下後に「次の一手を続ける」「3つだけに戻る」オプションを表示
4. スワイプ操作で「おしまい」「削除」を実行

```typescript
import { useState, useEffect } from 'react';

interface FocusModeProps {
  todo: Todo | null;
  isOpen: boolean;
  onClose: () => void;
  onComplete?: () => void;
}

export function FocusMode({ todo, isOpen, onClose, onComplete }: FocusModeProps) {
  // 既存 state
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);

  // Phase 3 追加 state
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showDoneOptions, setShowDoneOptions] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isGeneratingNextStep, setIsGeneratingNextStep] = useState(false);

  // スワイプ検出用 state
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const minSwipeDistance = 100;

  // タイマー初期値設定
  useEffect(() => {
    if (isOpen && todo) {
      setRemainingSeconds((todo.estimate_min || 25) * 60);
      setElapsedSeconds(0);
      setIsRunning(true);
      setShowDoneOptions(false);
    }
  }, [isOpen, todo]);

  // タイマー更新
  useEffect(() => {
    if (!isOpen || !isRunning) return;

    const interval = setInterval(() => {
      setRemainingSeconds(prev => prev - 1);
      setElapsedSeconds(prev => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, isRunning]);

  // 時間フォーマット（既存維持）
  const formatTime = (seconds: number) => {
    const absSeconds = Math.abs(seconds);
    const mins = Math.floor(absSeconds / 60);
    const secs = absSeconds % 60;
    const sign = seconds < 0 ? '+' : '';
    return `${sign}${mins}:${String(secs).padStart(2, '0')}`;
  };

  // スワイプハンドラ
  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isRightSwipe) handleFinish();
    else if (isLeftSwipe) handleDelete();

    setTouchStart(null);
    setTouchEnd(null);
  };

  // おしまいハンドラ（status=completed）
  const handleFinish = async () => {
    if (!todo || isCompleting) return;
    setIsCompleting(true);
    try {
      await fetch(`/api/todos/${todo.id}/complete`, { method: 'POST' });
      await fetch('/api/internal/calc-today-focus', { method: 'POST' });
      onComplete?.();
      onClose();
    } catch (error) {
      console.error('Failed to complete todo:', error);
    } finally {
      setIsCompleting(false);
    }
  };

  // 削除ハンドラ（status=deleted）
  const handleDelete = async () => {
    if (!todo || isCompleting) return;
    setIsCompleting(true);
    try {
      await fetch(`/api/todos/${todo.id}`, {
        method: 'DELETE',
      });
      await fetch('/api/internal/calc-today-focus', { method: 'POST' });
      onComplete?.();
      onClose();
    } catch (error) {
      console.error('Failed to delete todo:', error);
    } finally {
      setIsCompleting(false);
    }
  };

  // 保留ボタンハンドラ（経過時間を保存）
  const handleHold = async () => {
    if (todo && elapsedSeconds > 0) {
      try {
        await fetch(`/api/todos/${todo.id}/hold`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ elapsed_seconds: elapsedSeconds }),
        });
      } catch (error) {
        console.error('Failed to save elapsed time:', error);
      }
    }
    onClose();
  };

  // 「次の一手を続ける」ハンドラ
  const handleContinueNextStep = async () => {
    if (!todo) return;
    setIsGeneratingNextStep(true);
    try {
      const res = await fetch('/api/internal/generate-next-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ todo_id: todo.id, title: todo.title }),
      });
      const data = await res.json();
      if (data.success) {
        // 次の一手が更新されたので画面をリセット
        setShowDoneOptions(false);
        setRemainingSeconds((todo.estimate_min || 25) * 60);
        setElapsedSeconds(0);
      }
    } catch (error) {
      console.error('Failed to generate next step:', error);
    } finally {
      setIsGeneratingNextStep(false);
    }
  };

  // 「3つだけに戻る」ハンドラ
  const handleBackToDaily = async () => {
    await fetch('/api/internal/calc-today-focus', { method: 'POST' });
    onClose();
  };

  if (!isOpen) return null;

  const isOvertime = remainingSeconds < 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-white flex flex-col"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {/* ヘッダー - 既存スタイル維持 */}
      <div className="flex justify-start p-4">
        <button
          onClick={onClose}
          className="text-text-secondary hover:text-text-primary text-2xl"
          aria-label="閉じる"
        >
          ×
        </button>
      </div>

      {/* メインコンテンツ - 既存スタイル維持 */}
      <div className="flex-1 flex flex-col px-6 overflow-y-auto">
        <h1 className="text-2xl font-bold text-terracotta text-center mb-8">
          これだけやれ
        </h1>

        <div className="flex-1 flex items-center justify-center mb-8">
          <p className="text-3xl font-bold text-text-primary text-center leading-relaxed">
            {todo?.next_step || todo?.title}
          </p>
        </div>

        {/* タイマー - 既存スタイル維持 */}
        <div className="text-center mb-6">
          <div className={`text-5xl font-mono font-bold mb-4 ${
            isOvertime ? "text-red-500" : "text-text-primary"
          }`}>
            {formatTime(remainingSeconds)}
          </div>
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`px-6 py-2 rounded-full text-sm font-medium transition-colors ${
              isRunning
                ? "bg-surface text-text-secondary hover:bg-gray-200"
                : "bg-terracotta text-white hover:bg-terracotta/90"
            }`}
          >
            {isRunning ? "⏸ 一時停止" : "▶ 再開"}
          </button>
        </div>

        {/* やること名（アコーディオン）- 既存スタイル維持 */}
        <div className="mb-8">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-sm text-text-secondary flex items-center gap-1"
          >
            {isExpanded ? '▼' : '▶'} {todo?.title}
          </button>
        </div>
      </div>

      {/* スワイプヒント */}
      <div className="flex justify-between px-4 py-2 text-xs text-text-secondary">
        <span>← 削除</span>
        <span>おしまい →</span>
      </div>

      {/* 下部ボタン */}
      <div className="flex flex-col gap-3 p-6 pb-8">
        {showDoneOptions ? (
          <>
            <button
              onClick={handleContinueNextStep}
              disabled={isGeneratingNextStep}
              className="btn bg-terracotta text-white py-4 text-lg font-medium disabled:opacity-50"
            >
              {isGeneratingNextStep ? "生成中..." : "次の一手を続ける"}
            </button>
            <button
              onClick={handleBackToDaily}
              className="btn bg-olive text-white py-4 text-lg font-medium"
            >
              3つだけに戻る
            </button>
          </>
        ) : (
          <div className="flex gap-4">
            <button
              onClick={handleHold}
              className="flex-1 btn bg-surface text-text-primary py-4 text-lg font-medium"
            >
              保留
            </button>
            <button
              onClick={() => setShowDoneOptions(true)}
              disabled={isCompleting}
              className="flex-1 btn bg-terracotta text-white py-4 text-lg font-medium disabled:opacity-50"
            >
              できた
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
```

### 18.2 候補カード - スワイプ対応

#### `components/memo/CandidateCard.tsx` - 新規

```typescript
import { useState } from 'react';

interface CandidateCardProps {
  candidate: SortingCandidate;
  onAction: (action: 'apply' | 'skip') => void;
}

export function CandidateCard({ candidate, onAction }: CandidateCardProps) {
  const isTodo = candidate.kind === 'todo';

  // スワイプ検出用state
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const minSwipeDistance = 100; // 最小スワイプ距離（px）

  // スワイプハンドラ
  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const currentX = e.targetTouches[0].clientX;
    setTouchEnd(currentX);
    if (touchStart) {
      setSwipeOffset(currentX - touchStart);
    }
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) {
      setSwipeOffset(0);
      return;
    }
    const distance = touchEnd - touchStart;
    const isLeftSwipe = distance < -minSwipeDistance;
    const isRightSwipe = distance > minSwipeDistance;

    if (isRightSwipe) {
      // 右スワイプ → 採用（タスクへ/ノートへ）
      onAction('apply');
    } else if (isLeftSwipe) {
      // 左スワイプ → スキップ
      onAction('skip');
    }
    setSwipeOffset(0);
  };

  return (
    <div
      className="card p-4 mb-3 transition-transform"
      style={{ transform: `translateX(${swipeOffset}px)` }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {/* スワイプヒント */}
      <div className="flex justify-between text-xs text-text-secondary mb-2">
        <span>← スキップ</span>
        <span>{isTodo ? 'タスクへ' : 'ノートへ'} →</span>
      </div>

      <div className="mb-3">
        <span className={`chip ${isTodo ? 'chip-active' : 'chip-default'}`}>
          {isTodo ? 'やること' : 'ノート'}
        </span>
      </div>

      <h4 className="text-lg font-medium text-text-primary mb-2">
        {candidate.title}
      </h4>

      {candidate.suggested_due_date && (
        <p className="text-sm text-text-secondary mb-3">
          期限: {formatDate(candidate.suggested_due_date)}
        </p>
      )}

      {/* PC用ボタン（スマホはスワイプ操作） */}
      <div className="flex gap-3 mt-4">
        <button
          onClick={() => onAction('skip')}
          className="flex-1 btn bg-surface text-text-secondary py-2"
        >
          スキップ
        </button>
        <button
          onClick={() => onAction('apply')}
          className="flex-1 btn bg-terracotta text-white py-2"
        >
          {isTodo ? 'タスクへ' : 'ノートへ'}
        </button>
      </div>
    </div>
  );
}
```

### 18.3 「3つだけを更新しますか？」ダイアログ

#### `components/memo/UpdateDailyFocusDialog.tsx` - 新規

```typescript
interface UpdateDailyFocusDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  isUpdating: boolean;
}

export function UpdateDailyFocusDialog({
  isOpen,
  onConfirm,
  onCancel,
  isUpdating,
}: UpdateDailyFocusDialogProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="card p-6 max-w-sm mx-4">
        <h3 className="text-lg font-bold text-text-primary mb-4">
          3つだけを更新しますか？
        </h3>
        <p className="text-sm text-text-secondary mb-6">
          やることが追加されました。AIで「3つだけ」を再選定しますか？
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={isUpdating}
            className="flex-1 btn bg-surface text-text-primary py-3"
          >
            キャンセル
          </button>
          <button
            onClick={onConfirm}
            disabled={isUpdating}
            className="flex-1 btn bg-terracotta text-white py-3"
          >
            {isUpdating ? '更新中...' : 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}
```

### 18.4 3つだけ画面 - 待ちリスト追加

#### `app/page.tsx` - 右側パネル修正

```typescript
import { queryKeys, useActivateTodo } from '@/lib/hooks/use-queries-v2';

// 待ちリスト取得（queryKeysオブジェクトを使用して一貫性を保つ）
const { data: waitingData } = useQuery({
  queryKey: queryKeys.todosWaiting,
  queryFn: () => fetch('/api/todos/waiting').then(res => res.json()),
});

// 待ち→アクティブに戻すmutation
const activateTodo = useActivateTodo();

// 待ちリストのアイテムタップ時のハンドラ
const handleActivateTodo = async (todoId: string) => {
  await activateTodo.mutateAsync(todoId);
  // 3つだけを再選定
  await fetch('/api/internal/calc-today-focus', { method: 'POST' });
};

// ... 既存のコード ...

{/* 下部: 待ち + スケジュール の2カラム表示 */}
<div className="mt-6 grid grid-cols-2 gap-4">
  {/* 待ちリスト */}
  <div>
    <h4 className="text-sm font-medium text-text-secondary mb-2">待ち</h4>
    <div className="space-y-2">
      {waitingData?.data?.waiting_todos?.length > 0 ? (
        waitingData.data.waiting_todos.map((todo: Todo) => (
          <div
            key={todo.id}
            className="card p-2 text-sm cursor-pointer hover:bg-surface-dark transition-colors"
            onClick={() => handleActivateTodo(todo.id)}
            title="タップしてアクティブに戻す"
          >
            <p className="text-text-primary line-clamp-1">{todo.title}</p>
          </div>
        ))
      ) : (
        <p className="text-xs text-text-secondary">なし</p>
      )}
    </div>
  </div>

  {/* スケジュール（Googleカレンダー） */}
  <div>
    <h4 className="text-sm font-medium text-text-secondary mb-2">スケジュール</h4>
    <div className="space-y-2">
      {scheduleItems?.length > 0 ? (
        scheduleItems.map((item: ScheduleItem) => (
          <div key={item.id} className="card p-2 text-sm">
            <p className="text-text-primary line-clamp-1">{item.title}</p>
            <p className="text-xs text-text-secondary">{formatTime(item.start)}</p>
          </div>
        ))
      ) : (
        <p className="text-xs text-text-secondary">予定なし</p>
      )}
    </div>
  </div>
</div>
```

### 18.5 設定画面 - 用語変更

#### `app/settings/page.tsx` - 修正

```typescript
export default function SettingsPage() {
  return (
    <div className="p-4 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-text-primary mb-6">設定</h1>

      {/* ログオフボタン */}
      <button
        onClick={handleLogout}
        className="btn bg-surface text-text-secondary mb-8"
      >
        ログオフ
      </button>

      {/* プロフィールメモ */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-text-primary mb-2">
          プロフィールメモ
        </label>
        <p className="text-xs text-text-secondary mb-2">
          得意分野、会社タイプ、プロジェクト、役割などを入力してください。
        </p>
        <textarea
          value={profileMemo}
          onChange={e => setProfileMemo(e.target.value)}
          className="w-full h-40 p-3 rounded-lg border border-divider bg-white focus:border-terracotta focus:outline-none"
          placeholder="例: SIerでPMをしています。複数プロジェクトを並行して担当。朝型で午前中に集中力が高い。"
        />
      </div>

      {/* 【AI】整理するボタン */}
      <AIButton
        onClick={handleOrganize}
        disabled={isOrganizing || !profileMemo}
        className="mb-6"
      >
        {isOrganizing ? '整理中...' : '【AI】整理する'}
      </AIButton>

      {/* AI整理済みプロフィール */}
      {aiOrganizedProfile && (
        <div className="card p-4">
          <h3 className="text-sm font-medium text-text-secondary mb-2">
            AI整理済みプロフィール
          </h3>
          <p className="text-text-primary">{aiOrganizedProfile}</p>
        </div>
      )}
    </div>
  );
}
```

### 18.6 React Query フック更新

#### `lib/hooks/use-queries.ts` - 追加

> **実装方針**: Phase 2 で作成した `lib/hooks/use-queries.ts` に追加する。
> `v2` という別ファイルは作成しない。既存の `queryKeys` を拡張し、新規フックを追加する。

```typescript
// lib/hooks/use-queries.ts に以下を追加

// === queryKeys に追加 ===
export const queryKeys = {
  // 既存
  todos: ['todos'] as const,
  todo: (id: string) => ['todos', id] as const,
  dailyFocus: ['daily-focus'] as const,
  memo: ['memo'] as const,
  notes: ['notes'] as const,
  note: (id: string) => ['notes', id] as const,
  tags: ['tags'] as const,
  archives: ['archives'] as const,
  profile: ['profile'] as const,
  // Phase 3 追加
  todosWaiting: ['todos', 'waiting'] as const,
  sortingCandidates: ['sorting-candidates'] as const,
};

// 待ちリスト取得
export function useWaitingTodos() {
  return useQuery({
    queryKey: queryKeys.todosWaiting,
    queryFn: () => fetch('/api/todos/waiting').then(res => res.json()),
  });
}

// やること保留
export function useHoldTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ todoId, elapsedSeconds }: { todoId: string; elapsedSeconds: number }) =>
      fetch(`/api/todos/${todoId}/hold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elapsed_seconds: elapsedSeconds }),
      }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
  });
}

// 候補適用
export function useApplyCandidate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ candidateId, action }: { candidateId: string; action: 'apply' | 'skip' }) =>
      fetch('/api/internal/apply-candidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidate_id: candidateId, action }),
      }).then(res => res.json()),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sortingCandidates });
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      // should_prompt_daily_focus_update はコンポーネント側でハンドリング
    },
  });
}

// プロフィール整理
export function useOrganizeProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      fetch('/api/profile/organize', { method: 'POST' }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
  });
}

// 待ちからアクティブに戻す
export function useActivateTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (todoId: string) =>
      fetch(`/api/todos/${todoId}/activate`, { method: 'POST' }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: queryKeys.todosWaiting });
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
    },
  });
}
```

---

## Phase 19: 型定義更新

### 19.1 types/database.ts - 更新

```typescript
// 既存の型に追加・修正

export interface Todo {
  id: string;
  user_id: string;
  title: string;
  status: 'active' | 'waiting' | 'completed' | 'deleted';
  due_date: string | null;
  estimate_min: number | null;
  next_step: string | null;
  elapsed_seconds: number; // 追加
  created_at: string;
  updated_at: string;
  last_action_at: string;
  completed_at: string | null;
  deleted_at: string | null;
}

export interface UserProfile {
  id: string;
  user_id: string;
  profile_memo: string;
  ai_organized_profile: string; // 名前変更
  updated_at: string;
}

export interface ApplyCandidateResponse {
  success: boolean;
  data?: {
    created_id?: string;
    pending_todo_count: number;
    pending_note_count: number;
    should_prompt_daily_focus_update: boolean; // 追加
  };
  error?: {
    code: string;
    message: string;
  };
}
```

---

## Phase 19.5: 長期放置やることの非表示（REQ-008）

### 19.5.1 やること取得APIの修正

#### `app/api/todos/route.ts` - 修正

```typescript
// GET: やること一覧取得
// 7日間アクションがないやることはデフォルトで除外
export async function GET(request: Request) {
  return withAuth(async (supabase, userId) => {
    const { searchParams } = new URL(request.url);
    const includeStale = searchParams.get('include_stale') === 'true';
    const staleOnly = searchParams.get('stale_only') === 'true';

    // 7日前の日時を計算
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const staleThreshold = sevenDaysAgo.toISOString();

    let query = supabase
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active');

    if (staleOnly) {
      // 放置中のやることのみ取得
      query = query.lt('last_action_at', staleThreshold);
    } else if (!includeStale) {
      // 7日以内にアクションがあるやることのみ取得（デフォルト）
      query = query.gte('last_action_at', staleThreshold);
    }
    // includeStale=true の場合は全件取得

    const { data: todos, error } = await query.order('created_at', { ascending: false });

    if (error) throw error;

    return {
      success: true,
      data: { todos: todos || [] },
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

### 19.5.2 放置中やことのアクション更新API

#### `app/api/todos/[id]/touch/route.ts` - 新規

```typescript
import { withAuth } from '@/lib/api/auth';

// POST: やることにアクションを記録（last_action_at を更新）
// 放置中のやることをタップした時に呼び出す
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  return withAuth(async (supabase, userId) => {
    const todoId = params.id;

    const { error } = await supabase
      .from('todos')
      .update({
        last_action_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', todoId)
      .eq('user_id', userId);

    if (error) throw error;

    return {
      success: true,
      meta: { timestamp: new Date().toISOString() }
    };
  });
}
```

### 19.5.3 UI - やること表示に「放置中」フィルタ追加

#### `app/memo/page.tsx` - やること表示部分修正

```typescript
// フィルタ状態
const [showStaleOnly, setShowStaleOnly] = useState(false);

// やること取得（フィルタに応じてクエリパラメータを変更）
const { data: todosData } = useQuery({
  queryKey: [...queryKeys.todos, { staleOnly: showStaleOnly }],
  queryFn: () => fetch(`/api/todos?stale_only=${showStaleOnly}`).then(res => res.json()),
});

// 放置中のやることをタップした時のハンドラ
const handleTouchStaleTodo = async (todoId: string) => {
  await fetch(`/api/todos/${todoId}/touch`, { method: 'POST' });
  // リストを再取得
  queryClient.invalidateQueries({ queryKey: queryKeys.todos });
};

// ... JSX部分 ...
{/* やること表示のフィルタ切り替え */}
<div className="flex gap-2 mb-4">
  <button
    onClick={() => setShowStaleOnly(false)}
    className={`chip ${!showStaleOnly ? 'chip-active' : 'chip-default'}`}
  >
    アクティブ
  </button>
  <button
    onClick={() => setShowStaleOnly(true)}
    className={`chip ${showStaleOnly ? 'chip-active' : 'chip-default'}`}
  >
    放置中
  </button>
</div>

{/* やること一覧 */}
{todosData?.data?.todos?.map((todo: Todo) => (
  <div
    key={todo.id}
    className="card p-3 mb-2 cursor-pointer"
    onClick={() => showStaleOnly ? handleTouchStaleTodo(todo.id) : openEditMode(todo)}
  >
    <p className="text-text-primary">{todo.title}</p>
    {showStaleOnly && (
      <p className="text-xs text-text-secondary mt-1">
        タップしてアクティブに戻す
      </p>
    )}
  </div>
))}
```

### 19.5.4 React Query フック追加

#### `lib/hooks/use-queries-v2.ts` - 追加

```typescript
// 放置中やることのアクション更新
export function useTouchTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (todoId: string) =>
      fetch(`/api/todos/${todoId}/touch`, { method: 'POST' }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
  });
}
```

---

## Phase 20: テスト・デプロイ

### 20.1 追加テスト項目

| テスト種別 | 対象 | 内容 |
|-----------|------|------|
| ユニットテスト | 保留API | 経過時間の累積計算 |
| ユニットテスト | 候補適用API | should_prompt_daily_focus_update フラグ |
| 統合テスト | 候補処理フロー | タスクへ→ダイアログ→3つだけ更新 |
| E2Eテスト | 集中モード | 保留ボタン→経過時間保存→再開 |

### 20.2 UIリグレッション追加確認

| 確認項目 | 期待値 |
|---------|--------|
| 「保留」ボタンラベル | 「あとで」から変更されている |
| 「タスクへ」ボタンラベル | 候補カードに表示 |
| 「ノートへ」ボタンラベル | 候補カードに表示 |
| 「スキップ」ボタンラベル | 候補カードに表示 |
| 待ちリスト表示 | 3つだけ画面下部に表示 |
| スケジュール表示 | 待ちリストと2カラム |

---

## 実装順序

| Phase | 内容 |
|-------|------|
| Phase 15 | DB追加マイグレーション |
| Phase 16 | API差分実装 |
| Phase 17 | AI連携差分実装 |
| Phase 18 | UI差分実装 |
| Phase 19 | 型定義更新 |
| Phase 20 | テスト・デプロイ |

---

## 完了条件

### 機能要件
- [ ] 保留ボタンで経過時間が保存される
- [ ] やること候補処理後に「3つだけを更新しますか？」ダイアログが表示される
- [ ] 待ちリストが3つだけ画面に表示される
- [ ] 「タスクへ/スキップ」「ノートへ/スキップ」のラベルが正しく表示される
- [ ] プロフィールメモ/AI整理済みプロフィールが正しく動作する
- [ ] 7日間放置のやることがデフォルトで非表示になる
- [ ] 「放置中」フィルタで非表示のやることが確認できる
- [ ] 放置中のやることをタップするとアクティブに戻る

### 用語変更
- [ ] 「あとで」→「保留」に変更されている
- [ ] 「プロファイル」→「プロフィールメモ」に変更されている
- [ ] 「AI要約」→「AI整理済みプロフィール」に変更されている
- [ ] 「やる/捨てる」→「タスクへ/スキップ」に変更されている
- [ ] 「ノート行き/捨てる」→「ノートへ/スキップ」に変更されている
