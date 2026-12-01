import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buscaComFiltros,
  buscarComunicacoes,
  chaveComunicacoes,
  dataIsoValida,
  dataParaIso,
  isoParaData,
  lerFiltros,
  normalizarNumeroProcesso,
} from './comunicacoes';
import { buscarTribunais } from './tribunais';

describe('normalizarNumeroProcesso', () => {
  it.each([
    ['5449024-33.2021.8.12.0119', '5449024-33.2021.8.12.0119'],
    ['54490243320218120119', '5449024-33.2021.8.12.0119'],
    ['  54490243320218120119  ', '5449024-33.2021.8.12.0119'],
    ['5449024.33-2021.8.12.0119', '5449024-33.2021.8.12.0119'],
  ])('%j → %j', (entrada, esperado) => {
    expect(normalizarNumeroProcesso(entrada)).toBe(esperado);
  });

  it.each([
    ['5449024'],
    ['544902433202181201190'],
    ['5449024-33.2021.8.12.011a'],
    ['5449024 33 2021 8 12 0119'],
    [''],
  ])('%j é inválido', (entrada) => {
    expect(normalizarNumeroProcesso(entrada)).toBeNull();
  });
});

describe('dataIsoValida', () => {
  it.each([['2025-02-28'], ['2024-02-29'], ['2025-12-31']])(
    '%s é válida',
    (data) => expect(dataIsoValida(data)).toBe(true),
  );
  it.each([
    ['2025-02-29'],
    ['2025-13-01'],
    ['2025-00-10'],
    ['2025-2-1'],
    ['abc'],
  ])('%s é inválida', (data) => expect(dataIsoValida(data)).toBe(false));
});

describe('lerFiltros', () => {
  it('lê os quatro filtros válidos, com o número em máscara e a sigla em maiúsculas', () => {
    expect(
      lerFiltros(
        new URLSearchParams(
          'numeroProcesso=54490243320218120119&tribunal=tjsp&dataInicio=2025-02-01&dataFim=2025-02-20&page=3',
        ),
      ),
    ).toEqual({
      numeroProcesso: '5449024-33.2021.8.12.0119',
      tribunal: 'TJSP',
      dataInicio: '2025-02-01',
      dataFim: '2025-02-20',
    });
  });

  it.each([
    ['numeroProcesso=123'],
    ['tribunal=TJ-SP'],
    ['tribunal=X'],
    ['dataInicio=2025-02-01'],
    ['dataInicio=2025-02-20&dataFim=2025-02-01'],
    ['dataInicio=2025-13-01&dataFim=2025-13-02'],
  ])('ignora o valor inválido em %s', (busca) => {
    expect(lerFiltros(new URLSearchParams(busca))).toEqual({});
  });
});

describe('buscaComFiltros', () => {
  it('troca os filtros, remove os vazios e volta para a página 1', () => {
    const atual = new URLSearchParams('page=4&tribunal=TJMS&x=1');
    expect(buscaComFiltros(atual, { tribunal: 'TJSP' })).toBe(
      '?tribunal=TJSP&x=1',
    );
    expect(
      buscaComFiltros(atual, {
        dataInicio: '2025-02-01',
        dataFim: '2025-02-20',
      }),
    ).toBe('?x=1&dataInicio=2025-02-01&dataFim=2025-02-20');
    expect(buscaComFiltros(new URLSearchParams('page=2'), {})).toBe('');
  });
});

describe('datas locais', () => {
  it('convertem entre YYYY-MM-DD e Date sem deslocamento de fuso', () => {
    const data = isoParaData('2025-02-01');
    expect([data.getFullYear(), data.getMonth(), data.getDate()]).toEqual([
      2025, 1, 1,
    ]);
    expect(dataParaIso(data)).toBe('2025-02-01');
    expect(dataParaIso(new Date(2025, 11, 31, 23, 59))).toBe('2025-12-31');
  });
});

describe('requisições', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', 'http://api.teste');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('buscarComunicacoes envia a página e só os filtros definidos', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [],
          page: 1,
          pageSize: 10,
          total: 0,
          totalPages: 0,
        }),
        { status: 200 },
      ),
    );
    await buscarComunicacoes(1, {
      numeroProcesso: '5449024-33.2021.8.12.0119',
      tribunal: 'TJSP',
    });
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/comunicacoes');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: '1',
      numeroProcesso: '5449024-33.2021.8.12.0119',
      tribunal: 'TJSP',
    });
  });

  it('a chave da consulta inclui página e filtros', () => {
    expect(chaveComunicacoes(2, { tribunal: 'TJSP' })).toEqual([
      'comunicacoes',
      { page: 2, tribunal: 'TJSP' },
    ]);
  });

  it('buscarTribunais lê GET /tribunais e recusa resposta que não é lista', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ sigla: 'TJSP', nome: 'TJ de SP' }]), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }));

    await expect(buscarTribunais()).resolves.toEqual([
      { sigla: 'TJSP', nome: 'TJ de SP' },
    ]);
    expect(fetchMock.mock.calls[0][0] as string).toBe(
      'http://api.teste/tribunais',
    );
    await expect(buscarTribunais()).rejects.toThrow(
      'Resposta inesperada de GET /tribunais',
    );
  });
});
