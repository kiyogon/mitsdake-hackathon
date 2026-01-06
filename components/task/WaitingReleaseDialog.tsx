"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Task } from "@/types/database";

interface WaitingReleaseDialogProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
  onRelease: (taskId: string) => Promise<void>;
}

export function WaitingReleaseDialog({
  task,
  isOpen,
  onClose,
  onRelease,
}: WaitingReleaseDialogProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  if (!task) return null;

  const handleYes = async () => {
    setIsLoading(true);
    try {
      await onRelease(task.id);
      onClose();
    } catch (error) {
      console.error("待ち解除エラー:", error);
      alert("待ち解除に失敗しました");
    } finally {
      setIsLoading(false);
    }
  };

  const handleViewDetails = () => {
    onClose();
    router.push(`/tasks/${task.id}`);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="p-6">
        {/* タスク名 */}
        <h2 className="text-lg font-bold text-text-primary mb-4 text-center line-clamp-3">
          {task.title}
        </h2>

        {/* 確認メッセージ */}
        <p className="text-base text-text-secondary mb-6 text-center">
          返事が来ましたか?
        </p>

        {/* ボタン */}
        <div className="space-y-3">
          <button
            onClick={handleYes}
            disabled={isLoading}
            className="btn btn-primary w-full py-3 text-base"
          >
            {isLoading ? "処理中..." : "はい"}
          </button>

          <button
            onClick={handleViewDetails}
            disabled={isLoading}
            className="btn w-full py-3 text-base bg-surface text-text-primary border border-divider"
          >
            詳細を見る
          </button>

          <button
            onClick={onClose}
            disabled={isLoading}
            className="btn w-full py-3 text-base text-text-secondary"
          >
            まだ待ち
          </button>
        </div>
      </div>
    </Modal>
  );
}
