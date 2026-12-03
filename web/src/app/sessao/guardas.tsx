import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { resolverDestino } from '../../lib/destino';
import { useSessao } from './contexto';

export interface EstadoDestino {
  destino: string;
}

export function RotaProtegida() {
  const { sessao, encerramento } = useSessao();
  const { pathname, search, hash } = useLocation();
  const [montouComSessao] = useState(sessao !== null);

  if (!sessao) {
    const saiuAqui = montouComSessao && encerramento === 'sair';
    const estado: EstadoDestino | undefined = saiuAqui
      ? undefined
      : { destino: pathname + search + hash };
    return <Navigate to="/login" replace state={estado} />;
  }
  return <Outlet />;
}

export function RotaPublica() {
  const { sessao } = useSessao();
  const { state } = useLocation() as { state: unknown };

  if (sessao) {
    const destino =
      typeof state === 'object' && state !== null && 'destino' in state
        ? state.destino
        : undefined;
    return <Navigate to={resolverDestino(destino)} replace />;
  }
  return <Outlet />;
}
