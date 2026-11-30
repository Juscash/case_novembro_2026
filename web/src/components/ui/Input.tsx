import type { ComponentProps } from 'react';

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return (
    <input
      {...props}
      className={`h-control w-full min-w-0 rounded-xl border border-border bg-surface px-3 py-2 text-body-2 text-text caret-input-cursor outline-none placeholder:text-text-soft focus:shadow-focus aria-invalid:border-danger aria-invalid:focus:shadow-focus-error disabled:cursor-not-allowed disabled:border-border-disabled disabled:text-text-disabled ${className}`}
    />
  );
}
