import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { readableApiError } from '@/lib/format';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: unknown, tone?: ToastTone) => void;
  success: (message: string) => void;
  error: (message: unknown) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const tagByTone: Record<ToastTone, string> = {
  success: 'Ok',
  error: 'Erro',
  warning: 'Aviso',
  info: 'Info',
};

const dotByTone: Record<ToastTone, string> = {
  success: 'bg-success-solid',
  error: 'bg-danger-solid',
  warning: 'bg-warning-solid',
  info: 'bg-info-solid',
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(1);

  const dismiss = React.useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = React.useCallback(
    (message: unknown, tone: ToastTone = 'info') => {
      const id = nextId.current++;
      const text = readableApiError(message);
      setItems((prev) => [...prev.slice(-3), { id, message: text, tone }]);
      // Erros e avisos ficam na tela até a pessoa fechar (segurança em bancada)
      if (tone !== 'error' && tone !== 'warning') {
        window.setTimeout(() => dismiss(id), 4000);
      }
    },
    [dismiss]
  );

  const value = React.useMemo<ToastContextValue>(
    () => ({
      toast,
      success: (m) => toast(m, 'success'),
      error: (m) => toast(m, 'error'),
      warning: (m) => toast(m, 'warning'),
      info: (m) => toast(m, 'info'),
    }),
    [toast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed left-1/2 bottom-5 -translate-x-1/2 z-[120] flex flex-col items-center gap-2 w-[min(460px,calc(100vw-2rem))] pointer-events-none no-print"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === 'error' || item.tone === 'warning' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full items-center gap-3 rounded-xl bg-primary text-primary-fg px-4 py-2.5 text-[0.84375rem] shadow-[var(--shadow-pop)] animate-fade-in"
          >
            <span className="inline-flex items-center gap-1.5 text-[0.78125rem] font-medium opacity-80 shrink-0">
              <span className={cn('h-2 w-2 rounded-full', dotByTone[item.tone])} aria-hidden="true" />
              {tagByTone[item.tone]}
            </span>
            <span className="flex-1 min-w-0 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Fechar aviso"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
