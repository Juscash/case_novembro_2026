import { useQuery } from '@tanstack/react-query';
import { Sparkles, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { buscarResumo, chaveResumo } from '../../lib/resumos';

function focaveis(raiz: HTMLElement): HTMLElement[] {
  return [...raiz.querySelectorAll<HTMLElement>('button:not([disabled])')];
}

export function BotaoResumir({
  comunicacaoId,
  className = '',
}: {
  comunicacaoId: number;
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);

  function fechar() {
    setAberto(false);
    botao.current?.focus();
  }

  return (
    <>
      <button
        ref={botao}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setAberto(true)}
        className={`relative z-10 inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl border border-border px-3 text-body-2 text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus ${className}`}
      >
        <Sparkles className="size-3" aria-hidden="true" />
        Resumir
      </button>
      {aberto &&
        createPortal(
          <ModalResumo comunicacaoId={comunicacaoId} aoFechar={fechar} />,
          document.body,
        )}
    </>
  );
}

export function ModalResumo({
  comunicacaoId,
  aoFechar,
}: {
  comunicacaoId: number;
  aoFechar: () => void;
}) {
  const idTitulo = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const consulta = useQuery({
    queryKey: chaveResumo(comunicacaoId),
    queryFn: ({ signal }) => buscarResumo(comunicacaoId, signal),
    staleTime: Infinity,
  });

  useEffect(() => {
    dialogo.current?.focus();
  }, []);

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      aoFechar();
      return;
    }
    if (evento.key !== 'Tab' || !dialogo.current) return;
    const lista = focaveis(dialogo.current);
    if (lista.length === 0) return;
    const primeiro = lista[0];
    const ultimo = lista[lista.length - 1];
    if (
      evento.shiftKey &&
      (document.activeElement === primeiro ||
        document.activeElement === dialogo.current)
    ) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  let corpo;
  if (consulta.isPending || (consulta.isError && consulta.isFetching)) {
    corpo = (
      <div
        role="status"
        aria-label="Gerando resumo"
        className="flex flex-col gap-3 py-1"
      >
        {['w-full', 'w-full', 'w-11/12', 'w-2/3'].map((largura, i) => (
          <span
            key={i}
            className={`block h-4 rounded-xl bg-neutral-100 ${largura}`}
          />
        ))}
        <span className="sr-only">Gerando resumo…</span>
      </div>
    );
  } else if (consulta.isError) {
    corpo = (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-1">Não foi possível gerar o resumo agora.</p>
        <button
          type="button"
          onClick={() => void consulta.refetch()}
          className="h-9 cursor-pointer rounded-xl border border-border px-4 text-body-2 text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus"
        >
          Tentar novamente
        </button>
      </div>
    );
  } else {
    corpo = (
      <p className="text-body-1 whitespace-pre-line">{consulta.data.resumo}</p>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6">
      <div
        aria-hidden="true"
        data-testid="fundo-modal"
        className="absolute inset-0 bg-overlay"
        onClick={aoFechar}
      />
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        onKeyDown={aoTeclar}
        className="relative flex max-h-[calc(100dvh-93px)] s:max-h-[calc(100dvh-77px)] w-160 max-w-full flex-col rounded-3xl border border-border bg-surface text-text shadow-l outline-none"
      >
        <div className="flex items-start justify-between gap-2 p-6">
          <h2 id={idTitulo} className="text-heading-6 font-bold">
            Resumo com IA
          </h2>
          <button
            type="button"
            aria-label="Fechar"
            onClick={aoFechar}
            className="flex size-6 cursor-pointer items-center justify-center rounded-md text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-6" aria-live="polite">
          {corpo}
        </div>
        <div className="flex items-center justify-between gap-4 p-6">
          <p className="text-body-2 text-text-soft">
            {consulta.data?.estrategia === 'extrativo'
              ? 'Resumo automático com os trechos principais do texto.'
              : ''}
          </p>
          <button
            type="button"
            onClick={aoFechar}
            className="h-9 shrink-0 cursor-pointer rounded-xl border border-border px-4 text-body-2 text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
