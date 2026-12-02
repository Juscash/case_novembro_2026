import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../../app/Providers';
import { rotas } from '../../app/rotas';
import { salvarToken } from '../../lib/sessao';
import {
  CONSULTA_CALENDARIO_ESTREITO,
  CONSULTA_MOVEL,
  CONSULTA_SEM_FOTO,
} from '../../lib/useMidia';
import { tokenValido } from '../../test/token';

function simularLargura(consultas: string[]) {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consultas.includes(consulta),
    media: consulta,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const json = (corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status: 200 });

function renderizarEm(url: string, logado = true) {
  if (logado) salvarToken(tokenValido());
  vi.spyOn(globalThis, 'fetch').mockImplementation((entrada) => {
    const caminho = new URL(entrada instanceof Request ? entrada.url : entrada)
      .pathname;
    return Promise.resolve(
      json(
        caminho.endsWith('/tribunais')
          ? []
          : { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 },
      ),
    );
  });
  const router = createMemoryRouter(rotas, { initialEntries: [url] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, usuario: userEvent.setup() };
}

describe('Responsividade (3.9)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('abaixo de 768px', () => {
    beforeEach(() => {
      simularLargura([CONSULTA_MOVEL, CONSULTA_SEM_FOTO]);
    });

    it('o cabeçalho fica sem o logo e sem o menu lateral; o PanelLeft abre a gaveta', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByText('Nenhuma comunicação encontrada');

      const cabecalho = screen.getByRole('banner');
      expect(
        within(cabecalho).queryByRole('img', { name: 'JusCash' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: 'Menu lateral' }),
      ).not.toBeInTheDocument();

      const botao = within(cabecalho).getByRole('button', {
        name: 'Abrir menu',
      });
      expect(botao).toHaveAttribute('aria-expanded', 'false');
      await usuario.click(botao);

      const gaveta = screen.getByRole('dialog', { name: 'Menu' });
      expect(gaveta).toHaveAttribute('aria-modal', 'true');
      expect(botao).toHaveAttribute('aria-expanded', 'true');
      const link = within(gaveta).getByRole('link', { name: 'Comunicações' });
      expect(link).toHaveFocus();
      expect(
        within(gaveta).getByRole('button', { name: 'Enviar' }),
      ).toBeDisabled();
    });

    it('Esc fecha a gaveta e devolve o foco ao botão', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByText('Nenhuma comunicação encontrada');
      await usuario.click(screen.getByRole('button', { name: 'Abrir menu' }));

      await usuario.keyboard('{Escape}');

      expect(
        screen.queryByRole('dialog', { name: 'Menu' }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Abrir menu' })).toHaveFocus();
    });

    it('clicar no fundo ou num item fecha a gaveta', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByText('Nenhuma comunicação encontrada');

      await usuario.click(screen.getByRole('button', { name: 'Abrir menu' }));
      await usuario.click(screen.getByTestId('fundo-gaveta'));
      expect(
        screen.queryByRole('dialog', { name: 'Menu' }),
      ).not.toBeInTheDocument();

      await usuario.click(screen.getByRole('button', { name: 'Abrir menu' }));
      await usuario.click(
        within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', {
          name: 'Comunicações',
        }),
      );
      expect(
        screen.queryByRole('dialog', { name: 'Menu' }),
      ).not.toBeInTheDocument();
    });

    it('o foco fica preso na gaveta com Tab e Shift+Tab', async () => {
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByText('Nenhuma comunicação encontrada');
      await usuario.click(screen.getByRole('button', { name: 'Abrir menu' }));
      const gaveta = screen.getByRole('dialog', { name: 'Menu' });

      for (let i = 0; i < 3; i++) {
        await usuario.tab();
        expect(gaveta.contains(document.activeElement)).toBe(true);
        await usuario.tab({ shift: true });
        expect(gaveta.contains(document.activeElement)).toBe(true);
      }
    });

    it('o login fica em uma coluna, sem foto, com o logo marinho e o slogan acima do card', async () => {
      renderizarEm('/login', false);
      const principal = await screen.findByRole('main', { name: 'Login' });
      expect(
        within(principal).getAllByRole('img', { name: 'JusCash' }),
      ).toHaveLength(1);
      expect(
        within(principal).getByText(
          'Antecipe honorários advocatícios com a JusCash',
        ),
      ).toHaveClass('text-text');
    });
  });

  describe('a partir de 768px', () => {
    it('o PanelLeft expande o menu lateral em vez de abrir a gaveta (sem matchMedia, vale o desktop)', async () => {
      renderizarEm('/comunicacoes');
      await screen.findByText('Nenhuma comunicação encontrada');
      expect(
        screen.queryByRole('button', { name: 'Abrir menu' }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Expandir menu' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('navigation', { name: 'Menu lateral' }),
      ).toBeInTheDocument();
    });

    it('a partir de 1024px, o login tem a foto e o logo claro', async () => {
      simularLargura([]);
      renderizarEm('/login', false);
      const principal = await screen.findByRole('main', { name: 'Login' });
      expect(
        within(principal).getByText(
          'Antecipe honorários advocatícios com a JusCash',
        ),
      ).toHaveClass('text-text-light');
    });
  });

  it('o layout troca quando a largura muda, e a gaveta aberta não reaparece sozinha', async () => {
    let estreito = true;
    const ouvintes = new Set<() => void>();
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      get matches() {
        return estreito && consulta === CONSULTA_MOVEL;
      },
      media: consulta,
      addEventListener: (_: string, ouvinte: () => void) =>
        ouvintes.add(ouvinte),
      removeEventListener: (_: string, ouvinte: () => void) =>
        ouvintes.delete(ouvinte),
    }));
    const mudarLargura = (novo: boolean) =>
      act(() => {
        estreito = novo;
        ouvintes.forEach((ouvinte) => ouvinte());
      });
    const { usuario } = renderizarEm('/comunicacoes');
    await screen.findByText('Nenhuma comunicação encontrada');

    await usuario.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();

    mudarLargura(false);
    expect(
      screen.queryByRole('dialog', { name: 'Menu' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Abrir menu' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Menu lateral' }),
    ).toBeInTheDocument();

    mudarLargura(true);
    expect(screen.getByRole('button', { name: 'Abrir menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(
      screen.queryByRole('dialog', { name: 'Menu' }),
    ).not.toBeInTheDocument();
  });

  it('a gaveta aberta fecha quando a rota muda por fora dela (Voltar do navegador)', async () => {
    simularLargura([CONSULTA_MOVEL, CONSULTA_SEM_FOTO]);
    const { router, usuario } = renderizarEm('/processos/1');
    await usuario.click(
      await screen.findByRole('button', { name: 'Abrir menu' }),
    );
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();

    await act(() => router.navigate('/comunicacoes'));

    expect(
      await screen.findByText('Nenhuma comunicação encontrada'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: 'Menu' }),
    ).not.toBeInTheDocument();
  });

  it('na troca de largura, o texto digitado e o período aberto continuam; o calendário vai para o mês da data final', async () => {
    let largura = 1024;
    const ouvintes = new Set<() => void>();
    const limites: Record<string, number> = {
      [CONSULTA_MOVEL]: 768,
      [CONSULTA_SEM_FOTO]: 1024,
      [CONSULTA_CALENDARIO_ESTREITO]: 640,
    };
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      get matches() {
        return largura < limites[consulta];
      },
      media: consulta,
      addEventListener: (_: string, ouvinte: () => void) =>
        ouvintes.add(ouvinte),
      removeEventListener: (_: string, ouvinte: () => void) =>
        ouvintes.delete(ouvinte),
    }));
    const mudarLargura = (nova: number) =>
      act(() => {
        largura = nova;
        ouvintes.forEach((ouvinte) => ouvinte());
      });
    const { usuario } = renderizarEm(
      '/comunicacoes?dataInicio=2025-02-01&dataFim=2025-02-20',
    );
    await screen.findByText('Nenhuma comunicação encontrada');
    const campo = screen.getByRole('textbox', {
      name: 'Buscar por número do processo',
    });
    await usuario.type(campo, '123');
    await usuario.click(screen.getByRole('button', { name: /^Período/ }));
    const dialogo = await screen.findByRole('dialog', {
      name: 'Escolher período',
    });
    expect(within(dialogo).getAllByRole('grid')).toHaveLength(2);
    expect(within(dialogo).getByText('Janeiro 2025')).toBeInTheDocument();

    mudarLargura(430);

    expect(
      screen.getByRole('textbox', { name: 'Buscar por número do processo' }),
    ).toHaveValue('123');
    const aberto = screen.getByRole('dialog', { name: 'Escolher período' });
    expect(within(aberto).getAllByRole('grid')).toHaveLength(1);
    expect(within(aberto).getByText('Fevereiro 2025')).toBeInTheDocument();
  });

  it('abaixo de 640px, o calendário mostra 1 mês: o da data final', async () => {
    simularLargura([
      CONSULTA_CALENDARIO_ESTREITO,
      CONSULTA_MOVEL,
      CONSULTA_SEM_FOTO,
    ]);
    const { usuario } = renderizarEm(
      '/comunicacoes?dataInicio=2025-02-01&dataFim=2025-02-20',
    );
    await screen.findByText('Nenhuma comunicação encontrada');

    await usuario.click(screen.getByRole('button', { name: /^Período/ }));

    await waitFor(() =>
      expect(
        within(
          screen.getByRole('dialog', { name: 'Escolher período' }),
        ).getAllByRole('grid'),
      ).toHaveLength(1),
    );
    const dialogo = screen.getByRole('dialog', { name: 'Escolher período' });
    expect(within(dialogo).getByText('Fevereiro 2025')).toBeInTheDocument();
    expect(within(dialogo).queryByText('Janeiro 2025')).not.toBeInTheDocument();
  });
});
