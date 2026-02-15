/**
 * RadarChartPopup - スコア内訳レーダーチャート（ポップアップ）
 * D-14: FocusCard / TaskDetailModal からスコアタップで開く
 */
"use client";

import { useEffect, useRef } from "react";

interface RadarChartPopupProps {
  score: number;
  /** 6軸データ (0-1): [期限, 影響度, 緊急度, 作業軽さ, 案件優先, 非依存] */
  axes: number[];
  onClose: () => void;
}

const AXIS_LABELS = ["期限", "影響度", "緊急度", "作業軽さ", "案件優先", "非依存"];

/** 正六角形の頂点座標を計算 */
function hexPoint(cx: number, cy: number, r: number, i: number): [number, number] {
  const angle = (Math.PI / 2) + (2 * Math.PI * i) / 6;
  return [cx - r * Math.cos(angle), cy - r * Math.sin(angle)];
}

export function RadarChartPopup({ score, axes, onClose }: RadarChartPopupProps) {
  const ref = useRef<HTMLDivElement>(null);

  // 外側タップで閉じる
  useEffect(() => {
    const handler = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [onClose]);

  const svgCx = 70, svgCy = 70, svgMaxR = 42;

  // データポリゴン
  const dataPoints = axes.map((v, i) => {
    const clamped = Math.max(0, Math.min(1, v));
    const [x, y] = hexPoint(svgCx, svgCy, svgMaxR * clamped, i);
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30">
      <div
        ref={ref}
        className="bg-white rounded-xl p-4 shadow-xl border border-gray-200"
        style={{ width: 200 }}
      >
        <div className="text-center text-sm font-bold text-text-primary mb-1">
          スコア内訳
        </div>
        <div className="text-center text-lg font-bold mb-2" style={{ color: "#D4A84B" }}>
          ★ {score}pt
        </div>
        <svg viewBox="0 0 140 140" width="172" height="172" className="mx-auto block">
          {/* グリッド（4段階: 100% / 75% / 50% / 25%） */}
          {[1, 0.75, 0.5, 0.25].map((level, li) => {
            const pts = Array.from({ length: 6 }, (_, i) => {
              const [x, y] = hexPoint(svgCx, svgCy, svgMaxR * level, i);
              return `${x},${y}`;
            }).join(" ");
            return (
              <polygon
                key={li}
                points={pts}
                fill="none"
                stroke="#E5DFD6"
                strokeWidth={li === 0 ? 0.8 : 0.4}
              />
            );
          })}
          {/* 軸線 */}
          {Array.from({ length: 6 }, (_, i) => {
            const [x2, y2] = hexPoint(svgCx, svgCy, svgMaxR, i);
            return (
              <line key={i} x1={svgCx} y1={svgCy} x2={x2} y2={y2} stroke="#E5DFD6" strokeWidth={0.4} />
            );
          })}
          {/* データポリゴン */}
          <polygon points={dataPoints} fill="rgba(196,120,92,0.25)" stroke="#C4785C" strokeWidth={1.5} />
          {axes.map((v, i) => {
            const clamped = Math.max(0, Math.min(1, v));
            const [x, y] = hexPoint(svgCx, svgCy, svgMaxR * clamped, i);
            return <circle key={i} cx={x} cy={y} r={2.5} fill="#C4785C" />;
          })}
          {/* ラベル + 数値 */}
          {AXIS_LABELS.map((label, i) => {
            const [lx, ly] = hexPoint(svgCx, svgCy, svgMaxR + 16, i);
            const pct = Math.round(Math.max(0, Math.min(1, axes[i])) * 100);
            return (
              <g key={i}>
                <text
                  x={lx}
                  y={ly - 4}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={6.5}
                  fill="#3D3630"
                  fontWeight="500"
                >
                  {label}
                </text>
                <text
                  x={lx}
                  y={ly + 5}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={6}
                  fill="#C4785C"
                  fontWeight="bold"
                >
                  {pct}%
                </text>
              </g>
            );
          })}
        </svg>
        <button
          onClick={onClose}
          className="w-full mt-2 text-xs text-text-secondary text-center hover:text-text-primary"
        >
          閉じる
        </button>
      </div>
    </div>
  );
}

/**
 * 既存フィールドからレーダー6軸データを算出
 * 各軸は独立に 0.0-1.0 スケールで返す（DBのscore_breakdown実値のみ使用）
 *
 * 軸順: [期限, 影響度, 緊急度, 作業軽さ, 案件優先, 非依存]
 */
export function computeRadarAxes(task: {
  due_type?: string;
  priority_score?: number | null;
  estimate_min?: number | null;
  project_tag_id?: string | null;
  status?: string;
  score_breakdown?: { due: number; impact: number; urgency: number; ease: number; project_priority: number; independence: number } | null;
}): number[] {
  const sb = task.score_breakdown;
  if (!sb) return [0, 0, 0, 0, 0, 0];

  const normalize = (value: unknown): number => {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    if (n <= 0) return 0;
    if (n >= 100) return 1;
    return n / 100;
  };

  return [
    normalize(sb.due),
    normalize(sb.impact),
    normalize(sb.urgency),
    normalize(sb.ease),
    normalize(sb.project_priority),
    normalize(sb.independence),
  ];
}
