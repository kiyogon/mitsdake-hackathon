import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { extractCandidateLines } from '@/lib/utils/memo';
import { randomUUID } from 'crypto';

export interface SortingCandidate {
  kind: 'task' | 'knowledge' | 'task_update';
  title: string;
  suggested_type: 'task' | 'knowledge';
  due_type?: 'today' | 'tomorrow' | 'week' | 'someday';
}

/**
 * メモテキストからタスク/ナレッジ候補を生成（AIモック）
 * Phase 3でGemini APIに置き換え
 */
function generateCandidates(lines: string[]): SortingCandidate[] {
  return lines.map((line) => {
    // 簡易的なルールベース分類（AIモック）
    const isKnowledge = detectKnowledge(line);
    const dueType = detectDueType(line);

    return {
      kind: isKnowledge ? 'knowledge' : 'task',
      title: line,
      suggested_type: isKnowledge ? 'knowledge' : 'task',
      due_type: isKnowledge ? undefined : dueType,
    };
  });
}

/**
 * ナレッジかどうかを判定（簡易ルール）
 */
function detectKnowledge(text: string): boolean {
  const knowledgePatterns = [
    /https?:\/\//i, // URL
    /^TIP:/i,
    /^MEMO:/i,
    /^参考:/,
    /^学び:/,
    /^気づき:/,
    /知った|わかった|学んだ/,
  ];

  return knowledgePatterns.some((pattern) => pattern.test(text));
}

/**
 * 期限タイプを推定（簡易ルール）
 */
function detectDueType(text: string): 'today' | 'tomorrow' | 'week' | 'someday' {
  const todayPatterns = [/今日|本日|至急|ASAP|緊急/i];
  const tomorrowPatterns = [/明日|翌日/];
  const weekPatterns = [/今週|週末|週内/];

  if (todayPatterns.some((p) => p.test(text))) return 'today';
  if (tomorrowPatterns.some((p) => p.test(text))) return 'tomorrow';
  if (weekPatterns.some((p) => p.test(text))) return 'week';
  return 'someday';
}

// due_typeからdue_dateを計算
function computeDueDate(dueType: string): string | null {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  switch (dueType) {
    case 'today':
      return today.toISOString().split('T')[0];
    case 'tomorrow':
      today.setDate(today.getDate() + 1);
      return today.toISOString().split('T')[0];
    case 'week':
      today.setDate(today.getDate() + 7);
      return today.toISOString().split('T')[0];
    case 'someday':
    default:
      return null;
  }
}

// POST: メモを整理して候補を生成
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { unsortedText } = body;

    if (!unsortedText || unsortedText.trim() === '') {
      return NextResponse.json(
        { error: '未整理メモが空です' },
        { status: 400 }
      );
    }

    // auth.users.id と users.id は同じ
    const internalUserId = userId;

    // 候補行を抽出
    const lines = extractCandidateLines(unsortedText);

    if (lines.length === 0) {
      return NextResponse.json({
        candidates: [],
        message: '整理対象の行がありません',
        usedAI: false,
      });
    }

    // 候補を生成（AIモック）
    const candidates = generateCandidates(lines);

    // セッションIDを生成（同一整理セッション内の候補を識別）
    const sessionId = randomUUID();

    // DBに候補を保存（sorting_candidates_v2テーブル、内部user_idを使用）
    const candidatesToInsert = candidates.map((c) => ({
      user_id: internalUserId,
      session_id: sessionId,
      original_text: c.title,
      kind: c.kind === 'knowledge' ? 'note' : 'todo',
      title: c.title,
      suggested_due_date: computeDueDate(c.due_type ?? 'someday'),
      status: 'pending',
    }));

    const { data: savedCandidates, error } = await supabase
      .from('sorting_candidates_v2')
      .insert(candidatesToInsert)
      .select();

    if (error) {
      throw error;
    }

    return NextResponse.json({
      session_id: sessionId,
      candidates: savedCandidates,
      message: `${candidates.length}件の候補を生成しました`,
      usedAI: false, // 現在はルールベース分類を使用（AI非使用）
    });
  } catch (error) {
    console.error('POST /api/internal/sort-memo error:', error);
    return NextResponse.json(
      { error: 'メモの整理に失敗しました' },
      { status: 500 }
    );
  }
}

// GET: 保留中の候補を取得
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;

    // auth.users.id と users.id は同じ
    const internalUserId = userId;

    const { data, error } = await supabase
      .from('sorting_candidates_v2')
      .select('*')
      .eq('user_id', internalUserId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('GET /api/internal/sort-memo error:', error);
    return NextResponse.json(
      { error: '候補の取得に失敗しました' },
      { status: 500 }
    );
  }
}
