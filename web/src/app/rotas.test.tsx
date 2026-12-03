import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createMemoryRouter,
  RouterProvider,
  type InitialEntry,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lerToken, salvarToken } from '../lib/sessao';
import { criarToken, tokenValido } from '../test/token';
import { Providers } from './Providers';
import { rotas } from './rotas';

function renderizarEm(entradas: InitialEntry[], indiceInicial?: number) {
  const router = createMemoryRouter(rotas, {
    initialEntries: entradas,
    initialIndex: indiceInicial,
  });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, usuario: userEvent.setup() };
}

const caminhoAtual = (router: ReturnType<typeof createMemoryRouter>) => {
  const { pathname, search, hash } = router.state.location;
  return pathname + search + hash;
};

async function entrarPeloFormulario(
  usuario: ReturnType<typeof userEvent.setup>,
) {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ accessToken: tokenValido() }), {
      status: 200,
    }),
  );
  await usuario.type(screen.getByLabelText('E-mail'), 'carla@exemplo.com');
  await usuario.type(screen.getByLabelText('Senha'), 'segredo123');
  await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('rotas', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', '');
  });

  describe('sem sessão', () => {
    it.each([
      ['/comunicacoes'],
      ['/processos/x'],
      ['/'],
      ['/qualquer'],
      ['/nao-existe/abc'],
    ])('%s redireciona para /login (replace)', async (url) => {
      const { router } = renderizarEm([url]);
      expect(
        await screen.findByRole('main', { name: 'Login' }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/login');
      expect(router.state.historyAction).toBe('REPLACE');
      expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    });

    it.each([
      ['/login', 'Login'],
      ['/cadastro', 'Cadastro'],
    ])('%s abre normalmente', async (url, nome) => {
      const { router } = renderizarEm([url]);
      expect(
        await screen.findByRole('main', { name: nome }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(url);
    });

    it('leva o destino da rota protegida no state de /login', async () => {
      const { router } = renderizarEm(['/processos/123?pagina=2#mov']);
      await screen.findByRole('main', { name: 'Login' });
      expect(router.state.location.state).toEqual({
        destino: '/processos/123?pagina=2#mov',
      });
    });

    it.each([
      ['ilegível', 'nao-e-um-jwt'],
      ['sem nome', criarToken({ sub: '1', exp: 9999999999 })],
      ['vencido', criarToken({ nome: 'Carla Nunes', exp: 1 })],
    ])('token %s conta como sem sessão e é apagado', async (_caso, token) => {
      salvarToken(token);
      const { router } = renderizarEm(['/comunicacoes']);
      expect(
        await screen.findByRole('main', { name: 'Login' }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/login');
      expect(lerToken()).toBeNull();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('com sessão', () => {
    beforeEach(() => {
      salvarToken(tokenValido());
    });

    it.each([['/login'], ['/cadastro']])(
      '%s redireciona para /comunicacoes (replace)',
      async (url) => {
        const { router } = renderizarEm([url]);
        expect(
          await screen.findByRole('main', { name: 'Comunicações' }),
        ).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/comunicacoes');
        expect(router.state.historyAction).toBe('REPLACE');
      },
    );

    it.each([['/'], ['/nao-existe/abc']])(
      '%s vai para /comunicacoes dentro do AppShell, com as iniciais',
      async (url) => {
        const { router } = renderizarEm([url]);
        expect(
          await screen.findByRole('main', { name: 'Comunicações' }),
        ).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/comunicacoes');
        expect(screen.getByRole('banner')).toBeInTheDocument();
        expect(screen.getByText('CN')).toBeInTheDocument();
      },
    );

    it('monta o detalhe com o número do processo da URL, dentro do AppShell', async () => {
      renderizarEm(['/processos/0000000-00.0000.0.00.0000']);
      const pagina = await screen.findByRole('main', { name: 'Processo' });
      expect(pagina).toHaveAttribute(
        'data-numero',
        '0000000-00.0000.0.00.0000',
      );
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });
  });

  describe('retorno à rota pedida', () => {
    it('sem destino, o login leva a /comunicacoes com o AppShell', async () => {
      const { router, usuario } = renderizarEm(['/login']);
      await entrarPeloFormulario(usuario);

      expect(
        await screen.findByRole('main', { name: 'Comunicações' }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/comunicacoes');
      expect(router.state.historyAction).toBe('REPLACE');
      expect(screen.getByText('CN')).toBeInTheDocument();
    });

    it('volta à rota pedida com pathname, query string e hash', async () => {
      const { router, usuario } = renderizarEm(['/processos/123?pagina=2#mov']);
      await screen.findByRole('main', { name: 'Login' });

      await entrarPeloFormulario(usuario);

      const pagina = await screen.findByRole('main', { name: 'Processo' });
      expect(pagina).toHaveAttribute('data-numero', '123');
      expect(caminhoAtual(router)).toBe('/processos/123?pagina=2#mov');
      expect(router.state.historyAction).toBe('REPLACE');
    });

    it('o destino convive com o aviso de conta criada', async () => {
      const { router, usuario } = renderizarEm([
        {
          pathname: '/login',
          state: { contaCriada: true, destino: '/processos/9?x=1' },
        },
      ]);
      expect(screen.getByRole('status')).toBeInTheDocument();
      await waitFor(() =>
        expect(router.state.location.state).toEqual({
          destino: '/processos/9?x=1',
        }),
      );

      await entrarPeloFormulario(usuario);
      await screen.findByRole('main', { name: 'Processo' });
      expect(caminhoAtual(router)).toBe('/processos/9?x=1');
    });

    it.each([
      ['//externo.com'],
      ['https://externo.com'],
      ['/\\externo'],
      ['/a\\b'],
      ['/\t/externo'],
      ['/x\n'],
      ['/login'],
      ['/cadastro?x=1'],
      [42],
      [{ pathname: '/processos/1' }],
    ])('destino inválido %j leva a /comunicacoes', async (destino) => {
      const { router, usuario } = renderizarEm([
        { pathname: '/login', state: { destino } },
      ]);
      await entrarPeloFormulario(usuario);

      expect(
        await screen.findByRole('main', { name: 'Comunicações' }),
      ).toBeInTheDocument();
      expect(caminhoAtual(router)).toBe('/comunicacoes');
    });
  });

  describe('Sair', () => {
    it('vai para /login sem destino e o "Voltar" não reabre a área logada', async () => {
      salvarToken(tokenValido());
      const { router, usuario } = renderizarEm(
        ['/cadastro', '/processos/1?x=1'],
        1,
      );
      await screen.findByRole('main', { name: 'Processo' });

      await usuario.click(screen.getByRole('button', { name: /Conta de/ }));
      await usuario.click(screen.getByRole('menuitem', { name: 'Sair' }));

      expect(
        await screen.findByRole('main', { name: 'Login' }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/login');
      expect(router.state.location.state).toBeNull();
      expect(router.state.historyAction).toBe('REPLACE');
      expect(lerToken()).toBeNull();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();

      const visitadas: string[] = [];
      const cancelar = router.subscribe((estado) =>
        visitadas.push(estado.location.pathname),
      );
      await router.navigate(-1);
      expect(
        await screen.findByRole('main', { name: 'Cadastro' }),
      ).toBeInTheDocument();
      cancelar();
      expect(router.state.location.pathname).toBe('/cadastro');
      expect(visitadas).not.toContain('/processos/1');
      expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    });

    it('depois de sair, uma rota protegida aberta direto leva o destino e o login volta a ela', async () => {
      salvarToken(tokenValido());
      const { router, usuario } = renderizarEm(['/comunicacoes']);
      await screen.findByRole('main', { name: 'Comunicações' });

      await usuario.click(screen.getByRole('button', { name: /Conta de/ }));
      await usuario.click(screen.getByRole('menuitem', { name: 'Sair' }));
      await screen.findByRole('main', { name: 'Login' });
      expect(router.state.location.state).toBeNull();

      await act(async () => {
        await router.navigate('/processos/7?pagina=2#mov');
      });
      await screen.findByRole('main', { name: 'Login' });
      expect(router.state.location.pathname).toBe('/login');
      expect(router.state.location.state).toEqual({
        destino: '/processos/7?pagina=2#mov',
      });

      await entrarPeloFormulario(usuario);
      const pagina = await screen.findByRole('main', { name: 'Processo' });
      expect(pagina).toHaveAttribute('data-numero', '7');
      expect(caminhoAtual(router)).toBe('/processos/7?pagina=2#mov');
    });
  });
});
