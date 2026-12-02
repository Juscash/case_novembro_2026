import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../../app/Providers';
import { rotas } from '../../app/rotas';
import { lerToken, salvarToken } from '../../lib/sessao';
import { tokenValido } from '../../test/token';

function renderizarEm(url: string, nome = 'Carla Nunes') {
  salvarToken(tokenValido(nome));
  const router = createMemoryRouter(rotas, { initialEntries: [url] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, usuario: userEvent.setup() };
}

const botaoAvatar = () => screen.getByRole('button', { name: /Conta de/ });
const iconePanelLeft = () =>
  document.querySelector('svg.lucide-panel-left')!.parentElement!;
const itemSend = () => screen.getByRole('button', { name: 'Enviar' });

describe('AppShell', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('mostra cabeçalho com logo, menu lateral e o avatar com as iniciais', async () => {
    renderizarEm('/comunicacoes');
    await screen.findByRole('main', { name: 'Comunicações' });

    const cabecalho = screen.getByRole('banner');
    expect(cabecalho).toHaveClass('h-header', 'bg-surface', 'border-b');
    expect(screen.getByRole('img', { name: 'JusCash' })).toHaveClass(
      'w-[124px]',
    );
    expect(screen.getByText('CN')).toHaveClass(
      'size-control-sm',
      'rounded-full',
      'bg-muted',
      'font-bold',
    );
    expect(botaoAvatar()).toHaveAccessibleName('Conta de Carla Nunes');

    const menuLateral = screen.getByRole('navigation', {
      name: 'Menu lateral',
    });
    expect(menuLateral).toHaveClass('w-sidebar', 'border-r');
    expect(screen.queryByText('SIJ')).not.toBeInTheDocument();
  });

  it.each([
    ['Carla Nunes', 'CN'],
    ['Carla de Souza Nunes', 'CN'],
    ['Carla', 'C'],
  ])('iniciais de %j: %s', async (nome, esperado) => {
    renderizarEm('/comunicacoes', nome);
    expect(await screen.findByText(esperado)).toBeInTheDocument();
  });

  it('House fica ativo em /comunicacoes e leva a /comunicacoes', async () => {
    const { router, usuario } = renderizarEm('/processos/1');
    await screen.findByRole('main', { name: 'Processo' });

    const house = screen.getByRole('link', { name: 'Comunicações' });
    expect(house).toHaveAttribute('href', '/comunicacoes');
    expect(house).not.toHaveClass('bg-neutral-100');

    await usuario.click(house);
    await screen.findByRole('main', { name: 'Comunicações' });
    expect(router.state.location.pathname).toBe('/comunicacoes');
    expect(house).toHaveClass('bg-neutral-100');
    expect(house).toHaveAttribute('aria-current', 'page');
  });

  it('Send fica fora da ordem de foco e sem ação', async () => {
    const { router, usuario } = renderizarEm('/comunicacoes');
    await screen.findByRole('main', { name: 'Comunicações' });

    const send = itemSend();
    expect(send.tagName).not.toBe('A');
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(send).toHaveClass('cursor-default');
    expect(send).not.toHaveClass('cursor-pointer');

    const focados: Element[] = [];
    for (let i = 0; i < 4; i++) {
      await usuario.tab();
      if (document.activeElement) focados.push(document.activeElement);
    }
    expect(focados).toContain(botaoAvatar());
    expect(focados).toContain(
      screen.getByRole('link', { name: 'Comunicações' }),
    );
    expect(focados).not.toContain(send);

    await usuario.click(send);
    expect(router.state.location.pathname).toBe('/comunicacoes');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  describe('PanelLeft no desktop', () => {
    it('começa recolhido: só ícones, com os nomes acessíveis e as dicas', async () => {
      renderizarEm('/comunicacoes');
      await screen.findByRole('main', { name: 'Comunicações' });

      const panel = iconePanelLeft();
      expect(panel.tagName).toBe('BUTTON');
      expect(panel).toHaveAccessibleName('Expandir menu');
      expect(panel).toHaveAttribute('aria-expanded', 'false');
      expect(panel.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

      const menuLateral = screen.getByRole('navigation', {
        name: 'Menu lateral',
      });
      expect(panel).toHaveAttribute('aria-controls', menuLateral.id);
      expect(menuLateral).toHaveClass('w-sidebar');
      expect(within(menuLateral).getByText('Comunicações')).toHaveClass(
        'sr-only',
      );
      expect(within(menuLateral).getByText('Enviar')).toHaveClass('sr-only');
      expect(
        screen.getByRole('link', { name: 'Comunicações' }),
      ).toHaveAttribute('title', 'Comunicações');
    });

    it('expande mostrando os rótulos e recolhe de novo, pelo mouse e pelo teclado', async () => {
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('main', { name: 'Comunicações' });
      const menuLateral = screen.getByRole('navigation', {
        name: 'Menu lateral',
      });

      await usuario.click(
        screen.getByRole('button', { name: 'Expandir menu' }),
      );
      const recolher = screen.getByRole('button', { name: 'Recolher menu' });
      expect(recolher).toHaveAttribute('aria-expanded', 'true');
      expect(menuLateral).toHaveClass('w-60');
      expect(menuLateral).not.toHaveClass('w-sidebar');
      expect(within(menuLateral).getByText('Comunicações')).not.toHaveClass(
        'sr-only',
      );
      expect(within(menuLateral).getByText('Enviar')).not.toHaveClass(
        'sr-only',
      );
      const house = screen.getByRole('link', { name: 'Comunicações' });
      expect(house).not.toHaveAttribute('title');
      expect(house).toHaveClass('bg-neutral-100');
      expect(itemSend()).toHaveAttribute('aria-disabled', 'true');

      recolher.focus();
      await usuario.keyboard('{Enter}');
      expect(
        screen.getByRole('button', { name: 'Expandir menu' }),
      ).toHaveAttribute('aria-expanded', 'false');
      expect(menuLateral).toHaveClass('w-sidebar');
      expect(within(menuLateral).getByText('Comunicações')).toHaveClass(
        'sr-only',
      );
      expect(router.state.location.pathname).toBe('/comunicacoes');
    });

    it('o menu continua expandido ao navegar', async () => {
      const { usuario } = renderizarEm('/processos/1');
      await screen.findByRole('main', { name: 'Processo' });

      await usuario.click(
        screen.getByRole('button', { name: 'Expandir menu' }),
      );
      await usuario.click(screen.getByRole('link', { name: 'Comunicações' }));
      await screen.findByRole('main', { name: 'Comunicações' });

      expect(
        screen.getByRole('button', { name: 'Recolher menu' }),
      ).toHaveAttribute('aria-expanded', 'true');
      expect(
        screen.getByRole('navigation', { name: 'Menu lateral' }),
      ).toHaveClass('w-60');
    });
  });

  describe('menu do avatar', () => {
    it('abre com o mouse, com aria-expanded e foco em "Sair"; fecha ao clicar fora', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('main', { name: 'Comunicações' });

      expect(botaoAvatar()).toHaveAttribute('aria-haspopup', 'menu');
      expect(botaoAvatar()).toHaveAttribute('aria-expanded', 'false');

      await usuario.click(botaoAvatar());
      const menu = screen.getByRole('menu');
      expect(menu).toHaveClass(
        'shadow-m',
        'rounded-xl',
        'bg-surface',
        'border-border',
      );
      expect(botaoAvatar()).toHaveAttribute('aria-expanded', 'true');
      expect(botaoAvatar()).toHaveAttribute('aria-controls', menu.id);
      const sair = screen.getByRole('menuitem', { name: 'Sair' });
      expect(sair).toHaveFocus();
      expect(sair.querySelector('svg.lucide-log-out')).toHaveAttribute(
        'aria-hidden',
        'true',
      );

      await usuario.click(screen.getByRole('main', { name: 'Comunicações' }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(botaoAvatar()).toHaveAttribute('aria-expanded', 'false');
    });

    it('no Safari/Firefox do macOS (clique sem foco no botão), clicar no avatar fecha o menu', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('main', { name: 'Comunicações' });

      await usuario.click(botaoAvatar());
      const sair = screen.getByRole('menuitem', { name: 'Sair' });
      fireEvent.blur(sair, { relatedTarget: null });
      fireEvent.click(botaoAvatar());

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(botaoAvatar()).toHaveAttribute('aria-expanded', 'false');
    });

    it('clicar de novo no avatar fecha o menu', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('main', { name: 'Comunicações' });

      await usuario.click(botaoAvatar());
      await usuario.click(botaoAvatar());
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it.each([['{Enter}'], [' ']])(
      'abre pelo teclado (%j) com foco em "Sair"; Esc fecha e devolve o foco',
      async (tecla) => {
        const { usuario } = renderizarEm('/comunicacoes');
        await screen.findByRole('main', { name: 'Comunicações' });

        botaoAvatar().focus();
        await usuario.keyboard(tecla);
        expect(screen.getByRole('menuitem', { name: 'Sair' })).toHaveFocus();

        await usuario.keyboard('{Escape}');
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
        expect(botaoAvatar()).toHaveFocus();
        expect(botaoAvatar()).toHaveAttribute('aria-expanded', 'false');
      },
    );

    it('Tab para fora do menu o fecha', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('main', { name: 'Comunicações' });

      botaoAvatar().focus();
      await usuario.keyboard('{Enter}');
      await usuario.tab();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('"Sair" pelo teclado apaga o token, limpa o cache e vai para /login sem aviso', async () => {
      const limpezas = vi.spyOn(QueryClient.prototype, 'clear');
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('main', { name: 'Comunicações' });

      botaoAvatar().focus();
      await usuario.keyboard('{Enter}');
      await usuario.keyboard('{Enter}');

      expect(
        await screen.findByRole('main', { name: 'Login' }),
      ).toBeInTheDocument();
      expect(lerToken()).toBeNull();
      expect(limpezas).toHaveBeenCalledTimes(1);
      expect(router.state.location.pathname).toBe('/login');
      expect(router.state.location.state).toBeNull();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});
