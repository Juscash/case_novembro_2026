import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../app/Providers';
import { rotas } from '../app/rotas';
import { CHAVE_TOKEN } from '../lib/sessao';

const DICA = 'Mínimo de 8 caracteres';
const FALHA = 'Não foi possível criar a conta. Tente novamente.';

function renderizarCadastro() {
  const router = createMemoryRouter(rotas, { initialEntries: ['/cadastro'] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, usuario: userEvent.setup() };
}

type Usuario = ReturnType<typeof userEvent.setup>;

const campoNome = () => screen.getByLabelText('Nome completo');
const campoEmail = () => screen.getByLabelText('E-mail');
const campoSenha = () => screen.getByLabelText('Senha');
const campoConfirmacao = () => screen.getByLabelText('Confirme sua senha');
const botaoCriar = () => screen.getByRole('button', { name: 'Criar conta' });

function json(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status });
}

async function preencher(
  usuario: Usuario,
  {
    nome = 'Carla Nunes',
    email = 'carla@exemplo.com',
    senha = 'segredo123',
    confirmacao = senha,
  }: {
    nome?: string;
    email?: string;
    senha?: string;
    confirmacao?: string;
  } = {},
) {
  if (nome) await usuario.type(campoNome(), nome);
  if (email) await usuario.type(campoEmail(), email);
  if (senha) await usuario.type(campoSenha(), senha);
  if (confirmacao) await usuario.type(campoConfirmacao(), confirmacao);
}

function esperarErroNoCampo(campo: HTMLElement, mensagem: string) {
  const texto = screen.getByText(mensagem);
  expect(texto).toHaveClass('text-danger');
  expect(campo).toHaveAttribute('aria-invalid', 'true');
  expect(campo).toHaveAttribute('aria-describedby', texto.id);
  expect(texto.id).not.toBe('');
}

function esperarSemErro(campo: HTMLElement) {
  expect(campo).not.toHaveAttribute('aria-invalid');
}

