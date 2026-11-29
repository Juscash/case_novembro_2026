import type { ReactNode } from 'react';

interface FieldProps {
  id: string;
  rotulo: string;
  children: ReactNode;
}

export function Field({ id, rotulo, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-body-1 text-text">
        {rotulo}
      </label>
      {children}
    </div>
  );
}
