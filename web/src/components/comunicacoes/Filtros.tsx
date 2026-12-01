import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronsUpDown, Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { DateRange } from 'react-day-picker';
import {
  dataParaIso,
  formatarData,
  isoParaData,
  normalizarNumeroProcesso,
  type Filtros,
} from '../../lib/comunicacoes';
import { buscarTribunais } from '../../lib/tribunais';
import { Input } from '../ui/Input';
import { Calendario } from './Calendario';

export const MENSAGEM_NUMERO_INVALIDO =
  'Informe o número completo do processo.';
const ESPERA_BUSCA_MS = 400;

type AoMudar = (mudanca: Partial<Filtros>) => void;

function BuscaProcesso({
  valor,
  aoMudar,
}: {
  valor: string | undefined;
  aoMudar: AoMudar;
}) {
  const idErro = useId();
  const [texto, setTexto] = useState(valor ?? '');
  const [erro, setErro] = useState(false);
  const [origem, setOrigem] = useState(valor);
  if (valor !== origem) {
    setOrigem(valor);
    setTexto(valor ?? '');
    setErro(false);
  }

  function aplicar(entrada: string) {
    const limpo = entrada.trim();
    if (limpo === '') {
      setErro(false);
      if (valor !== undefined) aoMudar({ numeroProcesso: undefined });
      return;
    }
    const normalizado = normalizarNumeroProcesso(limpo);
    if (!normalizado) {
      setErro(true);
      return;
    }
    setErro(false);
    if (normalizado !== valor) aoMudar({ numeroProcesso: normalizado });
  }

  const aplicarRef = useRef(aplicar);
  useEffect(() => {
    aplicarRef.current = aplicar;
  });
  const ultimoAplicado = useRef(texto);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => {
    if (texto === ultimoAplicado.current) return;
    temporizador.current = setTimeout(() => {
      ultimoAplicado.current = texto;
      aplicarRef.current(texto);
    }, ESPERA_BUSCA_MS);
    return () => clearTimeout(temporizador.current);
  }, [texto]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 flex size-5 -translate-y-1/2 items-center justify-center text-text">
          <Search className="size-4" aria-hidden="true" />
        </span>
        <Input
          type="text"
          inputMode="numeric"
          aria-label="Buscar por número do processo"
          placeholder="Buscar por número do processo"
          value={texto}
          aria-invalid={erro || undefined}
          aria-describedby={erro ? idErro : undefined}
          className="pl-10"
          onChange={(evento) => {
            setTexto(evento.target.value);
            if (erro) setErro(false);
          }}
          onKeyDown={(evento) => {
            if (evento.key !== 'Enter') return;
            evento.preventDefault();
            clearTimeout(temporizador.current);
            ultimoAplicado.current = texto;
            aplicar(texto);
          }}
        />
      </div>
      {erro && (
        <p id={idErro} role="alert" className="text-body-2 text-danger">
          {MENSAGEM_NUMERO_INVALIDO}
        </p>
      )}
    </div>
  );
}

function SeletorTribunal({
  valor,
  aoMudar,
}: {
  valor: string | undefined;
  aoMudar: AoMudar;
}) {
  const { data: tribunais = [] } = useQuery({
    queryKey: ['tribunais'],
    queryFn: ({ signal }) => buscarTribunais(signal),
    staleTime: Infinity,
  });

  return (
    <div className="relative flex h-control w-full shrink-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface py-2 pr-2 pl-3 has-[select:focus-visible]:shadow-focus m:w-auto m:justify-start">
      <span
        className={`text-body-2 whitespace-nowrap ${valor ? 'text-text' : 'text-text-soft'}`}
        aria-hidden="true"
      >
        {valor ?? 'Selecione um tribunal'}
      </span>
      <ChevronsUpDown
        className="size-4 shrink-0 text-text"
        aria-hidden="true"
      />
      <select
        aria-label="Tribunal"
        value={valor ?? ''}
        onChange={(evento) =>
          aoMudar({ tribunal: evento.target.value || undefined })
        }
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="">Todos</option>
        {valor && !tribunais.some((t) => t.sigla === valor) && (
          <option value={valor}>{valor}</option>
        )}
        {tribunais.map((tribunal) => (
          <option key={tribunal.sigla} value={tribunal.sigla}>
            {tribunal.sigla} — {tribunal.nome}
          </option>
        ))}
      </select>
    </div>
  );
}

function focaveis(raiz: HTMLElement): HTMLElement[] {
  return [
    ...raiz.querySelectorAll<HTMLElement>(
      'button:not([disabled]):not([tabindex="-1"]), [tabindex="0"]',
    ),
  ];
}

