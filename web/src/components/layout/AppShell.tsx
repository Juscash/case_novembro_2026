import { Bell, House, PanelLeft, Send } from 'lucide-react';
import { NavLink, Outlet, useMatch } from 'react-router';
import { logoJuscash } from '../../assets';
import { MenuAvatar } from './MenuAvatar';

const ITEM_MENU =
  'flex h-9 w-10 items-center justify-center rounded-item text-text outline-none';

export function AppShell() {
  const noDetalhe = useMatch('/processos/:numero') !== null;
  return (
    <div className="flex h-screen flex-col bg-page">
      <header className="flex h-header shrink-0 items-center justify-between border-b border-border bg-surface p-4">
        <div className="flex items-center gap-2">
          <span className="flex size-control-sm items-center justify-center rounded-xl text-text">
            <PanelLeft className="size-4" aria-hidden="true" />
          </span>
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
        <nav
          aria-label="Menu lateral"
          className="flex w-sidebar shrink-0 flex-col items-center border-r border-border bg-surface px-4 py-2"
        >
          <NavLink
            to="/comunicacoes"
            aria-label="Comunicações"
            className={({ isActive }) =>
              `${ITEM_MENU} focus-visible:shadow-focus ${isActive ? 'bg-neutral-100' : ''}`
            }
          >
            <House className="size-4" aria-hidden="true" />
          </NavLink>
          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-label="Enviar"
            className={`${ITEM_MENU} cursor-default`}
          >
            <Send className="size-4" aria-hidden="true" />
          </button>
        </nav>

        <div className="min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
