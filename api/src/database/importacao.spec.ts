import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ComunicacaoFonte,
  mapearComunicacoes,
  mapearTribunais,
  parseDataIso,
  prepararImportacao,
} from './importacao';

const SIGLAS = new Set(['TJSP', 'TJMS']);

function comunicacao(
  overrides: Partial<ComunicacaoFonte> = {},
): ComunicacaoFonte {
  return {
    id: 1,
    data_disponibilizacao: '2025-08-15',
    siglaTribunal: 'TJSP',
    tipoComunicacao: 'Intimação',
    nomeOrgao: '1ª Vara Cível',
    texto: 'Texto da comunicação',
    numero_processo: '54490243320218120119',
    numeroprocessocommascara: '5449024-33.2021.8.12.0119',
    nomeClasse: 'Procedimento comum',
    meio: 'D',
    meiocompleto: 'Diário de Justiça Eletrônico Nacional',
    destinatarios: [{ nome: 'Fulana', polo: 'P' }],
    destinatarioadvogados: [
      { advogado: { nome: 'Beltrano', numero_oab: '123', uf_oab: 'sp' } },
    ],
    ...overrides,
  };
}

describe('parseDataIso', () => {
  it('aceita YYYY-MM-DD válido como meia-noite UTC', () => {
    expect(parseDataIso('2025-08-15')?.toISOString()).toBe(
      '2025-08-15T00:00:00.000Z',
    );
  });

  it.each(['2025-02-30', '15/08/2025', '2025-8-15', '', null, 20250815])(
    'recusa %p',
    (valor) => {
      expect(parseDataIso(valor)).toBeNull();
    },
  );
});

describe('mapearTribunais', () => {
  it('normaliza a sigla e rejeita duplicados e incompletos com motivo', () => {
    const r = mapearTribunais([
      { sigla: 'tjsp', nome: 'TJ de São Paulo' },
      { sigla: 'TJSP', nome: 'Duplicado' },
      { sigla: 'TJRJ' },
    ]);
    expect(r.tribunais).toEqual([{ sigla: 'TJSP', nome: 'TJ de São Paulo' }]);
    expect(r.rejeitados.map((x) => x.motivo)).toEqual([
      'sigla duplicada',
      'sigla ou nome ausente',
    ]);
  });
});

describe('mapearComunicacoes', () => {
  it('mapeia a comunicação e deriva o processo', () => {
    const r = mapearComunicacoes({ items: [comunicacao()] }, SIGLAS);
    expect(r.rejeitados).toEqual([]);
    expect(r.processos).toEqual([
      {
        numero: '54490243320218120119',
        numeroMascara: '5449024-33.2021.8.12.0119',
        classe: 'Procedimento comum',
        siglaTribunal: 'TJSP',
      },
    ]);
    expect(r.comunicacoes[0]).toMatchObject({
      id: 1,
      processoNumero: '54490243320218120119',
      destinatarios: [{ ordem: 0, nome: 'Fulana', polo: 'P' }],
      advogados: [
        { ordem: 0, nome: 'Beltrano', numeroOab: '123', ufOab: 'SP' },
      ],
    });
  });

  it('agrupa várias comunicações do mesmo processo em um único processo', () => {
    const r = mapearComunicacoes(
      { items: [comunicacao({ id: 1 }), comunicacao({ id: 2 })] },
      SIGLAS,
    );
    expect(r.processos).toHaveLength(1);
    expect(r.comunicacoes).toHaveLength(2);
  });

  it.each<[string, Partial<ComunicacaoFonte>, string]>([
    ['tribunal desconhecido', { siglaTribunal: 'XYZ' }, 'não existe'],
    [
      'data inválida',
      { data_disponibilizacao: '2025-13-01' },
      'data_disponibilizacao',
    ],
    ['número sem 20 dígitos', { numero_processo: '123' }, '20 dígitos'],
    [
      'máscara divergente do número',
      { numeroprocessocommascara: '0000000-00.0000.0.00.0000' },
      'não corresponde',
    ],
    ['texto vazio', { texto: '   ' }, 'texto'],
  ])('rejeita (sem descartar em silêncio): %s', (_caso, override, motivo) => {
    const r = mapearComunicacoes({ items: [comunicacao(override)] }, SIGLAS);
    expect(r.comunicacoes).toHaveLength(0);
    expect(r.rejeitados).toHaveLength(1);
    expect(r.rejeitados[0].id).toBe('1');
    expect(r.rejeitados[0].motivo).toContain(motivo);
  });

  it('rejeita id duplicado no arquivo mantendo a primeira ocorrência', () => {
    const r = mapearComunicacoes(
      { items: [comunicacao(), comunicacao({ texto: 'outra' })] },
      SIGLAS,
    );
    expect(r.comunicacoes).toHaveLength(1);
    expect(r.rejeitados[0].motivo).toBe('id duplicado no arquivo');
  });

  it('rejeita comunicação cujo processo diverge (tribunal/classe) de outra', () => {
    const r = mapearComunicacoes(
      {
        items: [
          comunicacao({ id: 1 }),
          comunicacao({ id: 2, siglaTribunal: 'TJMS' }),
        ],
      },
      SIGLAS,
    );
    expect(r.comunicacoes.map((c) => c.id)).toEqual([1]);
    expect(r.rejeitados[0]).toMatchObject({ id: '2' });
  });

  it('falha de forma explícita se o arquivo não tiver o formato esperado', () => {
    expect(() => mapearComunicacoes({ dados: [] }, SIGLAS)).toThrow('items');
  });
});

describe('dados reais (dados/*.json)', () => {
  it('importa todos os registros fornecidos sem rejeições', () => {
    const dir = resolve(__dirname, '../../../dados');
    const ler = (f: string): unknown =>
      JSON.parse(readFileSync(resolve(dir, f), 'utf-8'));
    const r = prepararImportacao(
      ler('tribunais.json'),
      ler('comunicacoes.json'),
    );
    expect(r.rejeitados).toEqual([]);
    expect(r.tribunais).toHaveLength(10);
    expect(r.comunicacoes).toHaveLength(120);
    expect(r.processos).toHaveLength(40);
  });
});
