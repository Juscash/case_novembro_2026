import type { ReactNode } from 'react';

interface FieldProps {
  id: string;
  rotulo: string;
  dica?: string;
  erro?: string;
  idMensagem?: string;
  children: ReactNode;
}

export function Field({
  id,
  rotulo,
  dica,
  erro,
  idMensagem,
  children,
}: FieldProps) {
  const mensagem = erro ?? dica;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-body-1 text-text">
        {rotulo}
      </label>
      {children}
      {mensagem && (
        <p
          id={idMensagem}
          className={`text-body-2 ${erro ? 'text-danger' : 'text-text-soft'}`}
        >
          {mensagem}
        </p>
      )}
    </div>
  );
}
