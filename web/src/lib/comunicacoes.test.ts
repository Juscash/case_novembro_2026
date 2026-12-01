import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buscaDaPagina,
  buscarComunicacoes,
  chaveComunicacoes,
  formatarData,
  itensDaPaginacao,
  lerPagina,
} from './comunicacoes';
import { CHAVE_TOKEN } from './sessao';

describe('lerPagina', () => {
  it.each([
    ['', 1],
    ['page=1', 1],
    ['page=2', 2],
    ['page=12', 12],
    ['page=007', 7],
  ])('"%s" → %i', (busca, esperado) => {
    expect(lerPagina(new URLSearchParams(busca))).toBe(esperado);
  });

  it.each([
    ['page=abc'],
    ['page=0'],
    ['page=-1'],
    ['page=1.5'],
    ['page='],
    ['page=%202'],
    ['page=99999999999999999999'],
  ])('"%s" inválido conta como página 1', (busca) => {
    expect(lerPagina(new URLSearchParams(busca))).toBe(1);
  });
});

describe('buscaDaPagina', () => {
  it('página 1 fica sem `page`; as outras levam `page`', () => {
    const vazia = new URLSearchParams('');
    expect(buscaDaPagina(vazia, 1)).toBe('');
    expect(buscaDaPagina(vazia, 3)).toBe('?page=3');
    expect(buscaDaPagina(new URLSearchParams('page=3'), 1)).toBe('');
  });

  it('mantém os outros parâmetros da URL', () => {
    const atual = new URLSearchParams('x=1&page=2');
    expect(buscaDaPagina(atual, 5)).toBe('?x=1&page=5');
    expect(buscaDaPagina(atual, 1)).toBe('?x=1');
  });
});

describe('formatarData', () => {
  it('converte YYYY-MM-DD em DD/MM/YYYY sem depender do fuso', () => {
    expect(formatarData('2025-06-15')).toBe('15/06/2025');
    expect(formatarData('2025-01-01')).toBe('01/01/2025');
    expect(formatarData('2024-12-31')).toBe('31/12/2024');
  });

  it('fora do formato, devolve o texto como veio', () => {
    expect(formatarData('15/06/2025')).toBe('15/06/2025');
    expect(formatarData('2025-06-15T00:00:00Z')).toBe('2025-06-15T00:00:00Z');
  });
});

describe('itensDaPaginacao', () => {
  it.each([
    [1, 1, [1]],
    [1, 2, [1, 2]],
    [4, 7, [1, 2, 3, 4, 5, 6, 7]],
  ])('atual %i de %i: todas as páginas', (atual, total, esperado) => {
    expect(itensDaPaginacao(atual, total)).toEqual(esperado);
  });

  it.each([
    [1, 12, [1, 2, 'reticencias', 12]],
    [3, 12, [1, 2, 3, 4, 'reticencias', 12]],
    [4, 12, [1, 2, 3, 4, 5, 'reticencias', 12]],
    [6, 12, [1, 'reticencias', 5, 6, 7, 'reticencias', 12]],
    [9, 12, [1, 'reticencias', 8, 9, 10, 11, 12]],
    [12, 12, [1, 'reticencias', 11, 12]],
    [5, 8, [1, 'reticencias', 4, 5, 6, 7, 8]],
  ])('atual %i de %i: %j', (atual, total, esperado) => {
    expect(itensDaPaginacao(atual, total)).toEqual(esperado);
  });

  it('sem páginas, nenhum item', () => {
    expect(itensDaPaginacao(1, 0)).toEqual([]);
  });
});

describe('buscarComunicacoes', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  const envelope = {
    items: [],
    page: 2,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  };

  it('chama GET /comunicacoes com a página, o Bearer e o sinal de cancelamento', async () => {
    sessionStorage.setItem(CHAVE_TOKEN, 'tok.en.1');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify(envelope), { status: 200 }),
      );
    const controle = new AbortController();

    await expect(buscarComunicacoes(2, {}, controle.signal)).resolves.toEqual(
      envelope,
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.teste/comunicacoes?page=2');
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      'Bearer tok.en.1',
    );
    expect(init?.signal).toBe(controle.signal);
  });

  it.each([
    ['sem corpo', null],
    ['sem `items`', JSON.stringify({ accessToken: 'x' })],
  ])('resposta %s vira erro, e não lista quebrada', async (_, corpo) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(corpo, { status: 200 }),
    );
    await expect(buscarComunicacoes(1)).rejects.toThrow(
      'Resposta inesperada de GET /comunicacoes',
    );
  });

  it('a chave da consulta tem a mesma página da requisição', () => {
    expect(chaveComunicacoes(3)).toEqual(['comunicacoes', { page: 3 }]);
  });
});
