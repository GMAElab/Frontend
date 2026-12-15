import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { Button } from './Button';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        'flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-6 border-b border-border-soft',
        className
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        {eyebrow && <p className="font-mono text-[0.78125rem] text-fg-muted">{eyebrow}</p>}
        <h1 className="text-[1.625rem] sm:text-[1.75rem] font-semibold tracking-[-0.025em] leading-tight text-fg break-words">
          {title}
        </h1>
        {description && (
          <p className="text-[0.9375rem] text-fg-muted leading-relaxed max-w-[70ch]">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </header>
  );
}

export function Section({
  title,
  meta,
  actions,
  className,
  children,
}: {
  title: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="text-[0.9375rem] font-semibold tracking-[-0.005em] text-fg">{title}</h2>
          {meta && <span className="font-mono text-[0.78125rem] text-fg-muted">{meta}</span>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export interface KpiItem {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'danger' | 'warning' | 'success' | 'info' | 'review';
  hint?: string;
  onClick?: () => void;
}

const kpiTone: Record<NonNullable<KpiItem['tone']>, string> = {
  default: 'text-fg',
  danger: 'text-danger',
  warning: 'text-warning',
  success: 'text-success',
  info: 'text-info',
  review: 'text-review',
};

export function KpiStrip({ items, className }: { items: KpiItem[]; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 md:grid-cols-4 border-y border-border-soft divide-border-soft',
        className
      )}
    >
      {items.map((item, idx) => {
        const Wrapper = item.onClick ? 'button' : 'div';
        return (
          <Wrapper
            key={idx}
            type={item.onClick ? 'button' : undefined}
            onClick={item.onClick}
            className={cn(
              'flex flex-col items-start gap-1 py-4 px-3 sm:px-5 text-left min-w-0 border-border-soft',
              idx % 2 === 1 && 'border-l',
              idx >= 2 && 'border-t md:border-t-0 md:border-l',
              idx === 0 && 'pl-0',
              item.onClick && 'hover:bg-hover transition-colors cursor-pointer rounded-md'
            )}
          >
            <span className={cn('text-[1.5rem] sm:text-[1.625rem] font-semibold tracking-tight leading-none tabular', kpiTone[item.tone || 'default'])}>
              {item.value}
            </span>
            <span className="text-[0.8125rem] font-medium text-fg-muted leading-snug">{item.label}</span>
            {item.hint && <span className="font-mono text-[0.72rem] text-fg-muted">{item.hint}</span>}
          </Wrapper>
        );
      })}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded bg-subtle', className)} />;
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface overflow-hidden">
      <div className="divide-y divide-border-soft">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-4">
            {Array.from({ length: cols }).map((__, c) => (
              <Skeleton key={c} className={cn('h-3', c === 0 ? 'w-2/5' : 'w-1/5')} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title = 'Nada por aqui ainda',
  description,
  action,
  flush = false,
  className,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-10 px-6',
        !flush && 'rounded-xl border border-dashed border-border-strong',
        className
      )}
    >
      <h3 className="text-[0.9375rem] font-semibold text-fg">{title}</h3>
      {description && (
        <p className="mt-1.5 text-[0.84375rem] text-fg-muted max-w-[48ch] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Não foi possível carregar os dados.',
  description = 'Verifique a conexão e tente novamente.',
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center text-center py-8 px-6 rounded-xl border border-danger-border bg-danger-bg',
        className
      )}
    >
      <h3 className="text-[0.9375rem] font-semibold text-danger">{title}</h3>
      <p className="mt-1 text-[0.84375rem] text-fg-secondary max-w-[48ch]">{description}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </Button>
      )}
    </div>
  );
}

const avatarTones = [
  'bg-info-bg text-info',
  'bg-success-bg text-success',
  'bg-warning-bg text-warning',
  'bg-review-bg text-review',
];

function toneFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash << 5) - hash + name.charCodeAt(i);
  return avatarTones[Math.abs(hash) % avatarTones.length];
}

export function Avatar({
  name,
  showName = false,
  strong = false,
  size = 'sm',
}: {
  name?: string | null;
  showName?: boolean;
  strong?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  const clean = String(name || '').trim();
  if (!clean) return <span className="text-fg-muted">—</span>;
  const sz = size === 'xs' ? 'h-5 w-5 text-[0.625rem]' : size === 'md' ? 'h-8 w-8 text-[0.75rem]' : 'h-6 w-6 text-[0.65rem]';
  const chip = (
    <span
      title={clean}
      aria-hidden={showName || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold uppercase select-none ring-2 ring-surface',
        sz,
        toneFor(clean)
      )}
    >
      {initials(clean)}
    </span>
  );
  if (!showName) return chip;
  return (
    <span className="inline-flex items-center gap-2 min-w-0">
      {chip}
      <span className={cn('truncate text-[0.84375rem]', strong ? 'font-semibold text-fg' : 'text-fg-secondary')}>
        {clean}
      </span>
    </span>
  );
}

