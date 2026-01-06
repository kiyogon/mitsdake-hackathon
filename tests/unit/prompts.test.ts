import { describe, it, expect } from 'vitest';
import {
  buildTaskEvaluationPrompt,
  buildNextStepPrompt,
  buildMemoSortingPrompt,
  buildProfileSummaryPrompt,
  getSystemPrompt,
  estimateTokenCount,
  TaskForEvaluation,
  TaskForNextStep,
  ProfileData,
} from '@/lib/ai/prompts';

describe('buildTaskEvaluationPrompt', () => {
  it('should build a prompt with task list', () => {
    const tasks: TaskForEvaluation[] = [
      {
        id: 'task-1',
        title: 'レポートを書く',
        next_step: 'Wordを開く',
        done_definition: 'レポートを提出する',
        category: '仕事',
        due_type: 'today',
        estimate_min: 60,
        status: 'active',
        created_at: '2026-01-04T00:00:00Z',
      },
    ];

    const prompt = buildTaskEvaluationPrompt(tasks);

    expect(prompt).toContain('タスク管理の専門家');
    expect(prompt).toContain('[task-1] レポートを書く');
    expect(prompt).toContain('カテゴリ: 仕事');
    expect(prompt).toContain('期限タイプ: today');
    expect(prompt).toContain('見積もり時間: 60分');
    expect(prompt).toContain('次の一手: Wordを開く');
    expect(prompt).toContain('完了条件: レポートを提出する');
    expect(prompt).toContain('impact_score');
    expect(prompt).toContain('urgency_score');
    expect(prompt).toContain('```json');
  });

  it('should handle tasks without next_step and done_definition', () => {
    const tasks: TaskForEvaluation[] = [
      {
        id: 'task-2',
        title: '買い物',
        next_step: null,
        done_definition: null,
        category: 'プライベート',
        due_type: 'someday',
        estimate_min: 30,
        status: 'active',
        created_at: '2026-01-04T00:00:00Z',
      },
    ];

    const prompt = buildTaskEvaluationPrompt(tasks);

    expect(prompt).toContain('次の一手: なし');
    expect(prompt).toContain('完了条件: なし');
  });

  it('should handle tasks with null estimate_min', () => {
    const tasks: TaskForEvaluation[] = [
      {
        id: 'task-3',
        title: '見積もり未設定タスク',
        next_step: null,
        done_definition: null,
        category: '仕事',
        due_type: 'someday',
        estimate_min: null,
        status: 'active',
        created_at: '2026-01-04T00:00:00Z',
      },
    ];

    const prompt = buildTaskEvaluationPrompt(tasks);

    expect(prompt).toContain('見積もり時間: 未設定');
  });

  it('should include multiple tasks', () => {
    const tasks: TaskForEvaluation[] = [
      {
        id: 'task-1',
        title: 'タスク1',
        next_step: null,
        done_definition: null,
        category: '仕事',
        due_type: 'today',
        estimate_min: 30,
        status: 'active',
        created_at: '2026-01-04T00:00:00Z',
      },
      {
        id: 'task-2',
        title: 'タスク2',
        next_step: null,
        done_definition: null,
        category: 'プライベート',
        due_type: 'tomorrow',
        estimate_min: 60,
        status: 'active',
        created_at: '2026-01-04T00:00:00Z',
      },
    ];

    const prompt = buildTaskEvaluationPrompt(tasks);

    expect(prompt).toContain('1. [task-1] タスク1');
    expect(prompt).toContain('2. [task-2] タスク2');
  });
});

describe('buildNextStepPrompt', () => {
  it('should build a prompt for next step generation', () => {
    const task: TaskForNextStep = {
      id: 'task-1',
      title: 'プレゼン資料を作成する',
      next_step: null,
      done_definition: null,
      category: '仕事',
    };

    const prompt = buildNextStepPrompt(task);

    expect(prompt).toContain('GTD');
    expect(prompt).toContain('プレゼン資料を作成する');
    expect(prompt).toContain('カテゴリ: 仕事');
    expect(prompt).toContain('現在の次の一手: なし');
    expect(prompt).toContain('現在の完了条件: なし');
    expect(prompt).toContain('next_step');
    expect(prompt).toContain('done_definition');
    expect(prompt).toContain('```json');
  });

  it('should include existing next_step and done_definition', () => {
    const task: TaskForNextStep = {
      id: 'task-1',
      title: 'メールを送る',
      next_step: 'Gmailを開く',
      done_definition: 'メール送信完了',
      category: '仕事',
    };

    const prompt = buildNextStepPrompt(task);

    expect(prompt).toContain('現在の次の一手: Gmailを開く');
    expect(prompt).toContain('現在の完了条件: メール送信完了');
  });
});

