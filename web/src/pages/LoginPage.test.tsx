import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../app/Providers';
import { rotas } from '../app/rotas';
import { CHAVE_TOKEN, lerToken } from '../lib/sessao';
import { tokenValido } from '../test/token';

const ERRO =
  'E-mail ou senha incorretos. Verifique os dados e tente novamente.';

function renderizarLogin() {
  const router = createMemoryRouter(rotas, { initialEntries: ['/login'] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, usuario: userEvent.setup() };
}

const campoEmail = () => screen.getByLabelText('E-mail');
const campoSenha = () => screen.getByLabelText('Senha');
const botaoEntrar = () => screen.getByRole('button', { name: 'Entrar' });

function json(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status });
}

async function preencherEEnviar(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.type(campoEmail(), 'carla@exemplo.com');
  await usuario.type(campoSenha(), 'segredo123');
  await usuario.click(botaoEntrar());
}

async function esperarEstadoDeErro() {
  expect(await screen.findByRole('alert')).toHaveTextContent(ERRO);
  const alerta = screen.getByRole('alert');
  for (const campo of [campoEmail(), campoSenha()]) {
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAttribute('aria-describedby', alerta.id);
  }
  expect(botaoEntrar()).toBeEnabled();
  expect(botaoEntrar()).not.toHaveAttribute('aria-busy');
  await waitFor(() => expect(campoEmail()).toHaveFocus());
}

describe('LoginPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', '');
  });

  it('mostra os textos do Figma', () => {
    renderizarLogin();
    expect(screen.getByRole('main', { name: 'Login' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Bem-vindo de volta' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Acesse sua conta para continuar'),
    ).toBeInTheDocument();
    expect(campoEmail()).toHaveAttribute('placeholder', 'seu@email.com');
    expect(campoSenha()).toHaveAttribute('type', 'password');
    expect(screen.getByRole('link', { name: 'Cadastre-se' })).toHaveAttribute(
      'href',
      '/cadastro',
    );
    expect(screen.getByText(/Não tem conta\?/)).toBeInTheDocument();
    expect(
      screen.getByText(
        '© 2026 • Juscash Administração de Pagamentos e Recebimentos SA',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Antecipe honorários advocatícios com a JusCash'),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'JusCash' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('com sucesso, guarda o token e vai para /comunicacoes', async () => {
    let responder!: (r: Response) => void;
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValue(new Promise((r) => (responder = r)));
    const { router, usuario } = renderizarLogin();
    const token = tokenValido();

    await preencherEEnviar(usuario);

    expect(botaoEntrar()).toBeDisabled();
    expect(botaoEntrar()).toHaveAttribute('aria-busy', 'true');

    responder(json(200, { accessToken: token }));
    expect(
      await screen.findByRole('main', { name: 'Comunicações' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/comunicacoes');
    expect(lerToken()).toBe(token);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3000/auth/login');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    expect(JSON.parse(init?.body as string)).toEqual({
      email: 'carla@exemplo.com',
      senha: 'segredo123',
    });
  });

  it('com 401, mostra o alerta e as bordas de erro; o alerta some ao digitar', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json(401, { message: 'E-mail ou senha incorretos.' }),
    );
    const { usuario } = renderizarLogin();

    await preencherEEnviar(usuario);
    await esperarEstadoDeErro();
    expect(lerToken()).toBeNull();

    await usuario.type(campoSenha(), 'x');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(campoEmail()).not.toHaveAttribute('aria-invalid');
    expect(campoSenha()).not.toHaveAttribute('aria-describedby');
  });

  it('o alerta também some ao digitar no e-mail', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(401, {}));
    const { usuario } = renderizarLogin();

    await preencherEEnviar(usuario);
    await screen.findByRole('alert');
    await usuario.type(campoEmail(), 'x');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('com um token antigo guardado, o POST /auth/login sai sem Authorization', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(json(401, {}));
    const { router, usuario } = renderizarLogin();
    sessionStorage.setItem(CHAVE_TOKEN, tokenValido());

    await preencherEEnviar(usuario);
    await esperarEstadoDeErro();

    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    expect(router.state.location.pathname).toBe('/login');
  });

  it('com duplo clique, faz uma única requisição', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValue(new Promise(() => {}));
    const { usuario } = renderizarLogin();

    await usuario.type(campoEmail(), 'carla@exemplo.com');
    await usuario.type(campoSenha(), 'segredo123');
    await usuario.dblClick(botaoEntrar());
    await usuario.keyboard('{Enter}');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(botaoEntrar()).toBeDisabled();
  });

  it('o olho alterna o tipo e o aria-label, mantendo o foco no campo', async () => {
    const { usuario } = renderizarLogin();

    await usuario.click(campoSenha());
    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(campoSenha()).toHaveAttribute('type', 'text');
    expect(campoSenha()).toHaveFocus();

    await usuario.click(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(campoSenha()).toHaveAttribute('type', 'password');
    expect(campoSenha()).toHaveFocus();
  });

  it('com campos vazios (400), mostra o mesmo alerta, sem validação nativa', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(json(400, { message: ['email must be an email'] }));
    const { usuario } = renderizarLogin();

    expect(campoEmail()).not.toBeRequired();
    expect(campoEmail()).not.toHaveAttribute('type', 'email');
    expect(campoSenha()).not.toBeRequired();

    await usuario.click(botaoEntrar());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await esperarEstadoDeErro();
  });

  it('com e-mail mal formado (400), mostra o mesmo alerta', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(400, {}));
    const { usuario } = renderizarLogin();

    await usuario.type(campoEmail(), 'carla');
    await usuario.type(campoSenha(), 'segredo123');
    await usuario.click(botaoEntrar());
    await esperarEstadoDeErro();
  });

  it('com falha de rede, mostra o mesmo alerta', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    const { usuario } = renderizarLogin();

    await preencherEEnviar(usuario);
    await esperarEstadoDeErro();
  });

  it('com 5xx, mostra o mesmo alerta e permite reenviar', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(json(503, {}));
    const { usuario } = renderizarLogin();

    await preencherEEnviar(usuario);
    await esperarEstadoDeErro();

    await usuario.click(botaoEntrar());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['corpo vazio', () => new Response(null, { status: 200 })],
    ['corpo sem accessToken', () => json(200, {})],
  ])('com 200 e %s, mostra o alerta e não entra', async (_caso, resposta) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta());
    const { router, usuario } = renderizarLogin();

    await preencherEEnviar(usuario);
    await esperarEstadoDeErro();
    expect(lerToken()).toBeNull();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('ao reenviar depois de um erro, o alerta e as bordas somem durante o carregando', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(401, {}))
      .mockReturnValueOnce(new Promise(() => {}));
    const { usuario } = renderizarLogin();

    await preencherEEnviar(usuario);
    await esperarEstadoDeErro();

    await usuario.click(botaoEntrar());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(botaoEntrar()).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(campoEmail()).not.toHaveAttribute('aria-invalid');
    expect(campoSenha()).not.toHaveAttribute('aria-invalid');
  });

  it('envia o e-mail sem espaços nas pontas e a senha sem alteração', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValue(new Promise(() => {}));
    const { usuario } = renderizarLogin();

    await usuario.type(campoEmail(), '  carla@exemplo.com ');
    await usuario.type(campoSenha(), ' segredo123 ');
    await usuario.click(botaoEntrar());

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init?.body as string)).toEqual({
      email: 'carla@exemplo.com',
      senha: ' segredo123 ',
    });
  });
});

