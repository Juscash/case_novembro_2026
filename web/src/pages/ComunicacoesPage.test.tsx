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
import type { Comunicacao, PaginaComunicacoes } from '../lib/comunicacoes';
import { lerToken, salvarToken } from '../lib/sessao';
import { tokenValido } from '../test/token';

function comunicacao(
  id: number,
  extra: Partial<Comunicacao> = {},
): Comunicacao {
  return {
    id,
    dataDisponibilizacao: '2025-06-15',
    tipoComunicacao: 'Intimação',
    texto: `Texto da comunicação ${id}.`,
    siglaTribunal: 'TJSP',
    destinatarios: [
      { nome: 'Amélia Mascarenhas Macedo', polo: 'A' },
      { nome: 'Paula Silva Santos', polo: 'P' },
    ],
    processo: {
      numero: '54490243320218120119',
      numeroMascara: '5449024-33.2021.8.12.0119',
      classe: 'Procedimento comum',
    },
    ...extra,
  };
}

function pagina(
  page: number,
  items: Comunicacao[],
  totalPages = 1,
): PaginaComunicacoes {
  return { items, page, pageSize: 10, total: totalPages * 10, totalPages };
}

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status });

const urlDe = (entrada: RequestInfo | URL) =>
  new URL(entrada instanceof Request ? entrada.url : entrada);

const TRIBUNAIS = [
  { sigla: 'TJMS', nome: 'Tribunal de Justiça de Mato Grosso do Sul' },
  { sigla: 'TJSP', nome: 'Tribunal de Justiça de São Paulo' },
];

const ehComunicacoes = (entrada: RequestInfo | URL) =>
  urlDe(entrada).pathname.endsWith('/comunicacoes');

function apiComPaginas(
  porPagina: Record<number, () => Response | Promise<Response>>,
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((entrada) => {
    if (urlDe(entrada).pathname.endsWith('/tribunais')) {
      return Promise.resolve(json(200, TRIBUNAIS));
    }
    const page = Number(urlDe(entrada).searchParams.get('page'));
    const resposta = porPagina[page];
    if (!resposta) throw new Error(`página ${page} não simulada`);
    return Promise.resolve(resposta());
  });
}

function adiada() {
  let resolver!: (r: Response) => void;
  const promessa = new Promise<Response>((r) => (resolver = r));
  return { promessa, resolver };
}

const paginasChamadas = (fetchMock: ReturnType<typeof apiComPaginas>) =>
  fetchMock.mock.calls
    .filter(([entrada]) => ehComunicacoes(entrada))
    .map(([entrada]) => urlDe(entrada).searchParams.get('page'));

const chamadasDaLista = (fetchMock: ReturnType<typeof apiComPaginas>) =>
  fetchMock.mock.calls.filter(([entrada]) => ehComunicacoes(entrada)).length;

let transborda: (texto: string) => boolean = () => false;
const observadores: ObservadorFalso[] = [];

class ObservadorFalso {
  conectado = true;
  alvos: Element[] = [];
  constructor(private readonly callback: ResizeObserverCallback) {
    observadores.push(this);
  }
  observe(alvo: Element) {
    this.alvos.push(alvo);
    this.callback([], this);
  }
  disconnect() {
    this.conectado = false;
  }
  unobserve() {}
  disparar() {
    if (this.conectado) this.callback([], this);
  }
}

function simularMedidas() {
  vi.stubGlobal('ResizeObserver', ObservadorFalso);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(57);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    function (this: Element) {
      const truncado = this.classList.contains('line-clamp-3');
      return truncado && transborda(this.textContent ?? '') ? 96 : 57;
    },
  );
}

function renderizarEm(url: string) {
  salvarToken(tokenValido());
  const router = createMemoryRouter(rotas, { initialEntries: [url] });
  const resultado = render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { router, usuario: userEvent.setup(), ...resultado };
}

const busca = (router: ReturnType<typeof createMemoryRouter>) =>
  router.state.location.search;

