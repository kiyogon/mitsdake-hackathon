"use client";

import { createContext, useContext, useState, useCallback } from "react";

type ToastType = "success" | "warning" | "info";

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = "info") => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, message, type }]);

    // 3秒後に自動で消える
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2">
        {toasts.map((toast) => (
          <ToastItem
            key={toast.id}
            toast={toast}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onClose,
}: {
  toast: Toast;
  onClose: () => void;
}) {
  const bgColor = {
    success: "bg-gradient-to-r from-terracotta to-mustard",
    warning: "bg-olive",
    info: "bg-surface",
  }[toast.type];

  const textColor = {
    success: "text-white",
    warning: "text-white",
    info: "text-text-primary",
  }[toast.type];

  const icon = {
    success: "✨",
    warning: "⚠️",
    info: "ℹ️",
  }[toast.type];

  return (
    <div
      onClick={onClose}
      className={`${bgColor} ${textColor} px-4 py-3 rounded-xl shadow-lg cursor-pointer animate-toast-in max-w-xs text-sm font-medium`}
    >
      <span className="mr-2">{icon}</span>
      {toast.message}
    </div>
  );
}
