import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'soft'
  | 'ghost'
  | 'danger'
  | 'danger-outline'
  | 'success'
  | 'warning'
  | 'link';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-fg border-primary hover:bg-primary-hover hover:border-primary-hover',
  secondary:
    'bg-surface text-fg border-border-strong hover:bg-hover hover:border-border-control',
  soft:
    'bg-subtle text-fg border-transparent hover:bg-surface hover:border-border-strong',
  ghost:
    'bg-transparent text-fg-secondary border-transparent hover:bg-subtle hover:text-fg',
  danger:
    'bg-danger-primary text-on-danger border-danger-primary hover:opacity-90',
  'danger-outline':
    'bg-surface text-danger border-danger-border hover:bg-danger-bg hover:border-danger',
  success:
    'bg-success-bg text-success border-success-border hover:border-success',
  warning:
    'bg-warning-bg text-warning border-warning-border hover:border-warning',
  link:
    'bg-transparent text-fg border-transparent hover:bg-subtle px-2 font-medium',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-[var(--ctrl-sm)] px-2.5 text-[0.8125rem] gap-1.5',
  md: 'h-[var(--ctrl-md)] px-3.5 text-[0.84375rem] gap-2',
  lg: 'h-[var(--ctrl-lg)] px-4.5 text-[0.875rem] gap-2',
  icon: 'h-[var(--ctrl-sm)] w-[var(--ctrl-sm)] p-0 justify-center',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'secondary',
      size = 'md',
      loading = false,
      disabled,
      type = 'button',
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          'inline-flex items-center justify-center rounded-lg border font-medium whitespace-nowrap select-none transition-colors duration-150 cursor-pointer',
          'disabled:cursor-not-allowed disabled:bg-subtle disabled:border-border disabled:text-fg-muted disabled:opacity-100',
          variant === 'ghost' || variant === 'link'
            ? 'disabled:bg-transparent disabled:border-transparent disabled:opacity-65'
            : '',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
