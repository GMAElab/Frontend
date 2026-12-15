import * as React from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone =
  | 'neutral'
  | 'live'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'review'
  | 'tag'
  | 'plain';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const textByTone: Record<BadgeTone, string> = {
  neutral: 'text-fg-secondary',
  live: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  info: 'text-info',
  review: 'text-review',
  tag: 'text-fg-secondary',
  plain: 'text-fg font-normal',
};

const dotByTone: Partial<Record<BadgeTone, string>> = {
  neutral: 'status-dot status-dot-ring',
  live: 'status-dot status-dot-half',
  success: 'status-dot bg-success-solid',
  warning: 'status-dot bg-warning-solid',
  danger: 'status-dot bg-danger-solid',
  info: 'status-dot bg-info-solid',
  review: 'status-dot bg-review-solid',
};

export function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  const dotClass = dotByTone[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-[0.8125rem] font-medium leading-tight whitespace-nowrap tabular',
        textByTone[tone],
        className
      )}
      {...props}
    >
      {dotClass && <span className={dotClass} aria-hidden="true" />}
      {tone === 'tag' && (
        <span className="text-fg-muted font-normal -mr-1.5" aria-hidden="true">
          #
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
