import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { normalizeText } from '@/lib/format';

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ComboboxProps {
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Combobox pesquisável acessível (Bancada 2.0) — elimina inputs de ID numérico manual (RSpace, vínculos).
 */
export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Selecionar…',
  searchPlaceholder = 'Filtrar opções…',
  emptyText = 'Nenhuma opção encontrada.',
  clearable = true,
  disabled = false,
  className,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');

  const selected = React.useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const filtered = React.useMemo(() => {
    const q = normalizeText(query);
    if (!q) return options;
    return options.filter(
      (o) => normalizeText(o.label).includes(q) || normalizeText(o.hint).includes(q) || normalizeText(o.value).includes(q)
    );
  }, [options, query]);

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-expanded={open}
          className={cn(
            'flex w-full items-center justify-between gap-2 h-[var(--ctrl-md)] rounded-lg border border-border-strong bg-input px-3 text-left text-[0.875rem] transition-colors cursor-pointer',
            'hover:border-border-control disabled:bg-subtle disabled:text-fg-muted disabled:cursor-not-allowed',
            className
          )}
        >
          <span className={cn('truncate', selected ? 'text-fg' : 'text-fg-muted')}>
            {selected ? selected.label : placeholder}
          </span>
          <span className="flex items-center gap-1 shrink-0 text-fg-muted">
            {clearable && value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Limpar seleção"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
                className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-subtle hover:text-fg"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronsUpDown className="h-4 w-4 opacity-70" />
          </span>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          className="z-[70] w-[var(--radix-popover-trigger-width)] min-w-[240px] rounded-xl border border-border bg-surface shadow-[var(--shadow-pop)] overflow-hidden animate-fade-in"
        >
          <div className="flex items-center gap-2 border-b border-border-soft px-3 py-2">
            <Search className="h-3.5 w-3.5 text-fg-muted shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-[0.84375rem] text-fg placeholder:text-fg-muted outline-none"
              autoFocus
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-[0.8125rem] text-fg-muted">{emptyText}</p>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[0.84375rem] cursor-pointer transition-colors',
                      isSelected ? 'bg-subtle text-fg font-medium' : 'text-fg-secondary hover:bg-hover hover:text-fg'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{opt.label}</div>
                      {opt.hint && <div className="truncate font-mono text-[0.72rem] text-fg-muted">{opt.hint}</div>}
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-fg shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
