import * as React from 'react';
import { Search, X, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

const controlBase =
  'w-full rounded-lg border border-border-strong bg-input text-fg text-[0.875rem] tabular transition-colors duration-150 ' +
  'placeholder:text-fg-muted hover:border-border-control ' +
  'disabled:bg-subtle disabled:border-border disabled:text-fg-muted disabled:cursor-not-allowed ' +
  'aria-[invalid=true]:border-danger';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(controlBase, 'h-[var(--ctrl-md)] px-3', className)}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>
>(({ className, ...props }, ref) => {
  const [show, setShow] = React.useState(false);
  return (
    <div className="relative flex items-center">
      <Input
        ref={ref}
        type={show ? 'text' : 'password'}
        className={cn('pr-10', className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
        className="absolute right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted hover:bg-subtle hover:text-fg cursor-pointer"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, rows = 3, ...props }, ref) => (
  <textarea
    ref={ref}
    rows={rows}
    className={cn(controlBase, 'min-h-[5.5rem] px-3 py-2.5 leading-relaxed resize-y', className)}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(controlBase, 'h-[var(--ctrl-md)] pl-3 pr-8 cursor-pointer', className)}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  onClear?: () => void;
  showShortcut?: boolean;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, value, onClear, showShortcut = true, placeholder = 'Buscar…', ...props }, ref) => {
    const hasValue = Boolean(value && String(value).length > 0);
    return (
      <div className={cn('relative flex items-center min-w-0', className)}>
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-fg-muted" aria-hidden="true" />
        <input
          ref={ref}
          type="search"
          data-busca="true"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          className={cn(
            'w-full h-[var(--ctrl-md)] rounded-lg border border-border bg-inset pl-9 pr-9 text-[0.84375rem] text-fg',
            'placeholder:text-fg-muted hover:border-border-control focus:bg-surface transition-colors duration-150'
          )}
          {...props}
        />
        {hasValue && onClear ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Limpar busca"
            className="absolute right-2 inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted hover:bg-subtle hover:text-fg cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          showShortcut && (
            <kbd className="kbd pointer-events-none absolute right-2 hidden sm:inline-flex" title="Pressione / para buscar">
              /
            </kbd>
          )
        )}
      </div>
    );
  }
);
SearchInput.displayName = 'SearchInput';

export interface FieldProps {
  label?: React.ReactNode;
  htmlFor?: string;
  help?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  labelRight?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function Field({
  label,
  htmlFor,
  help,
  error,
  required,
  labelRight,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {(label || labelRight) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && (
            <label htmlFor={htmlFor} className="text-[0.8125rem] font-medium text-fg">
              {label}
              {required && (
                <span className="ml-0.5 text-signal-text" aria-hidden="true">
                  *
                </span>
              )}
            </label>
          )}
          {labelRight}
        </div>
      )}
      {children}
      {error && (
        <p role="alert" className="text-[0.78125rem] font-medium text-danger">
          {error}
        </p>
      )}
      {help && !error && <p className="text-[0.78125rem] text-fg-muted leading-snug">{help}</p>}
    </div>
  );
}
