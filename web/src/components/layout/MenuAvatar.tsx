import { ChevronDown, LogOut } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { useSessao } from '../../app/sessao/contexto';
import { iniciais } from '../../lib/sessao';

export function MenuAvatar() {
  const { sessao, sair } = useSessao();
  const [aberto, setAberto] = useState(false);
  const idBotao = useId();
  const idMenu = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const itemSair = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (aberto) itemSair.current?.focus();
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    function aoPressionar(evento: PointerEvent) {
      if (!raiz.current?.contains(evento.target as Node)) setAberto(false);
    }
    document.addEventListener('pointerdown', aoPressionar);
    return () => document.removeEventListener('pointerdown', aoPressionar);
  }, [aberto]);

  function fecharDevolvendoFoco() {
    setAberto(false);
    botao.current?.focus();
  }

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape' && aberto) {
      evento.preventDefault();
      fecharDevolvendoFoco();
    }
  }

  function aoPerderFoco(evento: FocusEvent<HTMLDivElement>) {
    if (evento.relatedTarget === null) return;
    if (!raiz.current?.contains(evento.relatedTarget)) {
      setAberto(false);
    }
  }

  const nome = sessao?.nome ?? '';

  return (
    <div
      ref={raiz}
      className="relative"
      onKeyDown={aoTeclar}
      onBlur={aoPerderFoco}
    >
      <button
        ref={botao}
        id={idBotao}
        type="button"
        aria-label={`Conta de ${nome}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? idMenu : undefined}
        onClick={() => setAberto((atual) => !atual)}
        className="flex cursor-pointer items-center gap-1 rounded-full text-text outline-none focus-visible:shadow-focus"
      >
        <span className="flex size-control-sm items-center justify-center rounded-full border border-surface bg-muted text-body-2 font-bold text-text">
          {iniciais(nome)}
        </span>
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>

      {aberto && (
        <div
          id={idMenu}
          role="menu"
          aria-labelledby={idBotao}
          className="absolute top-full right-0 z-10 mt-1 min-w-32 rounded-xl border border-border bg-surface p-1 shadow-m"
        >
          <button
            ref={itemSair}
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              sair();
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-item px-2 py-1.5 text-body-2 text-text outline-none hover:bg-neutral-100 focus-visible:bg-neutral-100"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
