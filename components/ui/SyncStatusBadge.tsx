/**
 * SyncStatusBadge - 未同期状態の控えめな可視化
 * Phase 4.6: 「邪魔しない可視化」
 *
 * - synced: 非表示
 * - pending: 小さなバッジで件数表示
 * - syncing: アニメーション付きバッジ
 * - error: 赤いバッジ
 */

"use client";

type SyncStatus = 'synced' | 'pending' | 'syncing' | 'error';

interface SyncStatusBadgeProps {
  status: SyncStatus;
  pendingCount: number;
}

export function SyncStatusBadge({ status, pendingCount }: SyncStatusBadgeProps) {
  if (status === 'synced') return null;

  const label =
    status === 'syncing' ? '同期中...' :
    status === 'error' ? `未同期 ${pendingCount}` :
    `未同期 ${pendingCount}`;

  const bgClass =
    status === 'error' ? 'bg-red-500' :
    status === 'syncing' ? 'bg-blue-400' :
    'bg-yellow-500';

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-white text-xs font-medium shadow-md transition-opacity ${bgClass} ${status === 'syncing' ? 'animate-pulse' : ''}`}
    >
      {status === 'syncing' && (
        <svg className="w-3 h-3 animate-spin" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="2" strokeDasharray="20 10" />
        </svg>
      )}
      {label}
    </div>
  );
}
