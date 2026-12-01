import {
  CalendarDays,
  ChevronRight,
  CircleAlert,
  FileText,
  History,
  Scale,
  UsersRound,
} from 'lucide-react';
import type { Ref } from 'react';
import { Link } from 'react-router';
import { formatarData } from '../../lib/comunicacoes';
import {
  textoAtualizacoes,
  trechosDeTransito,
  type DetalheProcesso,
  type Movimentacao,
} from '../../lib/processos';
import { Campo } from '../comunicacoes/CardComunicacao';
import { BotaoResumir } from '../comunicacoes/Resumo';

export function Breadcrumb() {
  return (
    <div className="h-[52px] px-6 pt-4">
      <nav aria-label="Navegação estrutural">
        <ol className="flex h-9 items-center gap-2 px-3 text-body-2 text-text-soft">
          <li>
            <Link
              to="/comunicacoes"
              className="rounded-md outline-none hover:text-text focus-visible:shadow-focus"
            >
              Diário Oficial
            </Link>
          </li>
          <li aria-hidden="true" className="flex">
            <ChevronRight className="size-4" />
          </li>
          <li aria-current="page" className="font-bold text-text">
            Detalhes do processo
          </li>
        </ol>
      </nav>
    </div>
  );
}

export function SeloTransito() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-danger-soft px-2 py-1 text-body-2 text-danger-strong">
      <CircleAlert className="size-3" aria-hidden="true" />
      Transitou em julgado
    </span>
  );
}

function Separador() {
  return (
    <span
      aria-hidden="true"
      className="hidden h-[18px] w-px bg-border m:block"
    />
  );
}

export function CabecalhoProcesso({
  processo,
  refTitulo,
}: {
  processo: DetalheProcesso;
  refTitulo: Ref<HTMLHeadingElement>;
}) {
  const nomes = processo.destinatarios.map((d) => d.nome).join(', ');
  return (
    <section className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-[23px] text-text shadow-xs">
      <div className="flex flex-col items-start gap-2 m:flex-row m:items-center m:justify-between m:gap-6">
        <h1
          ref={refTitulo}
          tabIndex={-1}
          className="rounded-md text-heading-6 font-bold break-words outline-none focus-visible:shadow-focus"
        >
          {processo.numeroMascara} - {processo.classe}
        </h1>
        {processo.transitouEmJulgado && <SeloTransito />}
      </div>
      <dl className="flex flex-col items-start gap-2 text-body-1 m:flex-row m:items-center m:gap-4">
        <div className="flex items-center gap-3">
          <dt className="flex">
            <Scale className="size-4" aria-hidden="true" />
            <span className="sr-only">Tribunal</span>
          </dt>
          <dd title={processo.tribunal.nome}>{processo.tribunal.sigla}</dd>
        </div>
        <Separador />
        <div className="flex min-w-0 items-center gap-3">
          <dt className="flex">
            <UsersRound className="size-4" aria-hidden="true" />
            <span className="sr-only">Destinatários</span>
          </dt>
          <dd className="min-w-0 break-words">{nomes}</dd>
        </div>
        <Separador />
        <div className="flex shrink-0 items-center gap-3">
          <dt className="flex">
            <History className="size-4" aria-hidden="true" />
            <span className="sr-only">Movimentações</span>
          </dt>
          <dd>{textoAtualizacoes(processo.totalMovimentacoes)}</dd>
        </div>
      </dl>
    </section>
  );
}

function TextoComDestaque({ texto }: { texto: string }) {
  return (
    <p className="text-body-1 whitespace-pre-line">
      {trechosDeTransito(texto).map((trecho, i) =>
        trecho.destaque ? (
          <strong key={i} className="font-bold text-danger">
            {trecho.texto}
          </strong>
        ) : (
          trecho.texto
        ),
      )}
    </p>
  );
}

export function CardMovimentacao({
  movimentacao,
}: {
  movimentacao: Movimentacao;
}) {
  return (
    <article className="-m-px flex flex-col gap-4 rounded-xl border border-border bg-surface p-6 text-text shadow-xs">
      <div className="flex items-start justify-between gap-4">
        <Campo icone={CalendarDays} rotulo="Data">
          <p className="text-body-1">
            {formatarData(movimentacao.dataDisponibilizacao)}
          </p>
        </Campo>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {movimentacao.transitouEmJulgado && <SeloTransito />}
          <BotaoResumir comunicacaoId={movimentacao.id} />
        </div>
      </div>
      <Campo icone={UsersRound} rotulo="Destinatários">
        <p className="min-h-[1.2em] text-body-1">
          {movimentacao.destinatarios.map((d) => d.nome).join(', ')}
        </p>
      </Campo>
      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-2 text-body-2 font-bold text-text-soft">
          <FileText className="size-4 shrink-0" aria-hidden="true" />
          Conteúdo da movimentação
        </span>
        {movimentacao.transitouEmJulgado ? (
          <TextoComDestaque texto={movimentacao.texto} />
        ) : (
          <p className="text-body-1 whitespace-pre-line">
            {movimentacao.texto}
          </p>
        )}
      </div>
    </article>
  );
}

function Linha({ className }: { className: string }) {
  return (
    <span className={`block h-4 rounded-xl bg-neutral-100 ${className}`} />
  );
}

const CARTAO = '-m-px rounded-xl border border-border bg-surface p-6 shadow-xs';

export function SkeletonDetalhe() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando processo"
      className="flex flex-col gap-4"
    >
      <div className={`flex flex-col gap-5 ${CARTAO}`}>
        <Linha className="w-[538px] max-w-full" />
        <Linha className="w-[800px] max-w-full" />
      </div>
      {[0, 1].map((i) => (
        <div key={i} className={`flex flex-col gap-4 ${CARTAO}`}>
          <div className="flex flex-col gap-2">
            <Linha className="w-[160px] max-w-full" />
            <Linha className="w-[207px] max-w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Linha className="w-[260px] max-w-full" />
            <Linha className="w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Linha className="w-[260px] max-w-full" />
            <Linha className="w-full" />
            <Linha className="w-full" />
            <Linha className="w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
