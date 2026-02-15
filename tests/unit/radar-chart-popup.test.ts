import { describe, expect, it } from 'vitest';
import { computeRadarAxes } from '@/components/home/RadarChartPopup';

describe('computeRadarAxes', () => {
  it('score_breakdownの実値を0-1に正規化して返す', () => {
    const axes = computeRadarAxes({
      score_breakdown: {
        due: 100,
        impact: 80,
        urgency: 60,
        ease: 40,
        project_priority: 20,
        independence: 0,
      },
    });

    expect(axes).toEqual([1, 0.8, 0.6, 0.4, 0.2, 0]);
  });

  it('score_breakdownがない場合は全軸0を返す', () => {
    const axes = computeRadarAxes({});
    expect(axes).toEqual([0, 0, 0, 0, 0, 0]);
  });
});
