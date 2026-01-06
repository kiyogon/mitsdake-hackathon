import { describe, it, expect } from 'vitest';
import {
  extractJsonFromResponse,
  parseTaskEvaluationResponse,
  parseNextStepResponse,
  parseMemoSortingResponse,
  parseProfileSummaryResponse,
  parseRawJson,
  AIParseError,
} from '@/lib/ai/parser';

describe('extractJsonFromResponse', () => {
  it('should extract JSON from markdown code block', () => {
    const response = `ここにテキスト
\`\`\`json
{"key": "value"}
\`\`\`
後続テキスト`;

    expect(extractJsonFromResponse(response)).toBe('{"key": "value"}');
  });

  it('should extract JSON from code block without language tag', () => {
    const response = `\`\`\`
{"key": "value"}
\`\`\``;

    expect(extractJsonFromResponse(response)).toBe('{"key": "value"}');
  });

  it('should extract raw JSON starting with {', () => {
    const response = '{"key": "value"}';
    expect(extractJsonFromResponse(response)).toBe('{"key": "value"}');
  });

  it('should extract raw JSON starting with [', () => {
    const response = '[1, 2, 3]';
    expect(extractJsonFromResponse(response)).toBe('[1, 2, 3]');
  });

  it('should extract JSON object from mixed text', () => {
    const response = 'Some text before {"key": "value"} some text after';
    expect(extractJsonFromResponse(response)).toBe('{"key": "value"}');
  });

  it('should throw AIParseError when no JSON found', () => {
    expect(() => extractJsonFromResponse('no json here')).toThrow(AIParseError);
  });
});

describe('parseTaskEvaluationResponse', () => {
  it('should parse valid task evaluation response', () => {
    const response = `\`\`\`json
{
  "evaluations": [
    {
      "task_id": "task-1",
      "impact_score": 4,
      "urgency_score": 5,
      "reason": "重要なタスク"
    }
  ]
}
\`\`\``;

    const result = parseTaskEvaluationResponse(response);

    expect(result.evaluations).toHaveLength(1);
    expect(result.evaluations[0]).toEqual({
      task_id: 'task-1',
      impact_score: 4,
      urgency_score: 5,
      reason: '重要なタスク',
    });
  });

  it('should parse multiple evaluations', () => {
    const response = `{
      "evaluations": [
        {"task_id": "t1", "impact_score": 3, "urgency_score": 2, "reason": "r1"},
        {"task_id": "t2", "impact_score": 5, "urgency_score": 4, "reason": "r2"}
      ]
    }`;

    const result = parseTaskEvaluationResponse(response);

    expect(result.evaluations).toHaveLength(2);
    expect(result.evaluations[0].task_id).toBe('t1');
    expect(result.evaluations[1].task_id).toBe('t2');
  });

  it('should throw on missing evaluations field', () => {
    const response = '{"data": []}';
    expect(() => parseTaskEvaluationResponse(response)).toThrow(AIParseError);
  });

  it('should throw on invalid impact_score', () => {
    const response = `{
      "evaluations": [{"task_id": "t1", "impact_score": 6, "urgency_score": 3, "reason": ""}]
    }`;
    expect(() => parseTaskEvaluationResponse(response)).toThrow(AIParseError);
  });

  it('should throw on invalid urgency_score', () => {
    const response = `{
      "evaluations": [{"task_id": "t1", "impact_score": 3, "urgency_score": 0, "reason": ""}]
    }`;
    expect(() => parseTaskEvaluationResponse(response)).toThrow(AIParseError);
  });
});

describe('parseNextStepResponse', () => {
  it('should parse valid next step response', () => {
    const response = `\`\`\`json
{
  "next_step": "Gmailを開く",
  "done_definition": "メール送信完了"
}
\`\`\``;

    const result = parseNextStepResponse(response);

    expect(result).toEqual({
      next_step: 'Gmailを開く',
      done_definition: 'メール送信完了',
    });
  });

  it('should trim whitespace from values', () => {
    const response = `{
      "next_step": "  Gmailを開く  ",
      "done_definition": "  メール送信完了  "
    }`;

    const result = parseNextStepResponse(response);

    expect(result.next_step).toBe('Gmailを開く');
    expect(result.done_definition).toBe('メール送信完了');
  });

  it('should throw on missing next_step', () => {
    const response = '{"done_definition": "完了"}';
    expect(() => parseNextStepResponse(response)).toThrow(AIParseError);
  });

  it('should throw on missing done_definition', () => {
    const response = '{"next_step": "開く"}';
    expect(() => parseNextStepResponse(response)).toThrow(AIParseError);
  });
});

