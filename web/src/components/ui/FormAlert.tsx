import { CircleCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

interface FormAlertProps {
  id?: string;
  variante?: 'erro' | 'sucesso';
  children: ReactNode;
}

export function FormAlert({ id, variante = 'erro', children }: FormAlertProps) {
  const sucesso = variante === 'sucesso';
  const Icone = sucesso ? CircleCheck : TriangleAlert;

  return (
    <div
      id={id}
      role={sucesso ? 'status' : 'alert'}
      className={`flex items-center gap-2 text-body-2 ${sucesso ? 'text-text' : 'text-danger'}`}
    >
      <Icone className="size-4 shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
