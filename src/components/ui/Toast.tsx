import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

/**
 * The live region is always in the page, so screen readers announce each message as it's added.
 */
export function Toast({ toast, onDismiss }: ToastProps) {
  const Icon = toast?.tone === 'error' ? AlertTriangle : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-60 flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6"
    >
      {toast && (
        <div
          key={toast.id}
          className={`pointer-events-auto flex animate-fade-in items-center gap-2.5 rounded-md border border-l-[3px] border-line bg-elevated px-4 py-3 text-[13px] font-medium text-fg shadow-[0_10px_28px_rgb(0_0_0/0.45)] motion-reduce:animate-none ${
            toast.tone === 'error' ? 'border-l-critical' : 'border-l-success'
          }`}
        >
          <Icon
            size={16}
            aria-hidden="true"
            className={`shrink-0 ${toast.tone === 'error' ? 'text-critical' : 'text-success'}`}
          />
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="ml-2 inline-flex items-center rounded-sm p-0.5 text-fg-muted transition-colors duration-(--duration-fast) hover:bg-line hover:text-fg"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
