import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../../app/Providers';
import { rotas } from '../../app/rotas';
import { salvarToken } from '../../lib/sessao';
import { tokenValido } from '../../test/token';

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status });

const COMUNICACAO = {
  id: 41,
  dataDisponibilizacao: '2025-08-15',
  tipoComunicacao: 'Intimação',
  texto: 'Texto completo da comunicação.',
  siglaTribunal: 'TJSP',
  destinatarios: [{ nome: 'Carla Nunes', polo: 'A' }],
  processo: {
    numero: '54490243320218120119',
    numeroMascara: '5449024-33.2021.8.12.0119',
    classe: 'Procedimento comum',
  },
};

function adiada() {
  let resolver!: (r: Response) => void;
  const promessa = new Promise<Response>((r) => (resolver = r));
  return { promessa, resolver };
}

/** API simulada: lista com uma comunicação; o resumo responde conforme `resumo`. */
function renderizar(resumo: () => Promise<Response>) {
  salvarToken(tokenValido());
  const chamadas: { url: string; metodo: string }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((entrada, init) => {
    const url = new URL(entrada instanceof Request ? entrada.url : entrada);
    chamadas.push({ url: url.pathname, metodo: init?.method ?? 'GET' });
    if (url.pathname.endsWith('/resumo')) return resumo();
    if (url.pathname.endsWith('/tribunais'))
      return Promise.resolve(json(200, []));
    return Promise.resolve(
      json(200, {
        items: [COMUNICACAO],
        page: 1,
        pageSize: 10,
        total: 1,
        totalPages: 1,
      }),
    );
  });
  const router = createMemoryRouter(rotas, {
    initialEntries: ['/comunicacoes'],
  });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { chamadas, usuario: userEvent.setup() };
}

describe('Resumo com IA (6.2)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('"Resumir" abre o modal com carregando, depois o resumo; usa POST no id da comunicação', async () => {
    const resposta = adiada();
    const { chamadas, usuario } = renderizar(() => resposta.promessa);
    await usuario.click(await screen.findByRole('button', { name: 'Resumir' }));

    const modal = screen.getByRole('dialog', { name: 'Resumo com IA' });
    expect(
      within(modal).getByRole('status', { name: 'Gerando resumo' }),
    ).toBeInTheDocument();
    expect(chamadas).toContainEqual({
      url: '/comunicacoes/41/resumo',
      metodo: 'POST',
    });

    act(() => {
      resposta.resolver(
        json(200, {
          comunicacaoId: 41,
          resumo: 'A autora deve se manifestar.',
          estrategia: 'ia',
        }),
      );
    });
    expect(
      await within(modal).findByText('A autora deve se manifestar.'),
    ).toBeInTheDocument();
    expect(within(modal).queryByRole('status')).not.toBeInTheDocument();
    expect(
      within(modal).queryByText(/trechos principais/),
    ).not.toBeInTheDocument();
  });

  it('resumo extrativo avisa que são os trechos principais do texto', async () => {
    const { usuario } = renderizar(() =>
      Promise.resolve(
        json(200, {
          comunicacaoId: 41,
          resumo: 'Trecho.',
          estrategia: 'extrativo',
        }),
      ),
    );
    await usuario.click(await screen.findByRole('button', { name: 'Resumir' }));
    expect(
      await screen.findByText(/trechos principais do texto/),
    ).toBeInTheDocument();
  });

  it.each([
    [
      '"Fechar"',
      async (u: ReturnType<typeof userEvent.setup>, modal: HTMLElement) => {
        await u.click(
          within(modal).getAllByRole('button', { name: 'Fechar' }).at(-1)!,
        );
      },
    ],
    [
      'o ×',
      async (u: ReturnType<typeof userEvent.setup>, modal: HTMLElement) => {
        await u.click(
          within(modal).getAllByRole('button', { name: 'Fechar' })[0],
        );
      },
    ],
    [
      'Esc',
      async (u: ReturnType<typeof userEvent.setup>) => {
        await u.keyboard('{Escape}');
      },
    ],
    [
      'clique no fundo',
      async (u: ReturnType<typeof userEvent.setup>) => {
        await u.click(screen.getByTestId('fundo-modal'));
      },
    ],
  ])('fecha com %s e devolve o foco ao botão', async (_modo, fechar) => {
    const { usuario } = renderizar(() =>
      Promise.resolve(
        json(200, { comunicacaoId: 41, resumo: 'Resumo.', estrategia: 'ia' }),
      ),
    );
    const botao = await screen.findByRole('button', { name: 'Resumir' });
    await usuario.click(botao);
    const modal = screen.getByRole('dialog', { name: 'Resumo com IA' });
    await within(modal).findByText('Resumo.');

    await fechar(usuario, modal);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(botao).toHaveFocus();
  });

  it('o foco fica preso no modal (Tab e Shift+Tab circulam entre os botões)', async () => {
    const { usuario } = renderizar(() =>
      Promise.resolve(
        json(200, { comunicacaoId: 41, resumo: 'Resumo.', estrategia: 'ia' }),
      ),
    );
    await usuario.click(await screen.findByRole('button', { name: 'Resumir' }));
    const modal = screen.getByRole('dialog', { name: 'Resumo com IA' });
    await within(modal).findByText('Resumo.');
    expect(modal).toHaveFocus();

    const [fecharX, fechar] = within(modal).getAllByRole('button', {
      name: 'Fechar',
    });
    await usuario.tab();
    expect(fecharX).toHaveFocus();
    await usuario.tab();
    expect(fechar).toHaveFocus();
    await usuario.tab();
    expect(fecharX).toHaveFocus();
    await usuario.tab({ shift: true });
    expect(fechar).toHaveFocus();
  });

  it('erro mostra a mensagem e "Tentar novamente" refaz a chamada', async () => {
    let tentativas = 0;
    const { usuario } = renderizar(() =>
      Promise.resolve(
        ++tentativas === 1
          ? json(500, { message: 'x' })
          : json(200, {
              comunicacaoId: 41,
              resumo: 'Agora foi.',
              estrategia: 'ia',
            }),
      ),
    );
    await usuario.click(await screen.findByRole('button', { name: 'Resumir' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível gerar o resumo agora.');

    await usuario.click(
      within(alerta).getByRole('button', { name: 'Tentar novamente' }),
    );
    expect(await screen.findByText('Agora foi.')).toBeInTheDocument();
    expect(tentativas).toBe(2);
  });

  it('"Resumir" fica acima do link do card: clicar nele não navega para o processo', async () => {
    const { usuario } = renderizar(() => new Promise<Response>(() => {}));
    await usuario.click(await screen.findByRole('button', { name: 'Resumir' }));
    expect(
      screen.getByRole('dialog', { name: 'Resumo com IA' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Comunicações' }),
    ).toBeInTheDocument();
  });
});
