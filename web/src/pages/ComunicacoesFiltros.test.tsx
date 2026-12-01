import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '../app/Providers';
import { rotas } from '../app/rotas';
import { MENSAGEM_NUMERO_INVALIDO } from '../components/comunicacoes/Filtros';
import type { Comunicacao, PaginaComunicacoes } from '../lib/comunicacoes';
import { salvarToken } from '../lib/sessao';
import { tokenValido } from '../test/token';

const TRIBUNAIS = [
  { sigla: 'TJMS', nome: 'Tribunal de Justiça de Mato Grosso do Sul' },
  { sigla: 'TJSP', nome: 'Tribunal de Justiça de São Paulo' },
];

function comunicacao(id: number): Comunicacao {
  return {
    id,
    dataDisponibilizacao: '2025-02-10',
    tipoComunicacao: 'Intimação',
    texto: `Texto ${id}.`,
    siglaTribunal: 'TJSP',
    destinatarios: [{ nome: 'Carla Nunes', polo: 'A' }],
    processo: {
      numero: '54490243320218120119',
      numeroMascara: '5449024-33.2021.8.12.0119',
      classe: 'Procedimento comum',
    },
  };
}

const pagina = (items: Comunicacao[], totalPages = 1): PaginaComunicacoes => ({
  items,
  page: 1,
  pageSize: 10,
  total: items.length,
  totalPages,
});

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status });

const urlDe = (entrada: RequestInfo | URL) =>
  new URL(entrada instanceof Request ? entrada.url : entrada);