const cards = () => screen.queryAllByRole('article');

describe('ComunicacoesPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
    observadores.length = 0;
    transborda = () => false;
    simularMedidas();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('3.5 — lista com estados', () => {
    it('mostra o skeleton enquanto a API não responde', async () => {
      apiComPaginas({ 1: () => new Promise<Response>(() => {}) });
      renderizarEm('/comunicacoes');

      const skeleton = await screen.findByRole('status', {
        name: 'Carregando comunicações',
      });
      expect(skeleton).toHaveAttribute('aria-busy', 'true');
      expect(cards()).toHaveLength(0);
      expect(
        screen.getByRole('main', { name: 'Comunicações' }),
      ).toBeInTheDocument();
    });

    it('mostra o título, a descrição e um card por item, com todos os campos', async () => {
      apiComPaginas({
        1: () =>
          json(
            200,
            pagina(1, [
              comunicacao(1),
              comunicacao(2, {
                dataDisponibilizacao: '2025-01-31',
                siglaTribunal: 'TJMS',
                tipoComunicacao: 'Citação',
                processo: {
                  numero: '00000000000000000000',
                  numeroMascara: '0000000-00.0000.0.00.0000',
                  classe: 'Cumprimento de sentença',
                },
              }),
            ]),
          ),
      });
      renderizarEm('/comunicacoes');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Comunicações' }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          'Acompanhe as comunicações processuais obtidas do Diário de Justiça Eletrônico Nacional, organizadas e salvas automaticamente para sua consulta.',
        ),
      ).toBeInTheDocument();
      expect(cards()).toHaveLength(2);

      const primeiro = within(cards()[0]);
      for (const rotulo of [
        'Processo',
        'Data',
        'Tribunal',
        'Tipo da comunicação',
        'Destinatários',
        'Conteúdo',
      ]) {
        expect(primeiro.getByText(rotulo)).toBeInTheDocument();
      }
      expect(
        primeiro.getByRole('link', {
          name: '5449024-33.2021.8.12.0119 - Procedimento comum',
        }),
      ).toBeInTheDocument();
      expect(primeiro.getByText('15/06/2025')).toBeInTheDocument();
      expect(primeiro.getByText('TJSP')).toBeInTheDocument();
      expect(primeiro.getByText('Intimação')).toBeInTheDocument();
      expect(
        primeiro.getByText('Amélia Mascarenhas Macedo, Paula Silva Santos'),
      ).toBeInTheDocument();
      expect(primeiro.getByText('Texto da comunicação 1.')).toBeInTheDocument();

      const segundo = within(cards()[1]);
      expect(
        segundo.getByRole('link', {
          name: '0000000-00.0000.0.00.0000 - Cumprimento de sentença',
        }),
      ).toBeInTheDocument();
      expect(segundo.getByText('31/01/2025')).toBeInTheDocument();
      expect(segundo.getByText('TJMS')).toBeInTheDocument();
      expect(segundo.getByText('Citação')).toBeInTheDocument();
    });

    it.each([
      ['nenhum destinatário', [], ''],
      [
        'um destinatário',
        [{ nome: 'Lavínia de Jesus', polo: 'A' }],
        'Lavínia de Jesus',
      ],
      [
        'três destinatários',
        [
          { nome: 'A Um', polo: 'A' },
          { nome: 'B Dois', polo: 'P' },
          { nome: 'C Três', polo: 'P' },
        ],
        'A Um, B Dois, C Três',
      ],
    ])('destinatários: %s', async (_, destinatarios, esperado) => {
      apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1, { destinatarios })])),
      });
      renderizarEm('/comunicacoes');

      await screen.findByRole('article');
      const valor = screen.getByText('Destinatários').nextElementSibling;
      expect(valor).toHaveTextContent(esperado, { normalizeWhitespace: true });
      if (esperado === '') expect(valor?.textContent).toBe('');
    });

    it('lista vazia mostra o estado vazio, sem paginação', async () => {
      apiComPaginas({ 1: () => json(200, pagina(1, [], 0)) });
      const { router } = renderizarEm('/comunicacoes');

      await screen.findByText('Nenhuma comunicação encontrada');
      const vazio = screen.getByRole('status');
      expect(
        within(vazio).getByText('Nenhuma comunicação encontrada'),
      ).toBeInTheDocument();
      expect(
        within(vazio).getByText(
          'Não encontramos resultados para os filtros aplicados. Tente ajustar os critérios de busca.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: 'Paginação' }),
      ).not.toBeInTheDocument();
      expect(busca(router)).toBe('');
    });

    it.each([
      ['falha de rede', () => Promise.reject(new TypeError('Failed to fetch'))],
      ['500', () => json(500, { message: 'erro' })],
      ['400', () => json(400, { message: ['page inválido'] })],
    ])(
      '%s mostra o erro, e "Tentar novamente" repete a consulta',
      async (_, falha) => {
        let tentativas = 0;
        const fetchMock = apiComPaginas({
          1: () =>
            ++tentativas === 1
              ? falha()
              : json(200, pagina(1, [comunicacao(1)])),
        });
        const { usuario } = renderizarEm('/comunicacoes');

        const erro = await screen.findByRole('alert');
        expect(
          within(erro).getByText('Não foi possível carregar as comunicações.'),
        ).toBeInTheDocument();
        expect(cards()).toHaveLength(0);

        await usuario.click(
          within(erro).getByRole('button', { name: 'Tentar novamente' }),
        );

        expect(await screen.findByRole('article')).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(chamadasDaLista(fetchMock)).toBe(2);
      },
    );

    it('enquanto "Tentar novamente" está pendente, mostra o skeleton no lugar do erro', async () => {
      const segunda = adiada();
      let tentativas = 0;
      apiComPaginas({
        1: () => (++tentativas === 1 ? json(500, {}) : segunda.promessa),
      });
      const { usuario } = renderizarEm('/comunicacoes');

      const erro = await screen.findByRole('alert');
      await usuario.click(
        within(erro).getByRole('button', { name: 'Tentar novamente' }),
      );

      expect(
        await screen.findByRole('status', { name: 'Carregando comunicações' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      act(() => {
        segunda.resolver(json(200, pagina(1, [comunicacao(1)])));
      });
      expect(await screen.findByRole('article')).toBeInTheDocument();
    });

    it('uma atualização em segundo plano que falha mantém a lista já carregada', async () => {
      const atualizacao = adiada();
      let chamadasPagina1 = 0;
      const fetchMock = apiComPaginas({
        1: () =>
          ++chamadasPagina1 === 1
            ? json(200, pagina(1, [comunicacao(1)], 2))
            : atualizacao.promessa,
        2: () => json(200, pagina(2, [comunicacao(11)], 2)),
      });
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByText('Texto da comunicação 1.');

      await usuario.click(screen.getByRole('link', { name: /Próximo/ }));
      await screen.findByText('Texto da comunicação 11.');

      await act(async () => {
        await router.navigate(-1);
      });
      expect(
        await screen.findByText('Texto da comunicação 1.'),
      ).toBeInTheDocument();
      await waitFor(() => expect(chamadasDaLista(fetchMock)).toBe(3));

      act(() => {
        atualizacao.resolver(json(500, {}));
      });
      await waitFor(() => expect(chamadasPagina1).toBe(2));
      await act(async () => {
        await Promise.resolve();
      });

      expect(screen.getByText('Texto da comunicação 1.')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('status', { name: 'Carregando comunicações' }),
      ).not.toBeInTheDocument();
    });

    it('200 sem o envelope esperado mostra o erro, e não uma lista quebrada', async () => {
      apiComPaginas({ 1: () => json(200, { accessToken: 'x' }) });
      renderizarEm('/comunicacoes');

      const erro = await screen.findByRole('alert');
      expect(
        within(erro).getByText('Não foi possível carregar as comunicações.'),
      ).toBeInTheDocument();
      expect(cards()).toHaveLength(0);
    });

    it('401 encerra a sessão e leva a /login com a página no destino (regra da 3.4)', async () => {
      apiComPaginas({ 2: () => json(401, { message: 'Unauthorized' }) });
      const { router } = renderizarEm('/comunicacoes?page=2');

      expect(
        await screen.findByRole('main', { name: 'Login' }),
      ).toBeInTheDocument();
      expect(lerToken()).toBeNull();
      expect(router.state.location.state).toEqual({
        destino: '/comunicacoes?page=2',
      });
    });

    it('clicar no link do processo abre o detalhe', async () => {
      apiComPaginas({ 1: () => json(200, pagina(1, [comunicacao(1)])) });
      const { router, usuario } = renderizarEm('/comunicacoes');

      await usuario.click(
        await screen.findByRole('link', {
          name: '5449024-33.2021.8.12.0119 - Procedimento comum',
        }),
      );

      const detalhe = await screen.findByRole('main', { name: 'Processo' });
      expect(detalhe).toHaveAttribute(
        'data-numero',
        '5449024-33.2021.8.12.0119',
      );
      expect(router.state.location.pathname).toBe(
        '/processos/5449024-33.2021.8.12.0119',
      );
    });

    it('o link do processo cobre o card (stretched link), sem onClick no card', async () => {
      apiComPaginas({ 1: () => json(200, pagina(1, [comunicacao(1)])) });
      renderizarEm('/comunicacoes');

      const card = await screen.findByRole('article');
      const link = within(card).getByRole('link');
      expect(card).toHaveClass('relative');
      expect(link).toHaveClass('after:absolute', 'after:inset-0');
      expect(link.closest('h2')).not.toBeNull();
      expect(within(card).getAllByRole('link')).toHaveLength(1);
      expect(link.querySelector('button')).toBeNull();
    });

    it('pelo teclado, Tab até o link do processo e Enter abre o detalhe', async () => {
      apiComPaginas({ 1: () => json(200, pagina(1, [comunicacao(1)])) });
      const { usuario } = renderizarEm('/comunicacoes');
      const link = await screen.findByRole('link', {
        name: '5449024-33.2021.8.12.0119 - Procedimento comum',
      });

      link.focus();
      await usuario.keyboard('{Enter}');

      expect(
        await screen.findByRole('main', { name: 'Processo' }),
      ).toBeInTheDocument();
    });
  });

  describe('3.6 — Ler mais', () => {
    const longo = 'Texto longo. '.repeat(60);

    beforeEach(() => {
      transborda = (texto) => texto.length > 200;
    });

    it('texto de até 3 linhas não mostra "Ler mais"', async () => {
      apiComPaginas({ 1: () => json(200, pagina(1, [comunicacao(1)])) });
      renderizarEm('/comunicacoes');

      await screen.findByRole('article');
      expect(
        screen.queryByRole('button', { name: 'Ler mais' }),
      ).not.toBeInTheDocument();
    });

    it('texto longo vem truncado; "Ler mais" expande sem navegar e vira "Ler menos"', async () => {
      apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1, { texto: longo })])),
      });
      const { router, usuario } = renderizarEm('/comunicacoes');

      const botao = await screen.findByRole('button', { name: 'Ler mais' });
      const texto = document.getElementById(
        botao.getAttribute('aria-controls') ?? '',
      );
      expect(texto).toHaveClass('line-clamp-3');
      expect(botao).toHaveAttribute('aria-expanded', 'false');
      expect(botao).toHaveClass('relative', 'z-10');

      await usuario.click(botao);

      expect(botao).toHaveAccessibleName('Ler menos');
      expect(botao).toHaveAttribute('aria-expanded', 'true');
      expect(texto).not.toHaveClass('line-clamp-3');
      expect(router.state.location.pathname).toBe('/comunicacoes');
      expect(
        screen.queryByRole('main', { name: 'Processo' }),
      ).not.toBeInTheDocument();

      await usuario.click(botao);
      expect(botao).toHaveAccessibleName('Ler mais');
      expect(texto).toHaveClass('line-clamp-3');
      expect(router.state.location.pathname).toBe('/comunicacoes');
    });

    it('pelo teclado: Tab do link até "Ler mais"; Enter e Espaço alternam sem navegar', async () => {
      apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1, { texto: longo })])),
      });
      const { router, usuario } = renderizarEm('/comunicacoes');

      const link = await screen.findByRole('link', {
        name: '5449024-33.2021.8.12.0119 - Procedimento comum',
      });
      link.focus();
      await usuario.tab();
      const botao = screen.getByRole('button', { name: 'Ler mais' });
      expect(botao).toHaveFocus();

      await usuario.keyboard('{Enter}');
      expect(botao).toHaveAttribute('aria-expanded', 'true');
      await usuario.keyboard(' ');
      expect(botao).toHaveAttribute('aria-expanded', 'false');

      expect(router.state.location.pathname).toBe('/comunicacoes');
      expect(
        screen.queryByRole('main', { name: 'Processo' }),
      ).not.toBeInTheDocument();
    });

    it('remede quando o tamanho muda e desconecta o observer ao desmontar', async () => {
      transborda = () => false;
      apiComPaginas({ 1: () => json(200, pagina(1, [comunicacao(1)])) });
      const { unmount } = renderizarEm('/comunicacoes');

      await screen.findByRole('article');
      expect(
        screen.queryByRole('button', { name: 'Ler mais' }),
      ).not.toBeInTheDocument();
      const observador = observadores.at(-1)!;
      expect(observador.alvos[0]).toHaveTextContent('Texto da comunicação 1.');

      transborda = () => true;
      act(() => observador.disparar());
      expect(
        screen.getByRole('button', { name: 'Ler mais' }),
      ).toBeInTheDocument();

      transborda = () => false;
      act(() => observador.disparar());
      expect(
        screen.queryByRole('button', { name: 'Ler mais' }),
      ).not.toBeInTheDocument();

      unmount();
      expect(observadores.every((o) => !o.conectado)).toBe(true);
    });
  });

  describe('3.6 — paginação', () => {
    it('a página da URL vai para a API e fica marcada', async () => {
      const fetchMock = apiComPaginas({
        2: () => json(200, pagina(2, [comunicacao(11)], 3)),
      });
      renderizarEm('/comunicacoes?page=2');

      const nav = await screen.findByRole('navigation', { name: 'Paginação' });
      expect(paginasChamadas(fetchMock)).toEqual(['2']);
      expect(
        within(nav).getByRole('link', { name: 'Página 2' }),
      ).toHaveAttribute('aria-current', 'page');
      expect(
        within(nav).getByRole('link', { name: 'Página 1' }),
      ).not.toHaveAttribute('aria-current');
    });

    it('"Próximo" muda a URL, mostra o skeleton sem os cards anteriores e busca a página nova; "Voltar" do navegador retorna', async () => {
      const segunda = adiada();
      const fetchMock = apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1)], 2)),
        2: () => segunda.promessa,
      });
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByText('Texto da comunicação 1.');

      await usuario.click(screen.getByRole('link', { name: /Próximo/ }));

      expect(busca(router)).toBe('?page=2');
      expect(
        await screen.findByRole('status', { name: 'Carregando comunicações' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Texto da comunicação 1.'),
      ).not.toBeInTheDocument();
      expect(cards()).toHaveLength(0);

      act(() => {
        segunda.resolver(json(200, pagina(2, [comunicacao(11)], 2)));
      });
      expect(
        await screen.findByText('Texto da comunicação 11.'),
      ).toBeInTheDocument();
      expect(paginasChamadas(fetchMock)).toEqual(['1', '2']);

      await act(async () => {
        await router.navigate(-1);
      });
      expect(busca(router)).toBe('');
      expect(
        await screen.findByText('Texto da comunicação 1.'),
      ).toBeInTheDocument();
    });

    it('na troca de página, o topo do conteúdo volta para a vista', async () => {
      const original = Object.getOwnPropertyDescriptor(
        Element.prototype,
        'scrollIntoView',
      );
      const rolagem = vi.fn();
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        writable: true,
        value: rolagem,
      });
      onTestFinished(() => {
        if (original) {
          Object.defineProperty(Element.prototype, 'scrollIntoView', original);
        } else {
          delete (Element.prototype as Partial<Element>).scrollIntoView;
        }
      });
      apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1)], 2)),
        2: () => json(200, pagina(2, [comunicacao(11)], 2)),
      });
      const { usuario } = renderizarEm('/comunicacoes');
      const main = await screen.findByRole('main', { name: 'Comunicações' });
      await screen.findByRole('article');
      const naMontagem = rolagem.mock.calls.length;

      await usuario.click(screen.getByRole('link', { name: /Próximo/ }));
      await screen.findByText('Texto da comunicação 11.');

      expect(rolagem.mock.calls.length).toBe(naMontagem + 1);
      expect(rolagem.mock.contexts.at(-1)).toBe(main);
      expect(rolagem).toHaveBeenLastCalledWith({ block: 'start' });
    });

    it('ao entrar na página, o foco não vai para o título', async () => {
      apiComPaginas({ 1: () => json(200, pagina(1, [comunicacao(1)], 2)) });
      renderizarEm('/comunicacoes');

      const titulo = await screen.findByRole('heading', {
        level: 1,
        name: 'Comunicações',
      });
      await screen.findByRole('article');
      expect(titulo).not.toHaveFocus();
      expect(titulo).toHaveAttribute('tabindex', '-1');
    });

    it('na troca de página, o foco vai para o título depois que a nova página carrega', async () => {
      const segunda = adiada();
      apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1)], 2)),
        2: () => segunda.promessa,
      });
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByText('Texto da comunicação 1.');

      const proximo = screen.getByRole('link', { name: /Próximo/ });
      proximo.focus();
      await usuario.keyboard('{Enter}');

      await screen.findByRole('status', { name: 'Carregando comunicações' });

      act(() => {
        segunda.resolver(json(200, pagina(2, [comunicacao(11)], 2)));
      });
      await screen.findByText('Texto da comunicação 11.');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Comunicações' }),
      ).toHaveFocus();

      screen.getByRole('link', { name: /Anterior/ }).focus();
      await act(async () => {
        await router.navigate(-1);
      });
      await screen.findByText('Texto da comunicação 1.');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Comunicações' }),
      ).toHaveFocus();
    });

    it('clicar num número leva àquela página', async () => {
      const fetchMock = apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1)], 3)),
        3: () => json(200, pagina(3, [comunicacao(21)], 3)),
      });
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('article');

      await usuario.click(screen.getByRole('link', { name: 'Página 3' }));

      expect(
        await screen.findByText('Texto da comunicação 21.'),
      ).toBeInTheDocument();
      expect(busca(router)).toBe('?page=3');
      expect(paginasChamadas(fetchMock)).toEqual(['1', '3']);
    });

    it('na página 1, "Anterior" fica desabilitado; na última, "Próximo"', async () => {
      apiComPaginas({
        1: () => json(200, pagina(1, [comunicacao(1)], 2)),
        2: () => json(200, pagina(2, [comunicacao(11)], 2)),
      });
      const { usuario } = renderizarEm('/comunicacoes');

      const nav = await screen.findByRole('navigation', { name: 'Paginação' });
      const anterior = within(nav).getByText('Anterior');
      expect(anterior.closest('a')).toBeNull();
      expect(anterior).toHaveAttribute('aria-disabled', 'true');
      expect(
        within(nav).getByRole('link', { name: /Próximo/ }),
      ).toBeInTheDocument();

      await usuario.click(within(nav).getByRole('link', { name: /Próximo/ }));
      const nav2 = await screen.findByRole('navigation', { name: 'Paginação' });
      await waitFor(() =>
        expect(within(nav2).getByText('Próximo')).toHaveAttribute(
          'aria-disabled',
          'true',
        ),
      );
      expect(within(nav2).getByText('Próximo').closest('a')).toBeNull();
      expect(
        within(nav2).getByRole('link', { name: /Anterior/ }),
      ).toBeInTheDocument();
    });

    it.each([['abc'], ['0'], ['1.5'], ['-1']])(
      '?page=%s conta como página 1',
      async (valor) => {
        const fetchMock = apiComPaginas({
          1: () => json(200, pagina(1, [comunicacao(1)], 2)),
        });
        const { router } = renderizarEm(`/comunicacoes?page=${valor}`);

        const nav = await screen.findByRole('navigation', {
          name: 'Paginação',
        });
        expect(paginasChamadas(fetchMock)).toEqual(['1']);
        expect(
          within(nav).getByRole('link', { name: 'Página 1' }),
        ).toHaveAttribute('aria-current', 'page');
        expect(busca(router)).toBe(`?page=${valor}`);
      },
    );

    it('página acima do total: só depois da resposta, troca a URL (replace) pela última', async () => {
      const resposta99 = adiada();
      const fetchMock = apiComPaginas({
        99: () => resposta99.promessa,
        12: () => json(200, pagina(12, [comunicacao(120)], 12)),
      });
      const { router } = renderizarEm('/comunicacoes?page=99');

      await screen.findByRole('status', { name: 'Carregando comunicações' });
      expect(busca(router)).toBe('?page=99');

      act(() => {
        resposta99.resolver(json(200, pagina(99, [], 12)));
      });

      expect(
        await screen.findByText('Texto da comunicação 120.'),
      ).toBeInTheDocument();
      expect(busca(router)).toBe('?page=12');
      expect(router.state.historyAction).toBe('REPLACE');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Comunicações' }),
      ).not.toHaveFocus();
      expect(paginasChamadas(fetchMock)).toEqual(['99', '12']);
      expect(
        screen.queryByText('Nenhuma comunicação encontrada'),
      ).not.toBeInTheDocument();
    });

    it('página acima do total com erro na resposta: sem redirecionar', async () => {
      apiComPaginas({ 99: () => json(500, {}) });
      const { router } = renderizarEm('/comunicacoes?page=99');

      await screen.findByRole('alert');
      expect(busca(router)).toBe('?page=99');
    });

    it('lista vazia (totalPages 0): fica na página, sem redirecionar', async () => {
      const fetchMock = apiComPaginas({ 1: () => json(200, pagina(1, [], 0)) });
      const { router } = renderizarEm('/comunicacoes');

      await screen.findByText('Nenhuma comunicação encontrada');
      expect(busca(router)).toBe('');
      expect(router.state.historyAction).toBe('POP');
      expect(paginasChamadas(fetchMock)).toEqual(['1']);
    });

    it('com 12 páginas na página 6: 1 … 5 6 7 … 12', async () => {
      apiComPaginas({ 6: () => json(200, pagina(6, [comunicacao(51)], 12)) });
      renderizarEm('/comunicacoes?page=6');

      const nav = await screen.findByRole('navigation', { name: 'Paginação' });
      expect(
        within(nav)
          .getAllByRole('link', { name: /^Página / })
          .map((link) => link.textContent),
      ).toEqual(['1', '5', '6', '7', '12']);
      expect(within(nav).getAllByText('…')).toHaveLength(2);
    });

    it('página única não mostra paginação', async () => {
      apiComPaginas({ 1: () => json(200, pagina(1, [comunicacao(1)], 1)) });
      renderizarEm('/comunicacoes');

      await screen.findByRole('article');
      expect(
        screen.queryByRole('navigation', { name: 'Paginação' }),
      ).not.toBeInTheDocument();
    });
  });
});
