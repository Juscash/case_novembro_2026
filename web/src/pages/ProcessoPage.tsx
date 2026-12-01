import { useQuery } from '@tanstack/react-query';
import { FileSearch } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  Navigate,
  NavigationType,
  useLocation,
  useNavigationType,
  useParams,
  useSearchParams,
} from 'react-router';
import {
  EstadoErro,
  LayoutEstado,
} from '../components/comunicacoes/EstadoLista';
import { Paginacao } from '../components/comunicacoes/Paginacao';
import {
  Breadcrumb,
  CabecalhoProcesso,
  CardMovimentacao,
  SkeletonDetalhe,
} from '../components/processo/Detalhe';
import { ApiError } from '../lib/api';
import { buscaDaPagina, lerPagina } from '../lib/comunicacoes';
import { buscarProcesso, chaveProcesso } from '../lib/processos';

export function ProcessoPage() {
  const { numero = '' } = useParams();
  const [parametros] = useSearchParams();
  const { pathname } = useLocation();
  const pagina = lerPagina(parametros);
  const topo = useRef<HTMLElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const paginaAnterior = useRef(pagina);
  const focoPendente = useRef(false);
  const tipoNavegacao = useNavigationType();

  const consulta = useQuery({
    queryKey: chaveProcesso(numero, pagina),
    queryFn: ({ signal }) => buscarProcesso(numero, pagina, signal),
  });
  const { data, error, isPending } = consulta;

  useEffect(() => {
    topo.current?.scrollIntoView?.({ block: 'start' });
  }, [pagina]);

  useEffect(() => {
    if (paginaAnterior.current !== pagina) {
      paginaAnterior.current = pagina;
      focoPendente.current = tipoNavegacao !== NavigationType.Replace;
    }
    if (focoPendente.current && !isPending) {
      focoPendente.current = false;
      (titulo.current ?? topo.current)?.focus();
    }
  }, [pagina, isPending, tipoNavegacao]);

  if (
    data &&
    data.movimentacoes.totalPages > 0 &&
    pagina > data.movimentacoes.totalPages
  ) {
    return (
      <Navigate
        replace
        to={{
          pathname,
          search: buscaDaPagina(parametros, data.movimentacoes.totalPages),
        }}
      />
    );
  }

  const naoEncontrado =
    error instanceof ApiError && (error.status === 404 || error.status === 400);

  let conteudo;
  if (isPending) {
    conteudo = <SkeletonDetalhe />;
  } else if (!data) {
    conteudo = naoEncontrado ? (
      <LayoutEstado
        icone={FileSearch}
        papel="status"
        titulo="Processo não encontrado"
      />
    ) : (
      <EstadoErro
        titulo="Não foi possível carregar o processo."
        aoTentarNovamente={() => void consulta.refetch()}
      />
    );
  } else {
    conteudo = (
      <>
        <CabecalhoProcesso processo={data} refTitulo={titulo} />
        {data.movimentacoes.items.map((movimentacao) => (
          <CardMovimentacao key={movimentacao.id} movimentacao={movimentacao} />
        ))}
        <Paginacao
          atual={pagina}
          totalPaginas={data.movimentacoes.totalPages}
        />
      </>
    );
  }

  return (
    <main
      ref={topo}
      tabIndex={-1}
      aria-label="Processo"
      data-numero={numero}
      className="outline-none"
    >
      <Breadcrumb />
      <div className="flex flex-col gap-4 p-6">{conteudo}</div>
    </main>
  );
}
