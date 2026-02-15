"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Modal } from "./Modal";

// ==================== コンポーネント ====================

interface ConfirmDialogProps {
  isOpen: boolean;
  title?: string;
  message: string;
  okLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
  onOk: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  okLabel = "OK",
  cancelLabel = "キャンセル",
  variant = "default",
  onOk,
  onCancel,
}: ConfirmDialogProps) {
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // S-04: 初期フォーカス（danger はキャンセル側 = 安全側）
  useEffect(() => {
    if (isOpen) {
      const target = variant === "danger" ? cancelRef.current : okRef.current;
      requestAnimationFrame(() => target?.focus());
    }
  }, [isOpen, variant]);

  // S-04: フォーカストラップ（Tab 循環）
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const focusable = [cancelRef.current, okRef.current].filter(
      Boolean
    ) as HTMLElement[];
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const okButtonClass =
    variant === "danger"
      ? "bg-red-500 hover:bg-red-600 text-white"
      : "bg-blue-500 hover:bg-blue-600 text-white";

  return (
    // S-03: z-[70] でヘッダー・トーストより前面に配置
    <Modal isOpen={isOpen} onClose={onCancel} overlayClassName="z-[70]">
      <div className="p-6" role="alertdialog" aria-modal="true" onKeyDown={handleKeyDown}>
        {title && (
          <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
        )}
        <p className="text-gray-600 text-sm whitespace-pre-wrap">{message}</p>
        <div className="flex justify-end gap-3 mt-6">
          <button
            ref={cancelRef}
            data-testid="confirm-cancel"
            onClick={onCancel}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            {cancelLabel}
          </button>
          <button
            ref={okRef}
            data-testid="confirm-ok"
            onClick={onOk}
            className={`px-4 py-2 text-sm rounded-lg ${okButtonClass}`}
          >
            {okLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ==================== フック ====================

interface ConfirmOptions {
  title?: string;
  message: string;
  okLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
}

interface UseConfirmDialogReturn {
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
  ConfirmDialogElement: React.ReactNode;
}

// confirm() の代替フック
// showConfirm() で Promise<boolean> を返し、OK なら true
export function useConfirmDialog(): UseConfirmDialogReturn {
  const [state, setState] = useState<ConfirmOptions & { isOpen: boolean }>({
    isOpen: false,
    message: "",
  });

  const resolveRef = useRef<((value: boolean) => void) | null>(null);
  // S-02: 連打防止ガード
  const pendingRef = useRef(false);

  const showConfirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
      pendingRef.current = false;
      setState({ ...options, isOpen: true });
    });
  }, []);

  const handleOk = useCallback(() => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setState((prev) => ({ ...prev, isOpen: false }));
    resolveRef.current?.(true);
    resolveRef.current = null;
  }, []);

  const handleCancel = useCallback(() => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setState((prev) => ({ ...prev, isOpen: false }));
    resolveRef.current?.(false);
    resolveRef.current = null;
  }, []);

  const ConfirmDialogElement = (
    <ConfirmDialog
      isOpen={state.isOpen}
      title={state.title}
      message={state.message}
      okLabel={state.okLabel}
      cancelLabel={state.cancelLabel}
      variant={state.variant}
      onOk={handleOk}
      onCancel={handleCancel}
    />
  );

  return { showConfirm, ConfirmDialogElement };
}
