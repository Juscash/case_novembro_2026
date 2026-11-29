import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../app/Providers';
import { rotas } from '../app/rotas';
import { lerToken } from '../lib/sessao';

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

    await preencherEEnviar(usuario);

    expect(botaoEntrar()).toBeDisabled();
    expect(botaoEntrar()).toHaveAttribute('aria-busy', 'true');

    responder(json(200, { accessToken: 'token-jwt' }));
    expect(
      await screen.findByRole('main', { name: 'Comunicações' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/comunicacoes');
    expect(lerToken()).toBe('token-jwt');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3000/auth/login');
    expect(init?.method).toBe('POST');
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
