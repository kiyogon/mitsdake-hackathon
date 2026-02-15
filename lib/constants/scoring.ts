export const DEFAULT_SCORING_PROMPT = `期限が近いタスクを最優先。次に影響度。15分以内で着手できるものを加点。
複業では案件切替コストが高いので、同一案件で連続して進められるタスクを優先。`;

export function resolveScoringPrompt(scoringPrompt?: string | null): string {
  if (typeof scoringPrompt !== 'string') return DEFAULT_SCORING_PROMPT;
  const trimmed = scoringPrompt.trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_SCORING_PROMPT;
}
