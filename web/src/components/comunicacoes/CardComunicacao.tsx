import {
  CalendarDays,
  FileText,
  Gavel,
  Info,
  Scale,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatarData, type Comunicacao } from '../../lib/comunicacoes';
import { BotaoResumir } from './Resumo';

export function Campo({
  icone: Icone,
  rotulo,
  children,
}: {
  icone: LucideIcon;
  rotulo: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="flex items-center gap-1 text-body-2 font-bold text-text-soft">
        <Icone className="size-4 shrink-0" aria-hidden="true" />
        {rotulo}
      </span>
      {children}
    </div>
  );
}

export function CardComunicacao({ comunicacao }: { comunicacao: Comunicacao }) {
  const { processo } = comunicacao;
  const idConteudo = useId();
  const conteudo = useRef<HTMLParagraphElement>(null);
  const [expandido, setExpandido] = useState(false);
  const [transborda, setTransborda] = useState(false);

  useEffect(() => {
    const paragrafo = conteudo.current;
    if (!paragrafo || expandido) return;
    const observador = new ResizeObserver(() => {
      setTransborda(paragrafo.scrollHeight > paragrafo.clientHeight);
    });
    observador.observe(paragrafo);
    return () => observador.disconnect();
  }, [expandido, comunicacao.texto]);

  return (
    <article className="relative -m-px flex flex-col gap-4 rounded-xl border border-border bg-surface p-6 text-text shadow-xs hover:shadow-m has-[a:focus-visible]:shadow-focus">
      <BotaoResumir
        comunicacaoId={comunicacao.id}
        className="self-start s:absolute s:top-6 s:right-6"
      />
      <div className="grid grid-cols-1 gap-4 s:grid-cols-2">
        <Campo icone={Scale} rotulo="Processo">
          <h2 className="text-body-1">
            <Link
              to={`/processos/${encodeURIComponent(processo.numeroMascara)}`}
              className="outline-none after:absolute after:inset-0 after:rounded-xl"
            >
              {processo.numeroMascara} - {processo.classe}
            </Link>
          </h2>
        </Campo>
        <Campo icone={CalendarDays} rotulo="Data">
          <p className="text-body-1">
            {formatarData(comunicacao.dataDisponibilizacao)}
          </p>
        </Campo>
      </div>

      <div className="grid grid-cols-1 gap-4 s:grid-cols-2">
        <Campo icone={Gavel} rotulo="Tribunal">
          <p className="text-body-1">{comunicacao.siglaTribunal}</p>
        </Campo>
        <Campo icone={Info} rotulo="Tipo da comunicação">
          <p className="text-body-1">{comunicacao.tipoComunicacao}</p>
        </Campo>
      </div>

      <Campo icone={UsersRound} rotulo="Destinatários">
        <p className="min-h-[1.2em] text-body-1">
          {comunicacao.destinatarios.map((d) => d.nome).join(', ')}
        </p>
      </Campo>

      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-2 text-body-2 font-bold text-text-soft">
          <FileText className="size-4 shrink-0" aria-hidden="true" />
          Conteúdo
        </span>
        <p
          ref={conteudo}
          id={idConteudo}
          className={`text-body-1 ${expandido ? '' : 'line-clamp-3'}`}
        >
          {comunicacao.texto}
        </p>
        {(transborda || expandido) && (
          <button
            type="button"
            aria-expanded={expandido}
            aria-controls={idConteudo}
            onClick={() => setExpandido((atual) => !atual)}
            className="relative z-10 cursor-pointer self-start rounded-md text-body-2 font-bold text-link outline-none hover:underline focus-visible:shadow-focus"
          >
            {expandido ? 'Ler menos' : 'Ler mais'}
          </button>
        )}
      </div>
    </article>
  );
}
