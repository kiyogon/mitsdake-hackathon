export const DEFAULT_AI_ORGANIZED_PROFILE = `基本
- 40歳 / フリーランスエンジニア / 複業
案件
- A社: AIコンサル
- B社: DXコンサル
- C社: プロトタイプ開発
優先軸
- 案件切替コストを下げる
- 最初の一手が明確なタスクを優先`;

export function resolveAiOrganizedProfile(value?: string | null): string {
  if (typeof value !== 'string') return DEFAULT_AI_ORGANIZED_PROFILE;
  const trimmed = value.trim();
  return trimmed.length > 0 ? value : DEFAULT_AI_ORGANIZED_PROFILE;
}
