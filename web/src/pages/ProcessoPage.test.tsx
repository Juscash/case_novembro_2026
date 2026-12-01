import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { Providers } from '../app/Providers';
import { rotas } from '../app/rotas';
import type { DetalheProcesso, Movimentacao } from '../lib/processos';
import {
  buscarProcesso,
  textoAtualizacoes,
  trechosDeTransito,
} from '../lib/processos';
import { salvarToken } from '../lib/sessao';
import { tokenValido } from '../test/token';

const NUMERO = '5449024-33.2021.8.12.0119';

function movimentacao(
  id: number,
  extra: Partial<Movimentacao> = {},
): Movimentacao {
  return {
    id,
    dataDisponibilizacao: '2025-08-15',
    tipoComunicacao: 'Intimação',
    texto: `Texto ${id}.`,
    siglaTribunal: 'TJSP',
    destinatarios: [{ nome: 'Amélia Mascarenhas Macedo', polo: 'A' }],
    transitouEmJulgado: false,
    ...extra,
  };
}

function detalhe(extra: Partial<DetalheProcesso> = {}): DetalheProcesso {
  const items = [
    movimentacao(3),
    movimentacao(2, {
      texto:
        'Certifica-se que a presente decisão transitou em julgado em 16/08/2025.\nPublique-se.',
      transitouEmJulgado: true,
    }),
    movimentacao(1),
  ];
  return {
    numero: '54490243320218120119',
    numeroMascara: NUMERO,
    classe: 'Procedimento comum',
    tribunal: { sigla: 'TJSP', nome: 'Tribunal de Justiça de São Paulo' },
    destinatarios: [
      { nome: 'Amélia Mascarenhas Macedo', polo: 'A' },
      { nome: 'Paula Silva Santos', polo: 'P' },
    ],
    totalMovimentacoes: 3,
    transitouEmJulgado: true,
    movimentacoes: { items, page: 1, pageSize: 10, total: 3, totalPages: 1 },
    ...extra,
  };
}

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status });

const urlDe = (entrada: RequestInfo | URL) =>
  new URL(entrada instanceof Request ? entrada.url : entrada);

