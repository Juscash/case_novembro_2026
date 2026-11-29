import type { ComponentProps } from 'react';

interface ButtonProps extends ComponentProps<'button'> {
  carregando?: boolean;
}

export function Button({
  carregando = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={`relative inline-flex h-control cursor-pointer items-center justify-center gap-2 rounded-xl bg-button-secondary px-4 py-2 text-body-2 text-text-light outline-none hover:bg-button-secondary-hover focus-visible:shadow-focus disabled:cursor-not-allowed aria-busy:hover:bg-button-secondary ${className}`}
    >
      <span className={carregando ? 'invisible' : undefined}>{children}</span>
      {carregando && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </button>
  );
}

function Spinner() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4 animate-spin"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="8"
        r="6"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        pathLength="360"
        strokeDasharray="294 360"
      />
    </svg>
  );
}
