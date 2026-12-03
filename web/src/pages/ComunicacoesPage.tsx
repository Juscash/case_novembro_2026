import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type Ref } from 'react';
import {
  Navigate,
  NavigationType,
  useLocation,
  useNavigate,
  useNavigationType,
  useSearchParams,
} from 'react-router';
import { CardComunicacao } from '../components/comunicacoes/CardComunicacao';
import {
  EstadoErro,
  EstadoVazio,
} from '../components/comunicacoes/EstadoLista';
import { FiltrosComunicacoes } from '../components/comunicacoes/Filtros';
import { Paginacao } from '../components/comunicacoes/Paginacao';
import { SkeletonLista } from '../components/comunicacoes/SkeletonLista';
import {
  buscaComFiltros,
  buscaDaPagina,
  buscarComunicacoes,
  chaveComunicacoes,
  lerFiltros,
  lerPagina,
  type Filtros,
} from '../lib/comunicacoes';

const DESCRICAO =
  'Acompanhe as comunicações processuais obtidas do Diário de Justiça Eletrônico Nacional, organizadas e salvas automaticamente para sua consulta.';

function Cabecalho({ refTitulo }: { refTitulo: Ref<HTMLHeadingElement> }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-[23px] text-text shadow-xs">
      <h1
        ref={refTitulo}
        tabIndex={-1}
        className="self-start rounded-md text-heading-6 font-bold outline-none focus-visible:shadow-focus"
      >
        Comunicações
      </h1>
      <p className="text-body-1">{DESCRICAO}</p>
    </section>
  );
}

export function ComunicacoesPage() {
  const [parametros] = useSearchParams();
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const pagina = lerPagina(parametros);
  const filtros = lerFiltros(parametros);
  const chaveFiltros = JSON.stringify(filtros);
  const topo = useRef<HTMLElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const paginaAnterior = useRef(pagina);
  const filtrosAnteriores = useRef(chaveFiltros);
  const focoPendente = useRef(false);
  const tipoNavegacao = useNavigationType();

  const consulta = useQuery({
    queryKey: chaveComunicacoes(pagina, filtros),
    queryFn: ({ signal }) => buscarComunicacoes(pagina, filtros, signal),
  });
  const { data, isPending } = consulta;

  const carregando = isPending;

  const [jaCarregou, setJaCarregou] = useState(false);
  if (!carregando && !jaCarregou) setJaCarregou(true);

  useEffect(() => {
    topo.current?.scrollIntoView?.({ block: 'start' });
  }, [pagina]);

  useEffect(() => {
    const filtrosMudaram = filtrosAnteriores.current !== chaveFiltros;
    if (paginaAnterior.current !== pagina) {
      paginaAnterior.current = pagina;
      focoPendente.current =
        !filtrosMudaram && tipoNavegacao !== NavigationType.Replace;
    } else if (filtrosMudaram) {
      focoPendente.current = false;
    }
    filtrosAnteriores.current = chaveFiltros;
    if (focoPendente.current && !carregando) {
      focoPendente.current = false;
      titulo.current?.focus();
    }
  }, [pagina, chaveFiltros, carregando, tipoNavegacao]);

  function aoMudarFiltros(mudanca: Partial<Filtros>) {
    void navegar({
      pathname,
      search: buscaComFiltros(parametros, { ...filtros, ...mudanca }),
    });
  }

  if (data && data.totalPages > 0 && pagina > data.totalPages) {
    return (
      <Navigate
        replace
        to={{ pathname, search: buscaDaPagina(parametros, data.totalPages) }}
      />
    );
  }

  let lista;
  if (carregando) {
    lista = <SkeletonLista completo={false} />;
  } else if (!data) {
    lista = <EstadoErro aoTentarNovamente={() => void consulta.refetch()} />;
  } else if (data.items.length === 0) {
    lista = <EstadoVazio />;
  } else {
    lista = (
      <>
        {data.items.map((comunicacao) => (
          <CardComunicacao key={comunicacao.id} comunicacao={comunicacao} />
        ))}
        <Paginacao atual={pagina} totalPaginas={data.totalPages} />
      </>
    );
  }

  return (
    <main
      ref={topo}
      aria-label="Comunicações"
      className="flex flex-col gap-4 p-6"
    >
      {!jaCarregou ? (
        <SkeletonLista />
      ) : (
        <>
          <Cabecalho refTitulo={titulo} />
          <FiltrosComunicacoes filtros={filtros} aoMudar={aoMudarFiltros} />
          {lista}
        </>
      )}
    </main>
  );
}
