import { Bell, House, PanelLeft, Send } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { NavLink, Outlet, useLocation, useMatch } from 'react-router';
import { logoJuscash } from '../../assets';
import { CONSULTA_MOVEL, useMidia } from '../../lib/useMidia';
import { MenuAvatar } from './MenuAvatar';

const ITEM_MENU =
  'flex h-9 w-10 items-center justify-center rounded-item text-text outline-none';

const ITEM_MENU_EXPANDIDO =
  'flex h-9 w-full items-center gap-2 rounded-item px-3 text-body-2 text-text outline-none';

const ITEM_GAVETA =
  'flex h-8 w-full items-center gap-2 rounded-[5px] px-3 text-body-2 text-text outline-none';

function focaveis(raiz: HTMLElement): HTMLElement[] {
  return [
    ...raiz.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
  ];
}

function GavetaMenu({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const painel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    painel.current?.querySelector<HTMLElement>('a[href]')?.focus();
  }, []);

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      aoFechar();
      return;
    }
    if (evento.key !== 'Tab' || !painel.current) return;
    const lista = focaveis(painel.current);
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

  return (
    <div className="fixed inset-0 z-30 flex">
      <div
        aria-hidden="true"
        data-testid="fundo-gaveta"
        className="absolute inset-0 bg-overlay"
        onClick={aoFechar}
      />
      <div
        ref={painel}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        onKeyDown={aoTeclar}
        tabIndex={-1}
        className="relative flex h-full w-60 flex-col outline-none border-r border-border bg-surface px-4 py-2"
      >
        <nav aria-label="Menu lateral" className="flex flex-col">
          <NavLink
            to="/comunicacoes"
            onClick={aoFechar}
            className={({ isActive }) =>
              `${ITEM_GAVETA} focus-visible:shadow-focus ${isActive ? 'bg-neutral-100' : ''}`
            }
          >
            <House className="size-4" aria-hidden="true" />
            Comunicações
          </NavLink>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className={`${ITEM_GAVETA} cursor-default`}
          >
            <Send className="size-4" aria-hidden="true" />
            Enviar
          </button>
        </nav>
      </div>
    </div>
  );
}

export function AppShell() {
  const noDetalhe = useMatch('/processos/:numero') !== null;
  const movel = useMidia(CONSULTA_MOVEL);
  const [gavetaAberta, setGavetaAberta] = useState(false);
  const { pathname } = useLocation();
  const [contexto, setContexto] = useState({ movel, pathname });
  if (contexto.movel !== movel || contexto.pathname !== pathname) {
    setContexto({ movel, pathname });
    if (gavetaAberta) setGavetaAberta(false);
  }
  const botaoMenu = useRef<HTMLButtonElement>(null);
  const idGaveta = useId();
  const idMenuLateral = useId();
  const [menuExpandido, setMenuExpandido] = useState(false);
  const itemMenu = menuExpandido ? ITEM_MENU_EXPANDIDO : ITEM_MENU;
  const rotulo = menuExpandido ? undefined : 'sr-only';

  function fecharGaveta() {
    setGavetaAberta(false);
    botaoMenu.current?.focus();
  }

  return (
    <div className="flex h-screen flex-col bg-page">
      <header className="flex h-header shrink-0 items-center justify-between border-b border-border bg-surface px-2 py-4 s:p-4">
        <div className="flex items-center gap-2">
          {movel ? (
            <button
              ref={botaoMenu}
              type="button"
              aria-label="Abrir menu"
              aria-expanded={gavetaAberta}
              aria-controls={gavetaAberta ? idGaveta : undefined}
              onClick={() => setGavetaAberta(true)}
              className="flex size-control-sm cursor-pointer items-center justify-center rounded-xl text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus"
            >
              <PanelLeft className="size-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              aria-label={menuExpandido ? 'Recolher menu' : 'Expandir menu'}
              aria-expanded={menuExpandido}
              aria-controls={idMenuLateral}
              onClick={() => setMenuExpandido((atual) => !atual)}
              className="flex size-control-sm cursor-pointer items-center justify-center rounded-xl text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus"
            >
              <PanelLeft className="size-4" aria-hidden="true" />
            </button>
          )}
          {!movel && (
            <div
              role="img"
              aria-label="JusCash"
              className="aspect-(--logo-proporcao) w-[124px] bg-no-repeat"
              style={{
                backgroundImage: `url(${logoJuscash})`,
                backgroundSize: 'var(--logo-bg-size)',
                backgroundPosition: 'var(--logo-bg-position)',
              }}
            />
          )}
          {noDetalhe && (
            <span className="flex h-6 items-center rounded-xl bg-brand-secondary-900 px-2 text-body-2 font-bold text-text-light">
              SIJ
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {noDetalhe && (
            <button
              type="button"
              disabled
              aria-disabled="true"
              aria-label="Notificações"
              className="flex size-control-sm cursor-default items-center justify-center rounded-xl text-text"
            >
              <Bell className="size-4" aria-hidden="true" />
            </button>
          )}
          <MenuAvatar />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {!movel && (
          <nav
            id={idMenuLateral}
            aria-label="Menu lateral"
            className={`flex shrink-0 flex-col border-r border-border bg-surface px-4 py-2 ${menuExpandido ? 'w-60 items-stretch' : 'w-sidebar items-center'}`}
          >
            <NavLink
              to="/comunicacoes"
              title={menuExpandido ? undefined : 'Comunicações'}
              className={({ isActive }) =>
                `${itemMenu} focus-visible:shadow-focus ${isActive ? 'bg-neutral-100' : ''}`
              }
            >
              <House className="size-4 shrink-0" aria-hidden="true" />
              <span className={rotulo}>Comunicações</span>
            </NavLink>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={menuExpandido ? undefined : 'Enviar'}
              className={`${itemMenu} cursor-default`}
            >
              <Send className="size-4 shrink-0" aria-hidden="true" />
              <span className={rotulo}>Enviar</span>
            </button>
          </nav>
        )}

        <div className="min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>

      {movel && gavetaAberta && (
        <GavetaMenu id={idGaveta} aoFechar={fecharGaveta} />
      )}
    </div>
  );
}
