import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, type Ref } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import { CardComunicacao } from '../components/comunicacoes/CardComunicacao';
import {
  EstadoErro,
  EstadoVazio,
} from '../components/comunicacoes/EstadoLista';
import { Paginacao } from '../components/comunicacoes/Paginacao';
import { SkeletonLista } from '../components/comunicacoes/SkeletonLista';
import {
  buscaDaPagina,
  buscarComunicacoes,
  chaveComunicacoes,
  lerPagina,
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
  const pagina = lerPagina(parametros);
  const topo = useRef<HTMLElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const paginaAnterior = useRef(pagina);
  const focoPendente = useRef(false);

  const consulta = useQuery({
    queryKey: chaveComunicacoes(pagina),
    queryFn: ({ signal }) => buscarComunicacoes(pagina, signal),
  });
  const { data, isPending } = consulta;

  const carregando = isPending;

  useEffect(() => {
    topo.current?.scrollIntoView?.({ block: 'start' });
  }, [pagina]);

  useEffect(() => {
    if (paginaAnterior.current !== pagina) {
      paginaAnterior.current = pagina;
      focoPendente.current = true;
    }
    if (focoPendente.current && !carregando) {
      focoPendente.current = false;
      titulo.current?.focus();
    }
  }, [pagina, carregando]);

  if (data && data.totalPages > 0 && pagina > data.totalPages) {
    return (
      <Navigate
        replace
        to={{ pathname, search: buscaDaPagina(parametros, data.totalPages) }}
      />
    );
  }

  let corpo;
  if (carregando) {
    corpo = <SkeletonLista />;
  } else if (!data) {
    corpo = (
      <>
        <Cabecalho refTitulo={titulo} />
        <EstadoErro aoTentarNovamente={() => void consulta.refetch()} />
      </>
    );
  } else if (data.items.length === 0) {
    corpo = (
      <>
        <Cabecalho refTitulo={titulo} />
        <EstadoVazio />
      </>
    );
  } else {
    corpo = (
      <>
        <Cabecalho refTitulo={titulo} />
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
      {corpo}
    </main>
  );
}