describe('buildMemoSortingPrompt', () => {
  it('should build a prompt for memo sorting', () => {
    const memoText = `買い物に行く
https://example.com/useful-tip
明日までにレポート提出`;

    const prompt = buildMemoSortingPrompt(memoText);

    expect(prompt).toContain('タスク管理の専門家');
    expect(prompt).toContain('買い物に行く');
    expect(prompt).toContain('https://example.com/useful-tip');
    expect(prompt).toContain('明日までにレポート提出');
    expect(prompt).toContain('task');
    expect(prompt).toContain('knowledge');
    expect(prompt).toContain('due_type');
    expect(prompt).toContain('```json');
  });

  it('should include classification guidelines', () => {
    const prompt = buildMemoSortingPrompt('テストメモ');

    expect(prompt).toContain('today');
    expect(prompt).toContain('tomorrow');
    expect(prompt).toContain('week');
    expect(prompt).toContain('someday');
    expect(prompt).toContain('TIP:');
    expect(prompt).toContain('MEMO:');
  });
});

describe('buildProfileSummaryPrompt', () => {
  it('should build a prompt for profile summary', () => {
    const memoText = '最近はAIに興味がある';
    const profileData: ProfileData = {
      completedTaskCount: 50,
      averageCompletionTime: 45,
      topCategories: ['仕事', 'プライベート'],
      knowledgeCount: 10,
      recentKnowledge: [
        { title: 'React Hooksの使い方', stage: 'proved' },
        { title: 'TypeScriptのTips', stage: 'trial' },
      ],
    };

    const prompt = buildProfileSummaryPrompt(memoText, profileData);

    expect(prompt).toContain('パーソナルアシスタント');
    expect(prompt).toContain('最近はAIに興味がある');
    expect(prompt).toContain('完了タスク数: 50件');
    expect(prompt).toContain('平均完了時間: 45分');
    expect(prompt).toContain('仕事, プライベート');
    expect(prompt).toContain('ナレッジ数: 10件');
    expect(prompt).toContain('React Hooksの使い方 (実証済み)');
    expect(prompt).toContain('TypeScriptのTips (お試し)');
    expect(prompt).toContain('summary');
    expect(prompt).toContain('interests');
    expect(prompt).toContain('work_style');
    expect(prompt).toContain('```json');
  });

  it('should handle empty recent knowledge', () => {
    const profileData: ProfileData = {
      completedTaskCount: 0,
      averageCompletionTime: 0,
      topCategories: [],
      knowledgeCount: 0,
      recentKnowledge: [],
    };

    const prompt = buildProfileSummaryPrompt('', profileData);

    expect(prompt).toContain('なし');
  });
});

describe('getSystemPrompt', () => {
  it('should return a system prompt', () => {
    const systemPrompt = getSystemPrompt();

    expect(systemPrompt).toContain('MITSUDAKE');
    expect(systemPrompt).toContain('タスク管理アプリ');
    expect(systemPrompt).toContain('GTD');
    expect(systemPrompt).toContain('JSON');
  });
});

describe('estimateTokenCount', () => {
  it('should estimate tokens for ASCII text', () => {
    const text = 'Hello World'; // 11 ASCII chars
    const tokens = estimateTokenCount(text);

    // 11 * 0.25 = 2.75 → ceil = 3
    expect(tokens).toBe(3);
  });

  it('should estimate tokens for Japanese text', () => {
    const text = 'こんにちは'; // 5 Japanese chars
    const tokens = estimateTokenCount(text);

    // 5 * 2 = 10
    expect(tokens).toBe(10);
  });

  it('should estimate tokens for mixed text', () => {
    const text = 'Hello こんにちは'; // 6 ASCII + 5 Japanese
    const tokens = estimateTokenCount(text);

    // 6 * 0.25 + 5 * 2 = 1.5 + 10 = 11.5 → ceil = 12
    expect(tokens).toBe(12);
  });

  it('should handle empty string', () => {
    const tokens = estimateTokenCount('');
    expect(tokens).toBe(0);
  });
});
