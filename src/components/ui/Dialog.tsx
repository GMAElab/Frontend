import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

const modalSizes = {
  sm: 'max-w-[440px]',
  md: 'max-w-[600px]',
  lg: 'max-w-[820px]',
  xl: 'max-w-[1040px]',
};

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  description?: React.ReactNode;
  size?: keyof typeof modalSizes;
  locked?: boolean;
  dirty?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function Modal({
  open,
  onOpenChange,
  title,
  eyebrow,
  description,
  size = 'md',
  locked = false,
  dirty = false,
  footer,
  children,
  className,
}: ModalProps) {
  const handleAttemptClose = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    if (locked) return;
    if (dirty && !window.confirm('Há alterações não salvas. Deseja fechar mesmo assim?')) {
      return;
    }
    onOpenChange(false);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleAttemptClose}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-50 bg-[var(--overlay)] animate-fade-in overflow-y-auto grid place-items-start justify-items-center p-3 sm:p-6 pt-[5vh] sm:pt-[7vh]"
        >
          <DialogPrimitive.Content
            onInteractOutside={(e) => {
              if (locked || dirty) {
                e.preventDefault();
                if (!locked && dirty && window.confirm('Há alterações não salvas. Deseja fechar mesmo assim?')) {
                  onOpenChange(false);
                }
              }
            }}
            onEscapeKeyDown={(e) => {
              if (locked) {
                e.preventDefault();
                return;
              }
              if (dirty) {
                e.preventDefault();
                if (window.confirm('Há alterações não salvas. Deseja fechar mesmo assim?')) {
                  onOpenChange(false);
                }
              }
            }}
            className={cn(
              'relative w-full rounded-xl bg-surface text-fg border border-border shadow-[var(--shadow-pop)] mb-8 flex flex-col max-h-[calc(100dvh-3rem)]',
              modalSizes[size],
              className
            )}
          >
            <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-border-soft shrink-0">
              <div className="min-w-0">
                {eyebrow && (
                  <p className="font-mono text-[0.75rem] text-fg-muted mb-1">{eyebrow}</p>
                )}
                <DialogPrimitive.Title className="text-[1.125rem] font-semibold tracking-tight text-fg leading-snug">
                  {title}
                </DialogPrimitive.Title>
                {description && (
                  <DialogPrimitive.Description className="text-[0.84375rem] text-fg-muted mt-1">
                    {description}
                  </DialogPrimitive.Description>
                )}
              </div>
              {!locked && (
                <DialogPrimitive.Close
                  aria-label="Fechar"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-subtle hover:text-fg cursor-pointer -mr-1.5 -mt-1"
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              )}
            </div>

            <div className="px-5 sm:px-6 py-5 overflow-y-auto flex-1 min-h-0">{children}</div>

            {footer && (
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-5 sm:px-6 py-4 border-t border-border-soft bg-inset/60 rounded-b-xl shrink-0">
                {footer}
              </div>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

const drawerSizes = {
  md: 'sm:max-w-[540px]',
  lg: 'sm:max-w-[680px]',
  xl: 'sm:max-w-[840px]',
};

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  headerActions?: React.ReactNode;
  description?: React.ReactNode;
  size?: keyof typeof drawerSizes;
  dirty?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Slide-Over Drawer (Bancada 2.0): substitui modais empilhados para detalhes e editores.
 * Direita no desktop (540–840px) · Fullscreen sheet no celular, sem scroll duplo.
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  eyebrow,
  headerActions,
  description,
  size = 'lg',
  dirty = false,
  footer,
  children,
}: DrawerProps) {
  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && dirty && !window.confirm('Há alterações não salvas. Deseja fechar mesmo assim?')) {
      return;
    }
    onOpenChange(nextOpen);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleClose}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[var(--overlay)] animate-fade-in" />
        <DialogPrimitive.Content
          onEscapeKeyDown={(e) => {
            if (dirty) {
              e.preventDefault();
              if (window.confirm('Há alterações não salvas. Deseja fechar mesmo assim?')) {
                onOpenChange(false);
              }
            }
          }}
          className={cn(
            'fixed inset-y-0 right-0 z-50 w-full bg-surface text-fg border-l border-border shadow-[var(--shadow-pop)] flex flex-col animate-drawer-in',
            drawerSizes[size]
          )}
        >
          <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-border-soft shrink-0 bg-surface">
            <div className="min-w-0 flex-1">
              {eyebrow && (
                <p className="font-mono text-[0.75rem] text-fg-muted mb-1">{eyebrow}</p>
              )}
              <DialogPrimitive.Title className="text-[1.1875rem] font-semibold tracking-tight text-fg leading-snug break-words">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-[0.84375rem] text-fg-muted mt-1">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerActions}
              <DialogPrimitive.Close
                aria-label="Fechar painel"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted hover:bg-subtle hover:text-fg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 min-h-0">{children}</div>

          {footer && (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-5 sm:px-6 py-4 border-t border-border-soft bg-inset shrink-0">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
