import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg border border-slate-700 flex items-center gap-3 max-w-md print:hidden"
    >
      <span className="text-sm leading-snug">{toast.text}</span>
      {toast.onUndo && (
        <button
          type="button"
          onClick={() => {
            toast.onUndo?.();
            onDismiss();
          }}
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-300 hover:text-blue-200 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {toast.undoLabel ?? '元に戻す'}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className="text-slate-400 hover:text-white p-0.5 rounded shrink-0"
        aria-label="通知を閉じる"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