describe('parseMemoSortingResponse', () => {
  it('should parse valid memo sorting response', () => {
    const response = `\`\`\`json
{
  "candidates": [
    {
      "title": "買い物に行く",
      "kind": "task",
      "due_type": "today",
      "reason": "やるべきこと"
    },
    {
      "title": "https://example.com",
      "kind": "knowledge",
      "reason": "URLなのでナレッジ"
    }
  ]
}
\`\`\``;

    const result = parseMemoSortingResponse(response);

    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]).toEqual({
      title: '買い物に行く',
      kind: 'task',
      due_type: 'today',
      reason: 'やるべきこと',
    });
    expect(result.candidates[1]).toEqual({
      title: 'https://example.com',
      kind: 'knowledge',
      reason: 'URLなのでナレッジ',
    });
  });

  it('should set default due_type to someday for tasks without due_type', () => {
    const response = `{
      "candidates": [
        {"title": "タスク", "kind": "task", "reason": ""}
      ]
    }`;

    const result = parseMemoSortingResponse(response);

    expect(result.candidates[0].due_type).toBe('someday');
  });

  it('should fallback to someday for invalid due_type', () => {
    const response = `{
      "candidates": [
        {"title": "タスク", "kind": "task", "due_type": "invalid", "reason": ""}
      ]
    }`;

    const result = parseMemoSortingResponse(response);

    expect(result.candidates[0].due_type).toBe('someday');
  });

  it('should not set due_type for knowledge', () => {
    const response = `{
      "candidates": [
        {"title": "ナレッジ", "kind": "knowledge", "reason": ""}
      ]
    }`;

    const result = parseMemoSortingResponse(response);

    expect(result.candidates[0].due_type).toBeUndefined();
  });

  it('should throw on invalid kind', () => {
    const response = `{
      "candidates": [{"title": "x", "kind": "other", "reason": ""}]
    }`;
    expect(() => parseMemoSortingResponse(response)).toThrow(AIParseError);
  });
});

describe('parseProfileSummaryResponse', () => {
  it('should parse valid profile summary response', () => {
    const response = `\`\`\`json
{
  "summary": "AIに興味があるプログラマー",
  "interests": ["AI", "プログラミング", "読書"],
  "work_style": "朝型で集中して作業する"
}
\`\`\``;

    const result = parseProfileSummaryResponse(response);

    expect(result).toEqual({
      summary: 'AIに興味があるプログラマー',
      interests: ['AI', 'プログラミング', '読書'],
      work_style: '朝型で集中して作業する',
    });
  });

  it('should trim whitespace', () => {
    const response = `{
      "summary": "  要約  ",
      "interests": ["  興味1  ", "興味2"],
      "work_style": "  スタイル  "
    }`;

    const result = parseProfileSummaryResponse(response);

    expect(result.summary).toBe('要約');
    expect(result.interests).toEqual(['興味1', '興味2']);
    expect(result.work_style).toBe('スタイル');
  });

  it('should throw on missing summary', () => {
    const response = '{"interests": [], "work_style": "s"}';
    expect(() => parseProfileSummaryResponse(response)).toThrow(AIParseError);
  });

  it('should throw on missing interests', () => {
    const response = '{"summary": "s", "work_style": "s"}';
    expect(() => parseProfileSummaryResponse(response)).toThrow(AIParseError);
  });

  it('should throw on missing work_style', () => {
    const response = '{"summary": "s", "interests": []}';
    expect(() => parseProfileSummaryResponse(response)).toThrow(AIParseError);
  });
});

describe('parseRawJson', () => {
  it('should parse raw JSON', () => {
    const response = '{"foo": "bar", "baz": 123}';
    const result = parseRawJson<{ foo: string; baz: number }>(response);

    expect(result).toEqual({ foo: 'bar', baz: 123 });
  });

  it('should parse JSON from code block', () => {
    const response = '```json\n{"x": 1}\n```';
    const result = parseRawJson<{ x: number }>(response);

    expect(result).toEqual({ x: 1 });
  });
});

describe('AIParseError', () => {
  it('should include raw response', () => {
    const error = new AIParseError('parse failed', 'raw response');

    expect(error.message).toBe('parse failed');
    expect(error.rawResponse).toBe('raw response');
    expect(error.name).toBe('AIParseError');
  });

  it('should include cause', () => {
    const cause = new Error('original error');
    const error = new AIParseError('parse failed', 'raw', cause);

    expect(error.cause).toBe(cause);
  });
});
