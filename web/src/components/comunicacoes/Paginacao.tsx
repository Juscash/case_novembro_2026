import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { buscaDaPagina, itensDaPaginacao } from '../../lib/comunicacoes';

const BASE =
  'inline-flex h-control-sm items-center justify-center rounded-xl text-body-2 outline-none';
const INTERATIVO = `${BASE} text-text hover:bg-neutral-100 focus-visible:shadow-focus`;

function Extremo({
  pagina,
  desabilitado,
  children,
}: {
  pagina: number;
  desabilitado: boolean;
  children: ReactNode;
}) {
  const [parametros] = useSearchParams();
  const { pathname } = useLocation();
  const classe = 'gap-1 px-3';
  if (desabilitado) {
    return (
      <span
        aria-disabled="true"
        className={`${BASE} ${classe} cursor-default text-text-disabled`}
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      to={{ pathname, search: buscaDaPagina(parametros, pagina) }}
      className={`${INTERATIVO} ${classe}`}
    >
      {children}
    </Link>
  );
}

export function Paginacao({
  atual,
  totalPaginas,
}: {
  atual: number;
  totalPaginas: number;
}) {
  const [parametros] = useSearchParams();
  const { pathname } = useLocation();
  if (totalPaginas <= 1) return null;

  return (
    <nav
      aria-label="Paginação"
      className="flex flex-wrap items-center justify-end gap-1"
    >
      <Extremo pagina={atual - 1} desabilitado={atual <= 1}>
        <ChevronLeft className="size-3" aria-hidden="true" />
        Anterior
      </Extremo>

      {itensDaPaginacao(atual, totalPaginas).map((item, i) =>
        item === 'reticencias' ? (
          <span
            key={`reticencias-${i}`}
            aria-hidden="true"
            className={`${BASE} size-control-sm text-text-soft`}
          >
            …
          </span>
        ) : (
          <Link
            key={item}
            to={{ pathname, search: buscaDaPagina(parametros, item) }}
            aria-label={`Página ${item}`}
            aria-current={item === atual ? 'page' : undefined}
            className={`${INTERATIVO} size-control-sm ${item === atual ? 'border border-border' : ''}`}
          >
            {item}
          </Link>
        ),
      )}

      <Extremo pagina={atual + 1} desabilitado={atual >= totalPaginas}>
        Próximo
        <ChevronRight className="size-3" aria-hidden="true" />
      </Extremo>
    </nav>
  );
}
