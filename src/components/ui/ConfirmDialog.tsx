import * as React from 'react';
import { Modal } from './Dialog';
import { Button } from './Button';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = React.createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<{
    open: boolean;
    opts: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  const confirm = React.useCallback<ConfirmFn>((input) => {
    const opts: ConfirmOptions = typeof input === 'string' ? { message: input } : input;
    return new Promise<boolean>((resolve) => {
      setState({ open: true, opts, resolve });
    });
  }, []);

  const close = (result: boolean) => {
    if (!state) return;
    const fn = state.resolve;
    setState(null);
    fn(result);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <Modal
          open={state.open}
          onOpenChange={(open) => {
            if (!open) close(false);
          }}
          title={state.opts.title || 'Confirmar ação'}
          size="sm"
          footer={
            <>
              <Button variant="secondary" onClick={() => close(false)}>
                {state.opts.cancelText || 'Cancelar'}
              </Button>
              <Button
                variant={state.opts.danger ? 'danger' : 'primary'}
                onClick={() => close(true)}
                autoFocus
              >
                {state.opts.confirmText || 'Confirmar'}
              </Button>
            </>
          }
        >
          <p className="text-[0.875rem] text-fg-secondary leading-relaxed whitespace-pre-line">
            {state.opts.message}
          </p>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = React.useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within ConfirmProvider');
  return ctx;
}
