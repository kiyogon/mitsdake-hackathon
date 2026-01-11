import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { extractCandidateLines } from '@/lib/utils/memo';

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

    // DBに候補を保存
    const candidatesToInsert = candidates.map((c) => ({
      user_id: userId,
      kind: c.kind,
      title: c.title,
      suggested_type: c.suggested_type,
      due_type: c.due_type ?? 'someday',
      status: 'pending',
    }));

    const { data: savedCandidates, error } = await supabase
      .from('sorting_candidates')
      .insert(candidatesToInsert)
      .select();

    if (error) {
      throw error;
    }

    return NextResponse.json({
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

    const { data, error } = await supabase
      .from('sorting_candidates')
      .select('*')
      .eq('user_id', userId)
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
