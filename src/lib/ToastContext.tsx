import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { getCurrentLocale, translate } from '../../shared/i18n.js';
import type { ChildrenProp, ToastContextValue, ToastVariant } from './types';

type ToastItem = {
  id: string;
  title?: string;
  description: string;
  variant: ToastVariant;
};

type ToastViewportProps = {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_VARIANT_CLASSES: Record<ToastVariant, string> = {
  error: 'toast-card-error',
  info: 'toast-card-info',
  success: 'toast-card-success',
};

function getToastClassName(variant: ToastVariant): string {
  return `toast-card pointer-events-auto max-sm:rounded-2xl max-sm:p-3 ${TOAST_VARIANT_CLASSES[variant]}`;
}

function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  return (
    <div className="pointer-events-none fixed inset-x-4 top-4 z-50 print:hidden mx-auto flex max-w-xl flex-col gap-2 sm:gap-3 sm:right-6 sm:left-auto sm:w-full sm:max-w-sm" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          // Errors interrupt assistive technology; other notices wait for a pause.
          role={toast.variant === 'error' ? 'alert' : 'status'}
          className={getToastClassName(toast.variant)}
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              {toast.title ? <p className={`text-sm font-semibold text-white ${toast.variant !== 'error' ? 'max-sm:sr-only' : ''}`}>{toast.title}</p> : null}
              <p className="mt-1 wrap-anywhere text-sm text-slate-200/90">{toast.description}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-xs uppercase tracking-[0.14em] text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label={translate(getCurrentLocale(), 'toast.dismiss')}
            >
              x
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ToastProvider({ children }: ChildrenProp) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback<ToastContextValue['showToast']>(({ title, description, variant = 'info', duration = 4200 }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nextToast = { id, title, description, variant };

    // Two quick successes can otherwise cover most of a small screen.
    setToasts(current => [...current.filter(item => variant !== 'success' || item.variant !== 'success'), nextToast]);

    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, duration);
  }, []);

  const value = useMemo<ToastContextValue>(() => ({
    showToast,
    success(description, title = translate(getCurrentLocale(), 'toast.success')) {
      showToast({ title, description, variant: 'success' });
    },
    error(description, title = translate(getCurrentLocale(), 'toast.error')) {
      showToast({ title, description, variant: 'error' });
    },
    info(description, title = translate(getCurrentLocale(), 'toast.info')) {
      showToast({ title, description, variant: 'info' });
    }
  }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error('useToast debe usarse dentro de ToastProvider');
  }

  return context;
}