function api(resposta: (url: URL) => Response | Promise<Response>) {
  const urls: URL[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((entrada) => {
    const url = urlDe(entrada);
    urls.push(url);
    return Promise.resolve(resposta(url));
  });
  return urls;
}

function renderizarEm(url: string) {
  salvarToken(tokenValido());
  const router = createMemoryRouter(rotas, { initialEntries: [url] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, usuario: userEvent.setup() };
}

const caminho = `/processos/${NUMERO}`;

describe('lib/processos', () => {
  it('"1 atualização" no singular e "N atualizações" no plural', () => {
    expect(textoAtualizacoes(1)).toBe('1 atualização');
    expect(textoAtualizacoes(0)).toBe('0 atualizações');
    expect(textoAtualizacoes(3)).toBe('3 atualizações');
  });

  it('destaca o trecho mesmo com quebra de linha ou espaço duplo entre as palavras', () => {
    expect(trechosDeTransito('A decisão transitou\nem  julgado.')).toEqual([
      { texto: 'A decisão ', destaque: false },
      { texto: 'transitou\nem  julgado', destaque: true },
      { texto: '.', destaque: false },
    ]);
  });

  it('buscarProcesso chama a URL com a página e o signal, e recusa resposta sem movimentações', async () => {
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
    onTestFinished(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(200, detalhe()))
      .mockResolvedValueOnce(json(200, { numero: 'x' }));
    const controle = new AbortController();

    await expect(
      buscarProcesso(NUMERO, 2, controle.signal),
    ).resolves.toMatchObject({
      numeroMascara: NUMERO,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`http://api.teste/processos/${NUMERO}?page=2`);
    expect(init?.signal).toBe(controle.signal);
    await expect(buscarProcesso(NUMERO, 1)).rejects.toThrow(
      'Resposta inesperada de GET /processos/:numero',
    );
  });

  it('separa os trechos "transitou em julgado", sem diferenciar maiúsculas', () => {
    expect(trechosDeTransito('A decisão Transitou em Julgado ontem.')).toEqual([
      { texto: 'A decisão ', destaque: false },
      { texto: 'Transitou em Julgado', destaque: true },
      { texto: ' ontem.', destaque: false },
    ]);
    expect(trechosDeTransito('Sem trânsito.')).toEqual([
      { texto: 'Sem trânsito.', destaque: false },
    ]);
  });
});

describe('ProcessoPage (3.8)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('mostra breadcrumb, cabeçalho com selo, tribunal, destinatários, atualizações e as movimentações completas', async () => {
    const urls = api(() => json(200, detalhe()));
    renderizarEm(caminho);

    const titulo = await screen.findByRole('heading', {
      level: 1,
      name: `${NUMERO} - Procedimento comum`,
    });
    expect(urls[0].pathname).toBe(`/processos/${NUMERO}`);
    expect(urls[0].searchParams.get('page')).toBe('1');

    const nav = screen.getByRole('navigation', {
      name: 'Navegação estrutural',
    });
    expect(
      within(nav).getByRole('link', { name: 'Diário Oficial' }),
    ).toHaveAttribute('href', '/comunicacoes');
    expect(within(nav).getByText('Detalhes do processo')).toHaveAttribute(
      'aria-current',
      'page',
    );

    const cabecalho = titulo.closest('section')!;
    expect(
      within(cabecalho).getByText('Transitou em julgado'),
    ).toBeInTheDocument();
    expect(within(cabecalho).getByText('TJSP')).toBeInTheDocument();
    expect(
      within(cabecalho).getByText(
        'Amélia Mascarenhas Macedo, Paula Silva Santos',
      ),
    ).toBeInTheDocument();
    expect(within(cabecalho).getByText('3 atualizações')).toBeInTheDocument();

    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(3);
    expect(within(cards[0]).getByText('15/08/2025')).toBeInTheDocument();
    expect(
      within(cards[0]).getByText('Conteúdo da movimentação'),
    ).toBeInTheDocument();
    expect(within(cards[0]).getByText('Texto 3.')).toBeInTheDocument();
  });

  it('só a movimentação com trânsito tem o selo e o trecho destacado em vermelho', async () => {
    api(() => json(200, detalhe()));
    renderizarEm(caminho);
    await screen.findByRole('heading', { level: 1 });

    const [primeira, comTransito, terceira] = screen.getAllByRole('article');
    expect(
      within(comTransito).getByText('Transitou em julgado'),
    ).toBeInTheDocument();
    const destaque = within(comTransito).getByText('transitou em julgado');
    expect(destaque.tagName).toBe('STRONG');
    expect(destaque).toHaveClass('text-danger', 'font-bold');
    expect(destaque.parentElement).toHaveClass('whitespace-pre-line');
    expect(destaque.parentElement?.textContent).toContain('\nPublique-se.');
    expect(
      within(primeira).queryByText('Transitou em julgado'),
    ).not.toBeInTheDocument();
    expect(
      within(terceira).queryByText('Transitou em julgado'),
    ).not.toBeInTheDocument();
  });

  it('sem trânsito não há selo nem destaque; "1 atualização" no singular', async () => {
    api(() =>
      json(
        200,
        detalhe({
          transitouEmJulgado: false,
          totalMovimentacoes: 1,
          movimentacoes: {
            items: [movimentacao(1)],
            page: 1,
            pageSize: 10,
            total: 1,
            totalPages: 1,
          },
        }),
      ),
    );
    renderizarEm(caminho);
    await screen.findByRole('heading', { level: 1 });

    expect(screen.queryByText('Transitou em julgado')).not.toBeInTheDocument();
    expect(screen.getByText('1 atualização')).toBeInTheDocument();
    expect(document.querySelector('strong')).toBeNull();
  });

  it('mostra o skeleton enquanto carrega', async () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(
      new Promise<Response>(() => {}),
    );
    renderizarEm(caminho);
    expect(
      await screen.findByRole('status', { name: 'Carregando processo' }),
    ).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('main', { name: 'Processo' })).toBeInTheDocument();
  });

  it.each([[404], [400]])(
    '%i mostra "Processo não encontrado"',
    async (status) => {
      api(() => json(status, { message: 'x' }));
      renderizarEm(caminho);
      const texto = await screen.findByText('Processo não encontrado');
      expect(texto.closest('[role=status]')).not.toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Tentar novamente' }),
      ).not.toBeInTheDocument();
    },
  );

  it('erro de rede ou 500 mostra o erro, e "Tentar novamente" repete a consulta', async () => {
    let tentativas = 0;
    api(() => (++tentativas === 1 ? json(500, {}) : json(200, detalhe())));
    const { usuario } = renderizarEm(caminho);

    const erro = await screen.findByRole('alert');
    expect(
      within(erro).getByText('Não foi possível carregar o processo.'),
    ).toBeInTheDocument();
    await usuario.click(
      within(erro).getByRole('button', { name: 'Tentar novamente' }),
    );

    expect(
      await screen.findByRole('heading', { level: 1 }),
    ).toBeInTheDocument();
    expect(tentativas).toBe(2);
  });

  it('falha de rede também mostra o erro', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    renderizarEm(caminho);
    const erro = await screen.findByRole('alert');
    expect(
      within(erro).getByText('Não foi possível carregar o processo.'),
    ).toBeInTheDocument();
  });

  it('uma movimentação sem trânsito também preserva as quebras de linha', async () => {
    api(() =>
      json(
        200,
        detalhe({
          transitouEmJulgado: false,
          movimentacoes: {
            items: [
              movimentacao(1, { texto: 'Primeira linha.\nSegunda linha.' }),
            ],
            page: 1,
            pageSize: 10,
            total: 1,
            totalPages: 1,
          },
        }),
      ),
    );
    renderizarEm(caminho);
    const paragrafo = await screen.findByText(/Primeira linha\./);
    expect(paragrafo).toHaveClass('whitespace-pre-line');
    expect(paragrafo.textContent).toBe('Primeira linha.\nSegunda linha.');
  });

  it('processo sem movimentações mostra o cabeçalho, sem redirecionar e sem paginação', async () => {
    api(() =>
      json(
        200,
        detalhe({
          totalMovimentacoes: 0,
          movimentacoes: {
            items: [],
            page: 1,
            pageSize: 10,
            total: 0,
            totalPages: 0,
          },
        }),
      ),
    );
    const { router } = renderizarEm(caminho);
    expect(
      await screen.findByRole('heading', { level: 1 }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    expect(screen.getByText('0 atualizações')).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Paginação' }),
    ).not.toBeInTheDocument();
  });

  it('ao entrar, o foco não vai para o título; na troca de página, vai depois que a nova página carrega, e o topo volta para a vista', async () => {
    const rolagem = vi.fn();
    const original = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollIntoView',
    );
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: rolagem,
    });
    onTestFinished(() => {
      if (original)
        Object.defineProperty(Element.prototype, 'scrollIntoView', original);
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    });
    let responder!: (r: Response) => void;
    api((url) =>
      url.searchParams.get('page') === '2'
        ? new Promise<Response>((r) => (responder = r))
        : json(
            200,
            detalhe({
              movimentacoes: {
                items: [movimentacao(10)],
                page: 1,
                pageSize: 10,
                total: 12,
                totalPages: 2,
              },
            }),
          ),
    );
    const { usuario } = renderizarEm(caminho);
    const titulo = await screen.findByRole('heading', { level: 1 });
    expect(titulo).not.toHaveFocus();
    const naEntrada = rolagem.mock.calls.length;

    const link = screen.getByRole('link', { name: 'Página 2' });
    link.focus();
    await usuario.keyboard('{Enter}');
    await screen.findByRole('status', { name: 'Carregando processo' });

    act(() =>
      responder(
        json(
          200,
          detalhe({
            movimentacoes: {
              items: [movimentacao(20)],
              page: 2,
              pageSize: 10,
              total: 12,
              totalPages: 2,
            },
          }),
        ),
      ),
    );
    await screen.findByText('Texto 20.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    expect(rolagem.mock.calls.length).toBe(naEntrada + 1);
    expect(rolagem.mock.contexts.at(-1)).toBe(
      screen.getByRole('main', { name: 'Processo' }),
    );
  });

  it('se a página nova falhar, o foco vai para o conteúdo principal', async () => {
    api((url) =>
      url.searchParams.get('page') === '2'
        ? json(500, {})
        : json(
            200,
            detalhe({
              movimentacoes: {
                items: [movimentacao(10)],
                page: 1,
                pageSize: 10,
                total: 12,
                totalPages: 2,
              },
            }),
          ),
    );
    const { usuario } = renderizarEm(caminho);
    await screen.findByRole('heading', { level: 1 });

    await usuario.click(screen.getByRole('link', { name: 'Página 2' }));

    await screen.findByRole('alert');
    expect(screen.getByRole('main', { name: 'Processo' })).toHaveFocus();
  });

  it('a paginação das movimentações usa a URL e a API recebe a página', async () => {
    const urls = api((url) =>
      json(
        200,
        detalhe({
          movimentacoes: {
            items: [movimentacao(Number(url.searchParams.get('page')) * 10)],
            page: Number(url.searchParams.get('page')),
            pageSize: 10,
            total: 12,
            totalPages: 2,
          },
        }),
      ),
    );
    const { router, usuario } = renderizarEm(caminho);
    await screen.findByText('Texto 10.');

    await usuario.click(screen.getByRole('link', { name: 'Página 2' }));

    expect(await screen.findByText('Texto 20.')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');
    expect(urls.at(-1)?.searchParams.get('page')).toBe('2');
  });

  it('página acima do total vai para a última depois da resposta', async () => {
    api((url) =>
      json(
        200,
        detalhe({
          movimentacoes: {
            items:
              url.searchParams.get('page') === '2' ? [movimentacao(20)] : [],
            page: Number(url.searchParams.get('page')),
            pageSize: 10,
            total: 12,
            totalPages: 2,
          },
        }),
      ),
    );
    const { router } = renderizarEm(`${caminho}?page=9`);
    await screen.findByText('Texto 20.');
    expect(router.state.location.search).toBe('?page=2');
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveFocus();
  });

  it('"Diário Oficial" leva à lista', async () => {
    api((url) =>
      url.pathname.startsWith('/processos')
        ? json(200, detalhe())
        : json(
            200,
            url.pathname.endsWith('/tribunais')
              ? []
              : { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 },
          ),
    );
    const { router, usuario } = renderizarEm(caminho);
    await screen.findByRole('heading', { level: 1 });

    await usuario.click(screen.getByRole('link', { name: 'Diário Oficial' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/comunicacoes'),
    );
  });

  it('o cabeçalho do AppShell tem o selo SIJ e o sino só no detalhe', async () => {
    api((url) =>
      url.pathname.startsWith('/processos')
        ? json(200, detalhe())
        : json(
            200,
            url.pathname.endsWith('/tribunais')
              ? []
              : { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 },
          ),
    );
    const { router } = renderizarEm(caminho);
    await screen.findByRole('heading', { level: 1 });

    const cabecalho = screen.getByRole('banner');
    expect(within(cabecalho).getByText('SIJ')).toBeInTheDocument();
    const sino = within(cabecalho).getByRole('button', {
      name: 'Notificações',
    });
    expect(sino).toBeDisabled();
    expect(sino).toHaveAttribute('aria-disabled', 'true');

    await act(async () => {
      await router.navigate('/comunicacoes');
    });
    await screen.findByRole('main', { name: 'Comunicações' });
    expect(
      within(screen.getByRole('banner')).queryByText('SIJ'),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).queryByRole('button', {
        name: 'Notificações',
      }),
    ).not.toBeInTheDocument();
  });
});