function SeletorPeriodo({
  inicio,
  fim,
  aoMudar,
}: {
  inicio: string | undefined;
  fim: string | undefined;
  aoMudar: AoMudar;
}) {
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<Date | undefined>();
  const raiz = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const idPopover = useId();

  const aplicado: DateRange | undefined =
    inicio && fim
      ? { from: isoParaData(inicio), to: isoParaData(fim) }
      : undefined;
  const selecionado: DateRange | undefined = rascunho
    ? { from: rascunho, to: rascunho }
    : aplicado;

  const referencia = aplicado?.to ?? new Date();
  const mesInicial = new Date(
    referencia.getFullYear(),
    referencia.getMonth() - 1,
    1,
  );

  function fechar(devolverFoco: boolean) {
    setAberto(false);
    setRascunho(undefined);
    if (devolverFoco) gatilho.current?.focus();
  }

  function aoClicarDia(dia: Date) {
    if (!rascunho) {
      setRascunho(dia);
      return;
    }
    const [de, ate] = dia < rascunho ? [dia, rascunho] : [rascunho, dia];
    aoMudar({ dataInicio: dataParaIso(de), dataFim: dataParaIso(ate) });
    fechar(true);
  }

  useEffect(() => {
    if (!aberto) return;
    function aoPressionar(evento: PointerEvent) {
      if (raiz.current?.contains(evento.target as Node)) return;
      setAberto(false);
      setRascunho(undefined);
    }
    document.addEventListener('pointerdown', aoPressionar);
    return () => document.removeEventListener('pointerdown', aoPressionar);
  }, [aberto]);

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      fechar(true);
      return;
    }
    if (evento.key !== 'Tab' || !popover.current) return;
    const lista = focaveis(popover.current);
    if (lista.length === 0) return;
    const primeiro = lista[0];
    const ultimo = lista[lista.length - 1];
    if (evento.shiftKey && document.activeElement === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  const texto =
    inicio && fim
      ? `${formatarData(inicio)} - ${formatarData(fim)}`
      : 'Data inicial - Data final';

  return (
    <div ref={raiz} className="relative w-full shrink-0 m:w-auto">
      <div className="flex h-control items-center rounded-xl border border-border bg-surface">
        <button
          ref={gatilho}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={aberto}
          aria-controls={aberto ? idPopover : undefined}
          aria-label={`Período: ${texto}`}
          onClick={() => (aberto ? fechar(false) : setAberto(true))}
          className={`flex h-full flex-1 cursor-pointer items-center gap-2 rounded-xl py-2 pl-3 text-body-2 whitespace-nowrap outline-none m:flex-none focus-visible:shadow-focus ${inicio && fim ? 'pr-1 text-text' : 'pr-3 text-text-soft'}`}
        >
          <span className="flex size-5 items-center justify-center text-text">
            <CalendarDays className="size-4" aria-hidden="true" />
          </span>
          {texto}
        </button>
        {inicio && fim && (
          <button
            type="button"
            aria-label="Limpar período"
            onClick={() => {
              aoMudar({ dataInicio: undefined, dataFim: undefined });
              fechar(true);
            }}
            className="mr-2 flex size-5 cursor-pointer items-center justify-center rounded-md text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {aberto && (
        <div
          ref={popover}
          id={idPopover}
          role="dialog"
          aria-modal="true"
          aria-label="Escolher período"
          onKeyDown={aoTeclar}
          className="absolute top-full right-px z-20 mt-px max-w-[calc(100vw-48px)] rounded-xl border border-border bg-surface p-3.5 shadow-m"
        >
          <Calendario
            selecionado={selecionado}
            mesInicial={mesInicial}
            aoClicarDia={aoClicarDia}
          />
        </div>
      )}
    </div>
  );
}

export function FiltrosComunicacoes({
  filtros,
  aoMudar,
}: {
  filtros: Filtros;
  aoMudar: AoMudar;
}) {
  return (
    <section
      aria-label="Filtros"
      className="-m-px flex flex-col gap-4 rounded-xl border border-border bg-surface p-6 shadow-xs m:flex-row m:items-start"
    >
      <BuscaProcesso valor={filtros.numeroProcesso} aoMudar={aoMudar} />
      <SeletorTribunal valor={filtros.tribunal} aoMudar={aoMudar} />
      <SeletorPeriodo
        inicio={filtros.dataInicio}
        fim={filtros.dataFim}
        aoMudar={aoMudar}
      />
    </section>
  );
}