describe('LoginPage — aviso de conta criada', () => {
  const AVISO = 'Conta criada. Entre com seu e-mail e senha.';

  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', '');
  });

  function renderizarComEstado(
    state: unknown,
    url: { search?: string; hash?: string } = {},
  ) {
    const router = createMemoryRouter(rotas, {
      initialEntries: [{ pathname: '/login', ...url, state }],
    });
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    );
    return { router, usuario: userEvent.setup() };
  }

  it('vindo do cadastro com sucesso, mostra o aviso entre o subtítulo e o e-mail', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(201, { id: '1' }));
    const router = createMemoryRouter(rotas, {
      initialEntries: ['/cadastro'],
    });
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    );
    const usuario = userEvent.setup();

    await usuario.type(screen.getByLabelText('Nome completo'), 'Carla Nunes');
    await usuario.type(screen.getByLabelText('E-mail'), 'carla@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'segredo123');
    await usuario.type(
      screen.getByLabelText('Confirme sua senha'),
      'segredo123',
    );
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent(AVISO);
    expect(aviso).toHaveClass('text-text');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    const subtitulo = screen.getByText('Acesse sua conta para continuar');
    expect(subtitulo.nextElementSibling).toBe(aviso);
    expect(aviso.nextElementSibling).toContainElement(campoEmail());

    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByRole('status')).toHaveTextContent(AVISO);
  });

  it('o aviso some ao enviar o login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(401, {}));
    const { usuario } = renderizarComEstado({ contaCriada: true });

    expect(screen.getByRole('status')).toHaveTextContent(AVISO);
    await preencherEEnviar(usuario);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(ERRO);
  });

  it('não aparece ao abrir /login direto', () => {
    renderizarLogin();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument();
  });

  it('com um state só de outra origem, não mostra o aviso, não navega e mantém o state', async () => {
    const outro = { outraCoisa: true };
    const router = createMemoryRouter(rotas, {
      initialEntries: [{ pathname: '/login', state: outro }],
    });
    const chaveInicial = router.state.location.key;
    const navegacoes = vi.fn();
    const cancelar = router.subscribe(navegacoes);
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    cancelar();

    expect(navegacoes).not.toHaveBeenCalled();
    expect(router.state.location.key).toBe(chaveInicial);
    expect(router.state.location.state).toEqual(outro);
  });

  it('limpa só o contaCriada e preserva os outros campos do state', async () => {
    const { router } = renderizarComEstado({
      contaCriada: true,
      destino: '/comunicacoes',
    });

    expect(screen.getByRole('status')).toHaveTextContent(AVISO);
    await waitFor(() =>
      expect(router.state.location.state).toEqual({ destino: '/comunicacoes' }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(AVISO);
  });

  it('ao limpar o aviso, preserva a query string e o hash', async () => {
    const { router } = renderizarComEstado(
      { contaCriada: true },
      { search: '?origem=cadastro', hash: '#formulario' },
    );

    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('?origem=cadastro');
    expect(router.state.location.hash).toBe('#formulario');
  });
});