describe('CadastroPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', '');
  });

  it('mostra os textos do Figma', () => {
    renderizarCadastro();
    expect(screen.getByRole('main', { name: 'Cadastro' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Criar conta' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Preencha os dados para se cadastrar'),
    ).toBeInTheDocument();
    expect(campoNome()).toHaveAttribute('placeholder', 'Seu nome');
    expect(campoEmail()).toHaveAttribute('placeholder', 'seu@email.com');
    expect(campoSenha()).toHaveAttribute('type', 'password');
    expect(campoConfirmacao()).toHaveAttribute('type', 'password');

    const dica = screen.getByText(DICA);
    expect(dica).toHaveClass('text-text-soft');
    expect(campoSenha()).toHaveAttribute('aria-describedby', dica.id);

    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.getByText(/Já tem conta\?/)).toBeInTheDocument();
    expect(
      screen.getByText(
        '© 2026 • Juscash Administração de Pagamentos e Recebimentos SA',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    for (const campo of [campoNome(), campoEmail(), campoConfirmacao()]) {
      esperarSemErro(campo);
      expect(campo).not.toHaveAttribute('aria-describedby');
    }
  });

  it('com sucesso, mostra o spinner e vai para /login', async () => {
    let responder!: (r: Response) => void;
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValue(new Promise((r) => (responder = r)));
    const { router, usuario } = renderizarCadastro();
    sessionStorage.setItem(CHAVE_TOKEN, 'token.antigo.x');

    await preencher(usuario, {
      nome: '  Carla Nunes ',
      email: ' carla@exemplo.com ',
      senha: ' segredo123',
    });
    await usuario.click(botaoCriar());

    expect(botaoCriar()).toBeDisabled();
    expect(botaoCriar()).toHaveAttribute('aria-busy', 'true');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3000/auth/cadastro');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    expect(JSON.parse(init?.body as string)).toEqual({
      nome: 'Carla Nunes',
      email: 'carla@exemplo.com',
      senha: ' segredo123',
    });

    responder(json(201, { id: '1' }));
    expect(
      await screen.findByRole('main', { name: 'Login' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('nome vazio ou só com espaços: erro no blur, sem chamar a API', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const { usuario } = renderizarCadastro();

    await usuario.type(campoNome(), '   ');
    await usuario.tab();
    esperarErroNoCampo(campoNome(), 'Informe o nome completo.');

    await usuario.type(campoNome(), 'Carla');
    esperarSemErro(campoNome());
    expect(screen.queryByText('Informe o nome completo.')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('e-mail inválido: erro no blur (frame 6002:1385), mantendo a dica da senha', async () => {
    const { usuario } = renderizarCadastro();

    await usuario.type(campoEmail(), 'carla');
    await usuario.tab();
    esperarErroNoCampo(campoEmail(), 'Informe um e-mail válido.');
    expect(screen.getByText(DICA)).toBeInTheDocument();
    esperarSemErro(campoSenha());
  });

  it('senha curta: a dica vira o erro em vermelho (frame 6002:1457)', async () => {
    const { usuario } = renderizarCadastro();

    await usuario.type(campoSenha(), '1234567');
    await usuario.tab();
    esperarErroNoCampo(
      campoSenha(),
      'A senha deve ter no mínimo 8 caracteres.',
    );
    expect(screen.queryByText(DICA)).toBeNull();

    await usuario.type(campoSenha(), '8');
    esperarSemErro(campoSenha());
    expect(screen.getByText(DICA)).toBeInTheDocument();
  });

  it('senhas diferentes: mensagem só na confirmação, os dois campos vermelhos e sem a dica (frame 6002:1535)', async () => {
    const { usuario } = renderizarCadastro();

    await usuario.type(campoSenha(), 'segredo123');
    await usuario.type(campoConfirmacao(), 'segredo124');
    await usuario.tab();

    esperarErroNoCampo(campoConfirmacao(), 'As senhas não coincidem.');
    const mensagem = screen.getByText('As senhas não coincidem.');
    expect(campoSenha()).toHaveAttribute('aria-invalid', 'true');
    expect(campoSenha()).toHaveAttribute('aria-describedby', mensagem.id);
    expect(screen.queryByText(DICA)).toBeNull();
    expect(
      screen.getAllByText(/./, { selector: 'p.text-danger' }),
    ).toHaveLength(1);
  });

  it('a confirmação é revalidada quando a senha muda', async () => {
    const { usuario } = renderizarCadastro();

    await usuario.type(campoSenha(), 'segredo12');
    await usuario.type(campoConfirmacao(), 'segredo123');
    await usuario.tab();
    expect(screen.getByText('As senhas não coincidem.')).toBeInTheDocument();

    await usuario.type(campoSenha(), '3');
    await waitFor(() =>
      expect(screen.queryByText('As senhas não coincidem.')).toBeNull(),
    );
    esperarSemErro(campoSenha());
    esperarSemErro(campoConfirmacao());
    expect(screen.getByText(DICA)).toBeInTheDocument();
  });

  it('mudar a senha antes de tocar a confirmação não acusa "não coincidem"', async () => {
    const { usuario } = renderizarCadastro();

    await usuario.type(campoSenha(), 'segredo123');
    await usuario.tab();
    await usuario.type(campoSenha(), '4');
    expect(screen.queryByText('As senhas não coincidem.')).toBeNull();
    esperarSemErro(campoConfirmacao());
  });

  it.each([
    [
      'nome',
      campoNome,
      'a'.repeat(121),
      'O nome deve ter no máximo 120 caracteres.',
    ],
    [
      'e-mail',
      campoEmail,
      `${'a'.repeat(243)}@exemplo.com`,
      'Informe um e-mail válido.',
    ],
    [
      'senha',
      campoSenha,
      'a'.repeat(73),
      'A senha deve ter no máximo 72 caracteres.',
    ],
  ])(
    '%s acima do máximo: mensagem da API sob o campo',
    async (_caso, campo, valor, mensagem) => {
      const fetchMock = vi.spyOn(globalThis, 'fetch');
      const { usuario } = renderizarCadastro();

      await usuario.click(campo());
      await usuario.paste(valor);
      await usuario.tab();
      esperarErroNoCampo(campo(), mensagem);

      await usuario.click(botaoCriar());
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('no envio com erros, não chama a API e foca o primeiro campo inválido', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const { usuario } = renderizarCadastro();

    await usuario.click(botaoCriar());
    await waitFor(() => expect(campoNome()).toHaveFocus());
    esperarErroNoCampo(campoNome(), 'Informe o nome completo.');
    esperarErroNoCampo(campoEmail(), 'Informe um e-mail válido.');
    esperarErroNoCampo(
      campoSenha(),
      'A senha deve ter no mínimo 8 caracteres.',
    );
    esperarSemErro(campoConfirmacao());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no envio com só as senhas diferentes, foca a confirmação', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const { usuario } = renderizarCadastro();

    await preencher(usuario, { confirmacao: 'outra-senha' });
    await usuario.click(botaoCriar());

    await waitFor(() => expect(campoConfirmacao()).toHaveFocus());
    esperarErroNoCampo(campoConfirmacao(), 'As senhas não coincidem.');
    expect(campoSenha()).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com 409, mostra "E-mail já cadastrado." no e-mail, mantém os campos e foca o e-mail', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json(409, { message: 'E-mail já cadastrado.' }),
    );
    const { router, usuario } = renderizarCadastro();

    await preencher(usuario);
    await usuario.click(botaoCriar());

    expect(
      await screen.findByText('E-mail já cadastrado.'),
    ).toBeInTheDocument();
    esperarErroNoCampo(campoEmail(), 'E-mail já cadastrado.');
    await waitFor(() => expect(campoEmail()).toHaveFocus());
    expect(campoNome()).toHaveValue('Carla Nunes');
    expect(campoEmail()).toHaveValue('carla@exemplo.com');
    expect(campoSenha()).toHaveValue('segredo123');
    expect(campoConfirmacao()).toHaveValue('segredo123');
    expect(botaoCriar()).toBeEnabled();
    expect(botaoCriar()).not.toHaveAttribute('aria-busy');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/cadastro');

    await usuario.type(campoEmail(), 'x');
    expect(screen.queryByText('E-mail já cadastrado.')).toBeNull();
  });

  it('com duplo clique, faz uma única requisição', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValue(new Promise(() => {}));
    const { usuario } = renderizarCadastro();

    await preencher(usuario);
    await usuario.dblClick(botaoCriar());
    await usuario.click(campoConfirmacao());
    await usuario.keyboard('{Enter}');

    await waitFor(() => expect(botaoCriar()).toBeDisabled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['falha de rede', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['5xx', () => Promise.resolve(json(503, {}))],
    [
      '400 inesperado',
      () => Promise.resolve(json(400, { message: ['algo inesperado'] })),
    ],
  ])(
    'com %s, mostra o alerta sem marcar os campos e foca o nome; o alerta some ao digitar',
    async (_caso, resposta) => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(resposta);
      const { usuario } = renderizarCadastro();

      await preencher(usuario);
      await usuario.click(botaoCriar());

      expect(await screen.findByRole('alert')).toHaveTextContent(FALHA);
      await waitFor(() => expect(campoNome()).toHaveFocus());
      for (const campo of [
        campoNome(),
        campoEmail(),
        campoSenha(),
        campoConfirmacao(),
      ]) {
        esperarSemErro(campo);
      }
      expect(campoEmail()).toHaveValue('carla@exemplo.com');
      expect(campoConfirmacao()).toHaveValue('segredo123');
      expect(botaoCriar()).toBeEnabled();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await usuario.type(campoNome(), 'x');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );
});