function api(
  lista: (p: URLSearchParams) => PaginaComunicacoes = () =>
    pagina([comunicacao(1)]),
) {
  const consultas: Record<string, string>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((entrada) => {
    const url = urlDe(entrada);
    if (url.pathname.endsWith('/tribunais')) {
      return Promise.resolve(json(200, TRIBUNAIS));
    }
    consultas.push(Object.fromEntries(url.searchParams));
    return Promise.resolve(json(200, lista(url.searchParams)));
  });
  return consultas;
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

const busca = (router: ReturnType<typeof createMemoryRouter>) =>
  Object.fromEntries(new URLSearchParams(router.state.location.search));

const campoNumero = () =>
  screen.getByRole('textbox', { name: 'Buscar por número do processo' });
const seletorTribunal = () =>
  screen.getByRole('combobox', { name: 'Tribunal' });
const escolherTribunal = async (
  usuario: ReturnType<typeof userEvent.setup>,
  valor: string,
) => {
  await waitFor(() =>
    expect(within(seletorTribunal()).getAllByRole('option')).toHaveLength(3),
  );
  await usuario.selectOptions(seletorTribunal(), valor);
};
const gatilhoPeriodo = () => screen.getByRole('button', { name: /^Período/ });
const grade = (mes: RegExp) => screen.getByRole('grid', { name: mes });
const dia = (mes: RegExp, numero: number) =>
  within(grade(mes))
    .getAllByRole('button')
    .find(
      (b) =>
        b.textContent === String(numero) &&
        !b.closest('td')?.className.includes('fora'),
    )!;

describe('Filtros da lista (3.7)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('número do processo', () => {
    it('com máscara + Enter vai para a URL e para a API, e volta para a página 1', async () => {
      const consultas = api(() => pagina([comunicacao(1)], 3));
      const { router, usuario } = renderizarEm('/comunicacoes?page=3');
      await screen.findByRole('article');

      await usuario.type(campoNumero(), '5449024-33.2021.8.12.0119{Enter}');

      await waitFor(() =>
        expect(busca(router)).toEqual({
          numeroProcesso: '5449024-33.2021.8.12.0119',
        }),
      );
      await waitFor(() =>
        expect(consultas.at(-1)).toEqual({
          page: '1',
          numeroProcesso: '5449024-33.2021.8.12.0119',
        }),
      );
    });

    it('sem máscara é aplicado depois de 400 ms sem digitar, em máscara', async () => {
      api();
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('article');

      await usuario.type(campoNumero(), '54490243320218120119');
      expect(busca(router)).toEqual({});

      await waitFor(
        () =>
          expect(busca(router)).toEqual({
            numeroProcesso: '5449024-33.2021.8.12.0119',
          }),
        { timeout: 2000 },
      );
    });

    it('não aplica antes de 400 ms', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      api();
      const { router } = renderizarEm('/comunicacoes');
      await screen.findByRole('article');
      const usuario = userEvent.setup({
        advanceTimers: vi.advanceTimersByTime,
      });

      await usuario.type(campoNumero(), '54490243320218120119');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(busca(router)).toEqual({});
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });
      expect(busca(router)).toEqual({
        numeroProcesso: '5449024-33.2021.8.12.0119',
      });
    });

    it('incompleto mostra a mensagem sob o campo e não chama a API', async () => {
      const consultas = api();
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('article');
      const antes = consultas.length;

      await usuario.type(campoNumero(), '5449024{Enter}');

      const mensagem = screen.getByText(MENSAGEM_NUMERO_INVALIDO);
      expect(campoNumero()).toHaveAttribute('aria-invalid', 'true');
      expect(campoNumero()).toHaveAttribute('aria-describedby', mensagem.id);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 500));
      });
      expect(busca(router)).toEqual({});
      expect(consultas).toHaveLength(antes);
    });

    it('apagar o número remove o filtro', async () => {
      api();
      const { router, usuario } = renderizarEm(
        '/comunicacoes?numeroProcesso=5449024-33.2021.8.12.0119',
      );
      await screen.findByRole('article');
      expect(campoNumero()).toHaveValue('5449024-33.2021.8.12.0119');

      await usuario.clear(campoNumero());
      await usuario.keyboard('{Enter}');

      await waitFor(() => expect(busca(router)).toEqual({}));
    });

    it('o campo mantém o foco e o texto enquanto a lista recarrega', async () => {
      let responder!: (r: Response) => void;
      vi.spyOn(globalThis, 'fetch').mockImplementation((entrada) => {
        const url = urlDe(entrada);
        if (url.pathname.endsWith('/tribunais')) {
          return Promise.resolve(json(200, TRIBUNAIS));
        }
        if (!url.searchParams.has('numeroProcesso')) {
          return Promise.resolve(json(200, pagina([comunicacao(1)], 2)));
        }
        return new Promise<Response>((r) => (responder = r));
      });
      const { usuario } = renderizarEm('/comunicacoes?page=2');
      await screen.findByRole('article');

      await usuario.type(campoNumero(), '5449024-33.2021.8.12.0119{Enter}');

      await screen.findByRole('status', { name: 'Carregando comunicações' });
      expect(campoNumero()).toHaveFocus();
      expect(campoNumero()).toHaveValue('5449024-33.2021.8.12.0119');
      expect(
        screen.getByRole('heading', { level: 1, name: 'Comunicações' }),
      ).toBeInTheDocument();

      act(() => responder(json(200, pagina([comunicacao(2)]))));
      await screen.findByText('Texto 2.');
      expect(campoNumero()).toHaveFocus();
    });
  });

  describe('tribunal', () => {
    it('lista os tribunais da API, aplica a sigla e "Todos" remove o filtro', async () => {
      const consultas = api();
      const { router, usuario } = renderizarEm('/comunicacoes?page=2');
      await screen.findByRole('article');

      await waitFor(() =>
        expect(within(seletorTribunal()).getAllByRole('option')).toHaveLength(
          3,
        ),
      );
      expect(
        within(seletorTribunal())
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual([
        'Todos',
        'TJMS — Tribunal de Justiça de Mato Grosso do Sul',
        'TJSP — Tribunal de Justiça de São Paulo',
      ]);
      expect(screen.getByText('Selecione um tribunal')).toBeInTheDocument();

      await usuario.selectOptions(seletorTribunal(), 'TJSP');
      expect(busca(router)).toEqual({ tribunal: 'TJSP' });
      await waitFor(() =>
        expect(consultas.at(-1)).toEqual({ page: '1', tribunal: 'TJSP' }),
      );
      expect(
        within(seletorTribunal().parentElement!).getByText('TJSP'),
      ).toBeInTheDocument();

      await usuario.selectOptions(seletorTribunal(), '');
      expect(busca(router)).toEqual({});
    });
  });

  it('um tribunal da URL fora da lista continua selecionado e vai para a API', async () => {
    const consultas = api();
    renderizarEm('/comunicacoes?tribunal=TJXX');
    await screen.findByRole('article');
    await waitFor(() =>
      expect(within(seletorTribunal()).getAllByRole('option')).toHaveLength(4),
    );

    expect(seletorTribunal()).toHaveValue('TJXX');
    expect(
      within(seletorTribunal()).getByRole('option', { name: 'TJXX' }),
    ).toBeInTheDocument();
    expect(consultas[0]).toEqual({ page: '1', tribunal: 'TJXX' });
  });

  it('página acima do total com filtros: vai para a última sem perder os filtros', async () => {
    const consultas = api((p) =>
      p.get('page') === '2' ? pagina([comunicacao(2)], 2) : pagina([], 2),
    );
    const { router } = renderizarEm('/comunicacoes?tribunal=TJSP&page=9');
    await screen.findByText('Texto 2.');

    expect(busca(router)).toEqual({ tribunal: 'TJSP', page: '2' });
    expect(consultas.at(-1)).toEqual({ page: '2', tribunal: 'TJSP' });
  });

  describe('período', () => {
    it('dois cliques aplicam o intervalo (em qualquer ordem), fecham o popover e mostram as datas no gatilho', async () => {
      const consultas = api();
      const { router, usuario } = renderizarEm(
        '/comunicacoes?dataInicio=2025-02-03&dataFim=2025-02-05',
      );
      await screen.findByRole('article');

      await usuario.click(gatilhoPeriodo());
      const dialogo = screen.getByRole('dialog', { name: 'Escolher período' });
      expect(within(dialogo).getByText('Janeiro 2025')).toBeInTheDocument();
      expect(within(dialogo).getByText('Fevereiro 2025')).toBeInTheDocument();

      await usuario.click(dia(/fevereiro/i, 20));
      expect(busca(router)).toEqual({
        dataInicio: '2025-02-03',
        dataFim: '2025-02-05',
      });
      await usuario.click(dia(/fevereiro/i, 1));

      expect(busca(router)).toEqual({
        dataInicio: '2025-02-01',
        dataFim: '2025-02-20',
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(gatilhoPeriodo()).toHaveTextContent('01/02/2025 - 20/02/2025');
      expect(gatilhoPeriodo()).toHaveFocus();
      await waitFor(() =>
        expect(consultas.at(-1)).toEqual({
          page: '1',
          dataInicio: '2025-02-01',
          dataFim: '2025-02-20',
        }),
      );
    });

    it('dois cliques no mesmo dia aplicam um período de um dia', async () => {
      api();
      const { router, usuario } = renderizarEm(
        '/comunicacoes?dataInicio=2025-02-03&dataFim=2025-02-05',
      );
      await screen.findByRole('article');

      await usuario.click(gatilhoPeriodo());
      await usuario.click(dia(/fevereiro/i, 10));
      await usuario.click(dia(/fevereiro/i, 10));

      expect(busca(router)).toEqual({
        dataInicio: '2025-02-10',
        dataFim: '2025-02-10',
      });
    });

    it('o intervalo aparece com início e fim verdes e o meio cinza; dias de outro mês ficam sem cor', async () => {
      api();
      const { usuario } = renderizarEm(
        '/comunicacoes?dataInicio=2025-02-01&dataFim=2025-02-20',
      );
      await screen.findByRole('article');
      await usuario.click(gatilhoPeriodo());

      const dialogo = screen.getByRole('dialog');
      const celula = (iso: string, fora = false) =>
        dialogo.querySelector(
          `td[data-day="${iso}"]${fora ? '[data-outside]' : ':not([data-outside])'}`,
        )!;
      expect(celula('2025-02-01').className).toContain('bg-calendar-selected');
      expect(celula('2025-02-20').className).toContain('bg-calendar-selected');
      expect(celula('2025-02-10').className).toContain('bg-calendar-range');
      expect(celula('2025-02-21').className).not.toMatch(/calendar/);
      const foraDoMes = celula('2025-02-01', true);
      expect(foraDoMes.className).toContain('fora');
      expect(foraDoMes.className).toContain('text-text-disabled');
    });

    it('sem período, o mês atual aparece à direita', async () => {
      api();
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('article');
      await usuario.click(gatilhoPeriodo());

      const meses = [
        'Janeiro',
        'Fevereiro',
        'Março',
        'Abril',
        'Maio',
        'Junho',
        'Julho',
        'Agosto',
        'Setembro',
        'Outubro',
        'Novembro',
        'Dezembro',
      ];
      const hoje = new Date();
      const atual = `${meses[hoje.getMonth()]} ${hoje.getFullYear()}`;
      const legendas = within(screen.getByRole('dialog'))
        .getAllByRole('status')
        .map((s) => s.textContent);
      expect(legendas.at(-1)).toBe(atual);
    });

    it('Esc fecha sem aplicar e devolve o foco; clique fora também fecha', async () => {
      api();
      const { router, usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('article');

      await usuario.click(gatilhoPeriodo());
      await usuario.click(
        within(screen.getAllByRole('grid')[1]).getAllByRole('button')[10],
      );
      await usuario.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(gatilhoPeriodo()).toHaveFocus();
      expect(busca(router)).toEqual({});

      await usuario.click(gatilhoPeriodo());
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await usuario.click(screen.getByRole('heading', { level: 1 }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('o foco fica preso no popover com Tab e Shift+Tab', async () => {
      api();
      const { usuario } = renderizarEm('/comunicacoes');
      await screen.findByRole('article');
      await usuario.click(gatilhoPeriodo());
      const dialogo = screen.getByRole('dialog');

      for (let i = 0; i < 6; i++) {
        await usuario.tab();
        expect(dialogo.contains(document.activeElement)).toBe(true);
      }
      for (let i = 0; i < 6; i++) {
        await usuario.tab({ shift: true });
        expect(dialogo.contains(document.activeElement)).toBe(true);
      }
    });

    it('entre o primeiro e o segundo clique, só o dia escolhido aparece marcado', async () => {
      api();
      const { usuario } = renderizarEm(
        '/comunicacoes?dataInicio=2025-02-03&dataFim=2025-02-05',
      );
      await screen.findByRole('article');
      await usuario.click(gatilhoPeriodo());
      const dialogo = screen.getByRole('dialog');
      const celula = (iso: string) =>
        dialogo.querySelector(`td[data-day="${iso}"]:not([data-outside])`)!;

      await usuario.click(dia(/fevereiro/i, 20));

      expect(celula('2025-02-20').className).toContain('bg-calendar-selected');
      expect(celula('2025-02-04').className).not.toMatch(/calendar/);
      expect(celula('2025-02-10').className).not.toMatch(/calendar/);
      expect(celula('2025-02-03').className).not.toMatch(/calendar/);
    });

    it('"Limpar período" com o popover aberto fecha o popover', async () => {
      api();
      const { router, usuario } = renderizarEm(
        '/comunicacoes?dataInicio=2025-02-01&dataFim=2025-02-20',
      );
      await screen.findByRole('article');
      await usuario.click(gatilhoPeriodo());
      await usuario.click(dia(/fevereiro/i, 10));

      await usuario.click(
        screen.getByRole('button', { name: 'Limpar período' }),
      );

      expect(busca(router)).toEqual({});
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(gatilhoPeriodo()).toHaveFocus();
    });

    it('"Limpar período" remove as duas datas', async () => {
      api();
      const { router, usuario } = renderizarEm(
        '/comunicacoes?dataInicio=2025-02-01&dataFim=2025-02-20',
      );
      await screen.findByRole('article');

      await usuario.click(
        screen.getByRole('button', { name: 'Limpar período' }),
      );

      expect(busca(router)).toEqual({});
      expect(gatilhoPeriodo()).toHaveTextContent('Data inicial - Data final');
      expect(
        screen.queryByRole('button', { name: 'Limpar período' }),
      ).not.toBeInTheDocument();
    });
  });

  it('valores inválidos na URL são ignorados e não vão à API', async () => {
    const consultas = api();
    renderizarEm(
      '/comunicacoes?numeroProcesso=123&tribunal=T-J&dataInicio=2025-13-01&dataFim=2025-13-02',
    );
    await screen.findByRole('article');
    expect(consultas[0]).toEqual({ page: '1' });
    expect(campoNumero()).toHaveValue('');
  });

  it('Voltar do navegador devolve os filtros anteriores aos controles', async () => {
    api();
    const { router, usuario } = renderizarEm(
      '/comunicacoes?numeroProcesso=5449024-33.2021.8.12.0119',
    );
    await screen.findByRole('article');

    await escolherTribunal(usuario, 'TJMS');
    await usuario.clear(campoNumero());
    await usuario.keyboard('{Enter}');
    await waitFor(() => expect(busca(router)).toEqual({ tribunal: 'TJMS' }));

    await act(async () => {
      await router.navigate(-1);
    });
    expect(busca(router)).toEqual({
      numeroProcesso: '5449024-33.2021.8.12.0119',
      tribunal: 'TJMS',
    });
    expect(campoNumero()).toHaveValue('5449024-33.2021.8.12.0119');

    await act(async () => {
      await router.navigate(-1);
    });
    expect(busca(router)).toEqual({
      numeroProcesso: '5449024-33.2021.8.12.0119',
    });
    expect(screen.getByText('Selecione um tribunal')).toBeInTheDocument();
  });

  it('lista filtrada vazia mostra o estado vazio com os textos exatos', async () => {
    api((p) => (p.has('tribunal') ? pagina([], 0) : pagina([comunicacao(1)])));
    const { usuario } = renderizarEm('/comunicacoes');
    await screen.findByRole('article');

    await escolherTribunal(usuario, 'TJMS');

    expect(
      await screen.findByText('Nenhuma comunicação encontrada'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Não encontramos resultados para os filtros aplicados. Tente ajustar os critérios de busca.',
      ),
    ).toBeInTheDocument();
  });

  it('o primeiro carregamento mostra o skeleton completo, com o card de filtros', async () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(
      new Promise<Response>(() => {}),
    );
    renderizarEm('/comunicacoes');
    const skeleton = await screen.findByRole('status', {
      name: 'Carregando comunicações',
    });
    expect(skeleton.children).toHaveLength(4);
    expect(
      screen.queryByRole('region', { name: 'Filtros' }),
    ).not.toBeInTheDocument();
  });

  it('a paginação mantém os filtros', async () => {
    const consultas = api(() => pagina([comunicacao(1)], 3));
    const { router, usuario } = renderizarEm(
      '/comunicacoes?tribunal=TJSP&dataInicio=2025-02-01&dataFim=2025-02-20',
    );
    await screen.findByRole('article');

    await usuario.click(screen.getByRole('link', { name: 'Página 2' }));

    await waitFor(() =>
      expect(busca(router)).toEqual({
        tribunal: 'TJSP',
        dataInicio: '2025-02-01',
        dataFim: '2025-02-20',
        page: '2',
      }),
    );
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        page: '2',
        tribunal: 'TJSP',
        dataInicio: '2025-02-01',
        dataFim: '2025-02-20',
      }),
    );
  });

  it('um filtro trocado enquanto a página nova carrega cancela o foco no título', async () => {
    let responder!: (r: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockImplementation((entrada) => {
      const url = urlDe(entrada);
      if (url.pathname.endsWith('/tribunais')) {
        return Promise.resolve(json(200, TRIBUNAIS));
      }
      const semFiltro = !url.searchParams.has('tribunal');
      if (semFiltro && url.searchParams.get('page') === '1') {
        return new Promise<Response>((r) => (responder = r));
      }
      return Promise.resolve(json(200, pagina([comunicacao(1)], 3)));
    });
    const { usuario } = renderizarEm('/comunicacoes?page=2');
    await screen.findByRole('article');

    await usuario.click(screen.getByRole('link', { name: 'Página 1' }));
    await screen.findByRole('status', { name: 'Carregando comunicações' });
    await escolherTribunal(usuario, 'TJSP');
    await screen.findByRole('article');
    act(() => responder(json(200, pagina([comunicacao(2)], 3))));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Comunicações' }),
    ).not.toHaveFocus();
    expect(seletorTribunal()).toHaveFocus();
  });

  it('trocar de filtro na página 3 não move o foco para o título', async () => {
    api(() => pagina([comunicacao(1)], 3));
    const { usuario } = renderizarEm('/comunicacoes?page=3');
    await screen.findByRole('article');

    await escolherTribunal(usuario, 'TJSP');
    await screen.findByRole('article');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Comunicações' }),
    ).not.toHaveFocus();
  });
});