export function AvatarStack({ names, max = 3 }: { names: string[]; max?: number }) {
  const clean = names.map((s) => s.trim()).filter(Boolean);
  if (!clean.length) return <span className="text-fg-muted">—</span>;
  const visible = clean.slice(0, max);
  const rest = clean.length - visible.length;
  return (
    <span className="inline-flex items-center gap-2 min-w-0" title={clean.join(', ')}>
      <span className="inline-flex items-center -space-x-1.5 shrink-0">
        {visible.map((n, i) => (
          <Avatar key={`${n}-${i}`} name={n} size="sm" />
        ))}
        {rest > 0 && (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-subtle text-fg-muted text-[0.65rem] font-semibold ring-2 ring-surface">
            +{rest}
          </span>
        )}
      </span>
      <span className="hidden xl:inline truncate max-w-[16ch] text-[0.8125rem] text-fg-secondary">
        {clean.join(', ')}
      </span>
    </span>
  );
}

export function ProgressBar({ value, className }: { value?: number | null; className?: string }) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return <span className="text-fg-muted">—</span>;
  }
  const pct = Math.max(0, Math.min(100, Math.round(Number(value))));
  const barTone = pct >= 80 ? 'bg-success-solid' : pct >= 50 ? 'bg-warning-solid' : 'bg-danger-solid';
  return (
    <span className={cn('inline-flex items-center gap-2.5 min-w-[5.5rem]', className)} title={`${pct}%`}>
      <span className="h-1.5 w-16 rounded-full bg-border-soft overflow-hidden shrink-0" aria-hidden="true">
        <span className={cn('block h-full rounded-full transition-all', barTone)} style={{ width: `${pct}%` }} />
      </span>
      <span className="font-mono text-[0.78125rem] font-medium text-fg tabular">{pct}%</span>
    </span>
  );
}

export function NoteBox({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: 'neutral' | 'warn' | 'ok' | 'danger' | 'info';
  className?: string;
  children: React.ReactNode;
}) {
  const tones = {
    neutral: 'bg-inset border-border-soft text-fg-secondary',
    warn: 'bg-warning-bg border-warning-border text-fg',
    ok: 'bg-success-bg border-success-border text-fg',
    danger: 'bg-danger-bg border-danger-border text-fg',
    info: 'bg-info-bg border-info-border text-fg',
  };
  return (
    <div className={cn('rounded-lg border px-3.5 py-3 text-[0.84375rem] leading-relaxed', tones[tone], className)}>
      {children}
    </div>
  );
}

export interface AdaptiveColumn<T> {
  key: string;
  header: React.ReactNode;
  align?: 'left' | 'right';
  className?: string;
  render: (row: T) => React.ReactNode;
}

/**
 * AdaptiveTable (Bancada 2.0):
 * - Desktop (>=768px): tabela limpa com exatamente N <th> para N <td> (impossível desalinhar!)
 * - Mobile (<768px): transforma-se em lista estruturada de cards preservando todos os dados essenciais.
 */
export function AdaptiveTable<T>({
  data,
  columns,
  rowKey,
  onRowClick,
  renderMobileCard,
  empty,
  loading,
  error,
  onRetry,
  className,
}: {
  data: T[];
  columns: AdaptiveColumn<T>[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  renderMobileCard?: (row: T) => React.ReactNode;
  empty?: React.ReactNode;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  if (loading) return <TableSkeleton rows={5} cols={Math.min(columns.length, 5)} />;
  if (error) return <ErrorState onRetry={onRetry} />;
  if (!data.length) return <>{empty || <EmptyState />}</>;

  return (
    <div className={className}>
      {/* Desktop Table */}
      <div className={cn('rounded-xl border border-border bg-surface overflow-x-auto', renderMobileCard && 'hidden md:block')}>
        <table className="w-full border-collapse text-left text-[0.84375rem] tabular">
          <thead>
            <tr className="bg-inset border-b border-border">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'h-10 px-4 text-[0.78125rem] font-medium text-fg-muted whitespace-nowrap',
                    col.align === 'right' && 'text-right w-[1%]',
                    col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          if ((e.target as HTMLElement).closest('button, a, input, select')) return;
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                className={cn(
                  'transition-colors hover:bg-hover',
                  onRowClick && 'cursor-pointer'
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3.5 align-middle text-fg',
                      col.align === 'right' && 'text-right whitespace-nowrap',
                      col.className
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      {renderMobileCard && (
        <div className="md:hidden divide-y divide-border-soft rounded-xl border border-border bg-surface overflow-hidden">
          {data.map((row) => (
            <div
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn('p-4 transition-colors', onRowClick && 'cursor-pointer active:bg-hover')}
            >
              {renderMobileCard(row)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
