import { QueryClient } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, requisitar } from '../../lib/api';
import { CHAVE_TOKEN, lerToken, salvarToken } from '../../lib/sessao';
import { criarToken, tokenValido } from '../../test/token';
import { Providers } from '../Providers';
import { rotas } from '../rotas';

function renderizarEm(url: string) {
  const router = createMemoryRouter(rotas, { initialEntries: [url] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}

function observarNavegacoesParaLogin(
  router: ReturnType<typeof createMemoryRouter>,
) {
  const chaves = new Set<string>();
  const cancelar = router.subscribe((estado) => {
    if (estado.location.pathname === '/login') chaves.add(estado.location.key);
  });
  return { chaves, cancelar };
}

const respostas401 = () =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 401 })),
    );

describe('AuthProvider', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', '');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('401 numa rota protegida encerra a sessão e leva a /login com o destino atual, sem alerta', async () => {
    salvarToken(tokenValido());
    const router = renderizarEm('/processos/123?pagina=2#mov');
    await screen.findByRole('main', { name: 'Processo' });
    respostas401();

    await act(async () => {
      await requisitar('comunicacoes').catch(() => undefined);
    });

    expect(
      await screen.findByRole('main', { name: 'Login' }),
    ).toBeInTheDocument();
    expect(lerToken()).toBeNull();
    expect(router.state.historyAction).toBe('REPLACE');
    expect(router.state.location.state).toEqual({
      destino: '/processos/123?pagina=2#mov',
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('3 respostas 401 simultâneas encerram a sessão uma única vez', async () => {
    salvarToken(tokenValido());
    const router = renderizarEm('/comunicacoes');
    await screen.findByRole('main', { name: 'Comunicações' });

    const remocoes = vi.spyOn(Storage.prototype, 'removeItem');
    const limpezas = vi.spyOn(QueryClient.prototype, 'clear');
    const { chaves, cancelar } = observarNavegacoesParaLogin(router);
    const fetchMock = respostas401();

    let erros: unknown[] = [];
    await act(async () => {
      erros = await Promise.all(
        [1, 2, 3].map(() =>
          requisitar('comunicacoes').catch((e: unknown) => e),
        ),
      );
    });
    await screen.findByRole('main', { name: 'Login' });
    cancelar();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const erro of erros) {
      expect(erro).toBeInstanceOf(ApiError);
      expect((erro as ApiError).status).toBe(401);
    }
    expect(
      remocoes.mock.calls.filter(([chave]) => chave === CHAVE_TOKEN),
    ).toHaveLength(1);
    expect(limpezas).toHaveBeenCalledTimes(1);
    expect(chaves.size).toBe(1);
    expect(router.state.location.pathname).toBe('/login');
  });

  it('um 401 que chega depois de a sessão já ter sido encerrada não faz nada', async () => {
    const tokenAntigo = tokenValido();
    salvarToken(tokenAntigo);
    const router = renderizarEm('/comunicacoes');
    await screen.findByRole('main', { name: 'Comunicações' });

    let responder!: (r: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockReturnValue(
      new Promise((r) => (responder = r)),
    );
    const pendente = requisitar('comunicacoes').catch(() => undefined);

    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: /Conta de/ }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Sair' }));
    await screen.findByRole('main', { name: 'Login' });

    const remocoes = vi.spyOn(Storage.prototype, 'removeItem');
    const limpezas = vi.spyOn(QueryClient.prototype, 'clear');
    const { chaves, cancelar } = observarNavegacoesParaLogin(router);

    await act(async () => {
      responder(new Response(null, { status: 401 }));
      await pendente;
    });
    cancelar();

    expect(remocoes).not.toHaveBeenCalled();
    expect(limpezas).not.toHaveBeenCalled();
    expect(chaves.size).toBe(0);
    expect(router.state.location.state).toBeNull();
  });

  it('401 de uma requisição enviada com outro token não encerra a sessão atual', async () => {
    const tokenDaSessao = tokenValido();
    salvarToken(tokenDaSessao);
    const router = renderizarEm('/comunicacoes');
    await screen.findByRole('main', { name: 'Comunicações' });

    salvarToken(tokenValido('Ana Souza') + 'x');
    respostas401();
    await act(async () => {
      await requisitar('comunicacoes').catch(() => undefined);
    });

    expect(router.state.location.pathname).toBe('/comunicacoes');
    expect(screen.getByText('CN')).toBeInTheDocument();
  });

  it('401 no login (chamada pública, sem Bearer) só mostra o alerta, sem navegar nem encerrar sessão', async () => {
    const router = renderizarEm('/login');
    const limpezas = vi.spyOn(QueryClient.prototype, 'clear');
    const { chaves, cancelar } = observarNavegacoesParaLogin(router);
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 401 }));

    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText('E-mail'), 'carla@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'errada123');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    cancelar();
    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    expect(chaves.size).toBe(0);
    expect(limpezas).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('login com token inválido na resposta mostra o alerta e não abre sessão', async () => {
    const router = renderizarEm('/login');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ accessToken: 'nao-e-um-jwt' }), {
        status: 200,
      }),
    );

    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText('E-mail'), 'carla@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'segredo123');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(lerToken()).toBeNull();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('token vencido ao iniciar conta como sem sessão', async () => {
    salvarToken(
      criarToken({
        nome: 'Carla Nunes',
        exp: Math.floor(Date.now() / 1000) - 1,
      }),
    );
    const router = renderizarEm('/comunicacoes');
    expect(
      await screen.findByRole('main', { name: 'Login' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(lerToken()).toBeNull();
  });

  it('não há temporizador local: o token que vence durante o uso não encerra a sessão sozinho', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const token = criarToken({
      nome: 'Carla Nunes',
      exp: Math.floor(Date.now() / 1000) + 60,
    });
    salvarToken(token);
    const router = renderizarEm('/comunicacoes');
    await screen.findByRole('main', { name: 'Comunicações' });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);
    });

    expect(router.state.location.pathname).toBe('/comunicacoes');
    expect(lerToken()).toBe(token);
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });
});
