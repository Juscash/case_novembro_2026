import { createContext, useContext } from 'react';
import type { Sessao } from '../../lib/sessao';

export type Encerramento = 'sair' | 'expirada' | null;

export interface ValorSessao {
  sessao: Sessao | null;
  encerramento: Encerramento;
  entrar: (token: string) => void;
  sair: () => void;
}

export const ContextoSessao = createContext<ValorSessao | null>(null);

export function useSessao(): ValorSessao {
  const valor = useContext(ContextoSessao);
  if (!valor) throw new Error('useSessao precisa estar dentro do AuthProvider');
  return valor;
}
