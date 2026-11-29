import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type {
  ComunicacaoItemDto,
  PaginaComunicacoesDto,
} from '../src/comunicacoes/comunicacoes.service';
import { prepararImportacao } from '../src/database/importacao';

type Erro = { statusCode: number; message: string | string[]; error: string };

const dir = resolve(__dirname, '../../dados');
const ler = (arquivo: string): unknown =>
  JSON.parse(readFileSync(resolve(dir, arquivo), 'utf-8'));

const dados = prepararImportacao(
  ler('tribunais.json'),
  ler('comunicacoes.json'),
);

const processos = new Map(dados.processos.map((p) => [p.numero, p]));

const esperados: ComunicacaoItemDto[] = dados.comunicacoes
  .map((c) => {
    const p = processos.get(c.processoNumero);
    if (!p) {
      throw new Error(
        `Processo ${c.processoNumero} ausente nos dados de teste`,
      );
    }
    return {
      id: c.id,
      dataDisponibilizacao: c.dataDisponibilizacao.toISOString().slice(0, 10),
      tipoComunicacao: c.tipoComunicacao,
      nomeOrgao: c.nomeOrgao,
      texto: c.texto,
      siglaTribunal: c.siglaTribunal,
      processo: {
        numero: c.processoNumero,
        numeroMascara: p.numeroMascara,
        classe: p.classe,
      },
      destinatarios: c.destinatarios.map(({ nome, polo }) => ({ nome, polo })),
      advogados: c.advogados.map(({ nome, numeroOab, ufOab }) => ({
        nome,
        numeroOab,
        ufOab,
      })),
    };
  })
  .sort((a, b) =>
    a.dataDisponibilizacao !== b.dataDisponibilizacao
      ? a.dataDisponibilizacao < b.dataDisponibilizacao
        ? 1
        : -1
      : b.id - a.id,
  );

const idsEsperados = esperados.map((c) => c.id);

describe('GET /comunicacoes (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  const payload = { sub: 'teste', email: 'teste@example.com', nome: 'Teste' };

  const listar = (query = '') =>
    request(app.getHttpServer())
      .get(`/comunicacoes${query}`)
      .set('Authorization', `Bearer ${token}`);

  const percorrer = async (pageSize: number): Promise<number[]> => {
    const ids: number[] = [];
    for (let page = 1; ; page++) {
      const res = await listar(`?page=${page}&pageSize=${pageSize}`).expect(
        200,
      );
      const corpo = res.body as PaginaComunicacoesDto;
      ids.push(...corpo.items.map((i) => i.id));
      if (page >= corpo.totalPages) return ids;
    }
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    token = await app.get(JwtService).signAsync(payload);
  });

  afterAll(async () => {
    await app.close();
  });

  it('pré-condição: os dados de teste têm 120 comunicações e datas com empate', () => {
    expect(esperados).toHaveLength(120);
    const datas = new Set(esperados.map((c) => c.dataDisponibilizacao));
    expect(datas.size).toBeLessThan(esperados.length);
  });

  it('200: sem parâmetros devolve a página 1 com as 10 mais recentes', async () => {
    const res = await listar().expect(200);
    const corpo = res.body as PaginaComunicacoesDto;

    expect(corpo).toEqual({
      items: esperados.slice(0, 10),
      page: 1,
      pageSize: 10,
      total: 120,
      totalPages: 12,
    });
  });

  it('200: pageSize=50 devolve 50 itens e totalPages 3', async () => {
    const res = await listar('?pageSize=50').expect(200);
    const corpo = res.body as PaginaComunicacoesDto;

    expect(corpo.items).toHaveLength(50);
    expect(corpo.page).toBe(1);
    expect(corpo.pageSize).toBe(50);
    expect(corpo.total).toBe(120);
    expect(corpo.totalPages).toBe(3);
    expect(corpo.items.map((i) => i.id)).toEqual(idsEsperados.slice(0, 50));
  });

  it('200: page=12 devolve as 10 mais antigas', async () => {
    const res = await listar('?page=12').expect(200);
    const corpo = res.body as PaginaComunicacoesDto;

    expect(corpo.page).toBe(12);
    expect(corpo.items).toEqual(esperados.slice(110, 120));
  });

  it('200: página além da última devolve items vazio com o total real', async () => {
    const res = await listar('?page=13').expect(200);

    expect(res.body).toEqual({
      items: [],
      page: 13,
      pageSize: 10,
      total: 120,
      totalPages: 12,
    });
  });

  it('200: page=1e21 (inteiro enorme) é página além da última, não 500', async () => {
    const res = await listar('?page=1e21').expect(200);
    const corpo = res.body as PaginaComunicacoesDto;

    expect(corpo.items).toEqual([]);
    expect(corpo.total).toBe(120);
    expect(corpo.totalPages).toBe(12);
  });

  it('200: confere um registro literal de dados/comunicacoes.json (id 418230064)', async () => {
    const ids = await percorrer(50);
    const pagina = Math.floor(ids.indexOf(418230064) / 50) + 1;
    expect(pagina).toBeGreaterThan(0);

    const res = await listar(`?page=${pagina}&pageSize=50`).expect(200);
    const item = (res.body as PaginaComunicacoesDto).items.find(
      (i) => i.id === 418230064,
    );

    expect(item).toBeDefined();
    expect(item?.processo.numeroMascara).toBe('5449024-33.2021.8.12.0119');
    expect(item?.processo.classe).toBe(
      'Cumprimento de sentença contra a Fazenda Pública',
    );
    expect(item?.siglaTribunal).toBe('TJMS');
    expect(item?.dataDisponibilizacao).toBe('2025-06-10');
    expect(item?.destinatarios.map((d) => d.nome)).toEqual([
      'Gustavo Ribeiro',
      'Rafael de Jesus',
      'Beatriz Silva Santos',
    ]);
  });

  it('200: percorrendo com pageSize=50, junta os 120 ids distintos na ordem data desc, id desc', async () => {
    const ids = await percorrer(50);

    expect(new Set(ids).size).toBe(120);
    expect(ids).toEqual(idsEsperados);
  });

  it('200: empates de data não repetem nem pulam itens entre páginas (pageSize=7)', async () => {
    const fronteirasNoEmpate = esperados.filter(
      (c, i) =>
        i > 0 &&
        i % 7 === 0 &&
        c.dataDisponibilizacao === esperados[i - 1].dataDisponibilizacao,
    );
    expect(fronteirasNoEmpate.length).toBeGreaterThan(0);

    const ids = await percorrer(7);

    expect(ids).toEqual(idsEsperados);
  });

  it('200: o item traz processo com máscara e classe, data YYYY-MM-DD, tribunal, tipo, destinatários e texto', async () => {
    const res = await listar('?pageSize=1').expect(200);
    const [item] = (res.body as PaginaComunicacoesDto).items;

    expect(item).toEqual(esperados[0]);
    expect(Object.keys(item).sort()).toEqual(
      [
        'id',
        'dataDisponibilizacao',
        'tipoComunicacao',
        'nomeOrgao',
        'texto',
        'siglaTribunal',
        'processo',
        'destinatarios',
        'advogados',
      ].sort(),
    );
    expect(item.dataDisponibilizacao).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(item.processo.numeroMascara).toMatch(
      /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/,
    );
    expect(item).not.toHaveProperty('meio');
    expect(item).not.toHaveProperty('meioCompleto');
  });

  it.each([
    ['?pageSize=51', 'pageSize deve ser no máximo 50.'],
    ['?pageSize=0', 'pageSize deve ser maior ou igual a 1.'],
    ['?pageSize=abc', 'pageSize deve ser um número inteiro.'],
    ['?page=0', 'page deve ser maior ou igual a 1.'],
    ['?page=-1', 'page deve ser maior ou igual a 1.'],
    ['?page=abc', 'page deve ser um número inteiro.'],
    ['?page=1.5', 'page deve ser um número inteiro.'],
  ])('400: %s com mensagem em português', async (query, mensagem) => {
    const res = await listar(query).expect(400);
    const corpo = res.body as Erro;

    expect(corpo.message).toContain(mensagem);
  });

  it.each(['?foo=1'])('400: parâmetro não permitido %s', async (query) => {
    await listar(query).expect(400);
  });

  describe('filtro numeroProcesso', () => {
    const numero = '54490243320218120119';
    const mascara = '5449024-33.2021.8.12.0119';
    const doProcesso = esperados.filter((c) => c.processo.numero === numero);
    const mensagemCnj = 'numeroProcesso deve ser um número CNJ completo';

    it('pré-condição: o processo tem 7 comunicações nos dados', () => {
      expect(doProcesso).toHaveLength(7);
    });

    it('200: com máscara devolve só as comunicações do processo, em ordem', async () => {
      const res = await listar(`?numeroProcesso=${mascara}`).expect(200);

      expect(res.body).toEqual({
        items: doProcesso,
        page: 1,
        pageSize: 10,
        total: doProcesso.length,
        totalPages: Math.ceil(doProcesso.length / 10),
      });
    });

    it('200: sem máscara devolve o mesmo resultado que com máscara', async () => {
      const comMascara = await listar(`?numeroProcesso=${mascara}`).expect(200);
      const semMascara = await listar(`?numeroProcesso=${numero}`).expect(200);

      expect(semMascara.body).toEqual(comMascara.body);
    });

    it('200: ignora espaços nas pontas', async () => {
      const semMascara = await listar(`?numeroProcesso=${numero}`).expect(200);
      const comEspacos = await listar(`?numeroProcesso=%20${numero}%20`).expect(
        200,
      );

      expect(comEspacos.body).toEqual(semMascara.body);
    });

    it('200: ignora espaços nas pontas também com máscara', async () => {
      const semEspacos = await listar(`?numeroProcesso=${mascara}`).expect(200);
      const comEspacos = await listar(
        `?numeroProcesso=%20${mascara}%20`,
      ).expect(200);

      expect(comEspacos.body).toEqual(semEspacos.body);
    });

    it('200: combina com a paginação (pageSize=5&page=2)', async () => {
      const res = await listar(
        `?numeroProcesso=${numero}&pageSize=5&page=2`,
      ).expect(200);

      expect(res.body).toEqual({
        items: doProcesso.slice(5, 10),
        page: 2,
        pageSize: 5,
        total: doProcesso.length,
        totalPages: Math.ceil(doProcesso.length / 5),
      });
    });

    it('200: página além da última com filtro devolve items vazio e o total do filtro', async () => {
      const totalPages = Math.ceil(doProcesso.length / 5);
      const alem = totalPages + 1;
      const res = await listar(
        `?numeroProcesso=${numero}&pageSize=5&page=${alem}`,
      ).expect(200);

      expect(res.body).toEqual({
        items: [],
        page: alem,
        pageSize: 5,
        total: doProcesso.length,
        totalPages,
      });
    });

    it('200: CNJ bem formado sem comunicações devolve lista vazia', async () => {
      const inexistente = '00000000000000000000';
      expect(esperados.some((c) => c.processo.numero === inexistente)).toBe(
        false,
      );

      const res = await listar(`?numeroProcesso=${inexistente}`).expect(200);

      expect(res.body).toEqual({
        items: [],
        page: 1,
        pageSize: 10,
        total: 0,
        totalPages: 0,
      });
    });

    it.each([
      ['parcial', '5449024'],
      ['máscara parcial', '5449024-33.2021'],
      ['19 dígitos', numero.slice(0, 19)],
      ['21 dígitos', `${numero}0`],
      ['separador errado na máscara', '5449024-33.2021.8.12-0119'],
      ['máscara com espaço no meio', '5449024-33.2021.8.12.%200119'],
      ['letras', 'abc54490243320218120119'],
      ['letras no lugar de dígitos', '544902A3320218120119'],
      ['vazio', ''],
      ['só espaços', '%20%20'],
    ])('400: %s (%s)', async (_caso, valor) => {
      const res = await listar(`?numeroProcesso=${valor}`).expect(400);

      expect((res.body as Erro).message).toEqual(
        expect.arrayContaining([expect.stringContaining(mensagemCnj)]),
      );
    });

    it('400: parâmetro repetido', async () => {
      const res = await listar(
        `?numeroProcesso=${numero}&numeroProcesso=${numero}`,
      ).expect(400);

      expect((res.body as Erro).message).toEqual(
        expect.arrayContaining([expect.stringContaining(mensagemCnj)]),
      );
    });
  });

  describe('filtro tribunal', () => {
    const doTribunal = (sigla: string) =>
      esperados.filter((c) => c.siglaTribunal === sigla);
    const tjsp = doTribunal('TJSP');
    const trt2 = doTribunal('TRT2');
    const mensagemTribunal = 'tribunal deve ser uma sigla válida (ex.: TJSP).';

    it('pré-condição: TJSP tem 12 comunicações e TRT2 tem 23 nos dados', () => {
      expect(tjsp).toHaveLength(12);
      expect(trt2).toHaveLength(23);
    });

    it('200: tribunal=TJSP devolve só as comunicações do TJSP, em ordem', async () => {
      const res = await listar('?tribunal=TJSP&pageSize=50').expect(200);

      expect(res.body).toEqual({
        items: tjsp,
        page: 1,
        pageSize: 50,
        total: tjsp.length,
        totalPages: Math.ceil(tjsp.length / 50),
      });
    });

    it('200: sem pageSize devolve a primeira página do filtro', async () => {
      const res = await listar('?tribunal=TJSP').expect(200);

      expect(res.body).toEqual({
        items: tjsp.slice(0, 10),
        page: 1,
        pageSize: 10,
        total: tjsp.length,
        totalPages: Math.ceil(tjsp.length / 10),
      });
    });

    it('200: minúsculas e espaços nas pontas equivalem à sigla em maiúsculas', async () => {
      const normal = await listar('?tribunal=TJSP').expect(200);
      const variante = await listar('?tribunal=%20tjsp%20').expect(200);

      expect(variante.body).toEqual(normal.body);
    });

    it('200: várias páginas (TRT2, pageSize=10, page=3)', async () => {
      const totalPages = Math.ceil(trt2.length / 10);
      const res = await listar('?tribunal=TRT2&pageSize=10&page=3').expect(200);

      expect(totalPages).toBe(3);
      expect(res.body).toEqual({
        items: trt2.slice(20, 30),
        page: 3,
        pageSize: 10,
        total: trt2.length,
        totalPages,
      });
      expect((res.body as PaginaComunicacoesDto).items).toHaveLength(3);
    });

    it('200: página além da última com filtro devolve items vazio e o total do filtro', async () => {
      const totalPages = Math.ceil(trt2.length / 10);
      const alem = totalPages + 1;
      const res = await listar(
        `?tribunal=TRT2&pageSize=10&page=${alem}`,
      ).expect(200);

      expect(res.body).toEqual({
        items: [],
        page: alem,
        pageSize: 10,
        total: trt2.length,
        totalPages,
      });
    });

    describe('combinado com numeroProcesso', () => {
      const numero = '54490243320218120119';
      const mascara = '5449024-33.2021.8.12.0119';
      const doProcesso = esperados.filter((c) => c.processo.numero === numero);

      it('pré-condição: o processo tem 7 comunicações, todas do TJMS', () => {
        expect(doProcesso).toHaveLength(7);
        expect(doProcesso.every((c) => c.siglaTribunal === 'TJMS')).toBe(true);
      });

      it('200: processo do TJMS com tribunal=TJMS devolve a interseção', async () => {
        const res = await listar(
          `?numeroProcesso=${mascara}&tribunal=TJMS`,
        ).expect(200);

        expect(res.body).toEqual({
          items: doProcesso,
          page: 1,
          pageSize: 10,
          total: doProcesso.length,
          totalPages: Math.ceil(doProcesso.length / 10),
        });
      });

      it('200: o mesmo processo com tribunal=TJSP devolve lista vazia', async () => {
        const res = await listar(
          `?numeroProcesso=${mascara}&tribunal=TJSP`,
        ).expect(200);

        expect(res.body).toEqual({
          items: [],
          page: 1,
          pageSize: 10,
          total: 0,
          totalPages: 0,
        });
      });
    });

    it('200: sigla bem formada e inexistente devolve lista vazia', async () => {
      expect(esperados.some((c) => c.siglaTribunal === 'TJXX')).toBe(false);

      const res = await listar('?tribunal=TJXX').expect(200);

      expect(res.body).toEqual({
        items: [],
        page: 1,
        pageSize: 10,
        total: 0,
        totalPages: 0,
      });
    });

    it.each([
      ['2 caracteres', 'TJ'],
      ['10 caracteres', 'ABCDEFGHIJ'],
    ])(
      '200: limite de tamanho aceito, %s (%s), devolve lista vazia',
      async (_caso, valor) => {
        const res = await listar(`?tribunal=${valor}`).expect(200);

        expect(res.body).toEqual({
          items: [],
          page: 1,
          pageSize: 10,
          total: 0,
          totalPages: 0,
        });
      },
    );

    it.each([
      ['vazio', ''],
      ['só espaços', '%20%20'],
      ['espaço no meio', 'TJ%20SP'],
      ['hífen', 'TJ-SP'],
      ['mais de 10 caracteres', 'ABCDEFGHIJK'],
      ['um caractere', 'T'],
      ['letra não ASCII (tjſp)', 'tj%C5%BFp'],
    ])('400: %s (%s)', async (_caso, valor) => {
      const res = await listar(`?tribunal=${valor}`).expect(400);

      expect((res.body as Erro).message).toEqual(
        expect.arrayContaining([mensagemTribunal]),
      );
    });

    it('400: parâmetro repetido', async () => {
      const res = await listar('?tribunal=TJSP&tribunal=TJRJ').expect(400);

      expect((res.body as Erro).message).toEqual(
        expect.arrayContaining([mensagemTribunal]),
      );
    });
  });

  describe('filtro período', () => {
    const noPeriodo = (inicio?: string, fim?: string) =>
      esperados.filter(
        (c) =>
          (inicio === undefined || c.dataDisponibilizacao >= inicio) &&
          (fim === undefined || c.dataDisponibilizacao <= fim),
      );
    const pagina = (items: ComunicacaoItemDto[], pageSize = 50) => ({
      items: items.slice(0, pageSize),
      page: 1,
      pageSize,
      total: items.length,
      totalPages: Math.ceil(items.length / pageSize),
    });
    const dia = noPeriodo('2025-07-07', '2025-07-07');
    const julho = noPeriodo('2025-07-01', '2025-07-31');
    const desdeOutubro = noPeriodo('2025-10-01');
    const ateJunho = noPeriodo(undefined, '2025-06-30');
    const tjspJulho = julho.filter((c) => c.siglaTribunal === 'TJSP');
    const mensagemFormato = (campo: string) =>
      `${campo} deve estar no formato YYYY-MM-DD.`;
    const mensagemOrdem = 'dataInicio não pode ser posterior a dataFim.';

    it('pré-condição: 2025-07-07 tem 3, julho 28, desde 01/10 23, até 30/06 12 e TJSP em julho 4', () => {
      expect(dia).toHaveLength(3);
      expect(julho).toHaveLength(28);
      expect(desdeOutubro).toHaveLength(23);
      expect(ateJunho).toHaveLength(12);
      expect(tjspJulho).toHaveLength(4);
    });

    it('200: um único dia (dataInicio = dataFim) devolve as comunicações daquele dia', async () => {
      const res = await listar(
        '?dataInicio=2025-07-07&dataFim=2025-07-07',
      ).expect(200);

      expect(res.body).toEqual(pagina(dia, 10));
      expect(
        (res.body as PaginaComunicacoesDto).items.every(
          (i) => i.dataDisponibilizacao === '2025-07-07',
        ),
      ).toBe(true);
    });

    it('200: mês inteiro devolve as datas do intervalo em ordem data desc, id desc', async () => {
      const res = await listar(
        '?dataInicio=2025-07-01&dataFim=2025-07-31&pageSize=50',
      ).expect(200);

      expect(res.body).toEqual(pagina(julho));
    });

    it('200: comunicações exatamente em dataInicio e em dataFim aparecem no resultado', async () => {
      const datas = [...new Set(esperados.map((c) => c.dataDisponibilizacao))];
      expect(datas.length).toBeGreaterThan(20);
      const fim = datas[10];
      const inicio = datas[20];
      expect(inicio < fim).toBe(true);
      const esperado = noPeriodo(inicio, fim);
      expect(esperado.some((c) => c.dataDisponibilizacao === inicio)).toBe(
        true,
      );
      expect(esperado.some((c) => c.dataDisponibilizacao === fim)).toBe(true);

      const res = await listar(
        `?dataInicio=${inicio}&dataFim=${fim}&pageSize=50`,
      ).expect(200);

      expect(res.body).toEqual(pagina(esperado));
    });

    it('200: só dataInicio deixa o fim aberto', async () => {
      const res = await listar('?dataInicio=2025-10-01&pageSize=50').expect(
        200,
      );

      expect(res.body).toEqual(pagina(desdeOutubro));
    });

    it('200: só dataFim deixa o início aberto', async () => {
      const res = await listar('?dataFim=2025-06-30&pageSize=50').expect(200);

      expect(res.body).toEqual(pagina(ateJunho));
    });

    it('200: combinado com tribunal devolve a interseção', async () => {
      const res = await listar(
        '?tribunal=TJSP&dataInicio=2025-07-01&dataFim=2025-07-31',
      ).expect(200);

      expect(res.body).toEqual(pagina(tjspJulho, 10));
    });

    it('200: os três filtros juntos devolvem a interseção', async () => {
      const numero = '54490243320218120119';
      const doProcesso = esperados.filter((c) => c.processo.numero === numero);
      expect(doProcesso.length).toBeGreaterThanOrEqual(3);
      const fim = doProcesso[1].dataDisponibilizacao;
      const inicio = doProcesso[doProcesso.length - 2].dataDisponibilizacao;
      expect(inicio <= fim).toBe(true);
      const esperado = noPeriodo(inicio, fim).filter(
        (c) => c.processo.numero === numero && c.siglaTribunal === 'TJMS',
      );
      expect(esperado.length).toBeGreaterThan(0);
      expect(esperado.length).toBeLessThan(doProcesso.length);
      expect(esperado.length).toBeLessThan(noPeriodo(inicio, fim).length);

      const res = await listar(
        `?numeroProcesso=${numero}&tribunal=TJMS&dataInicio=${inicio}&dataFim=${fim}`,
      ).expect(200);

      expect(res.body).toEqual(pagina(esperado, 10));
    });

    it('200: combina com a paginação (julho, pageSize=10, page=3)', async () => {
      const res = await listar(
        '?dataInicio=2025-07-01&dataFim=2025-07-31&pageSize=10&page=3',
      ).expect(200);

      expect(res.body).toEqual({
        items: julho.slice(20, 30),
        page: 3,
        pageSize: 10,
        total: julho.length,
        totalPages: Math.ceil(julho.length / 10),
      });
    });

    it('200: página além da última com filtro devolve items vazio e o total do filtro', async () => {
      const totalPages = Math.ceil(julho.length / 10);
      const alem = totalPages + 1;
      const res = await listar(
        `?dataInicio=2025-07-01&dataFim=2025-07-31&pageSize=10&page=${alem}`,
      ).expect(200);

      expect(res.body).toEqual({
        items: [],
        page: alem,
        pageSize: 10,
        total: julho.length,
        totalPages,
      });
    });

    it('200: período sem dados devolve lista vazia', async () => {
      expect(noPeriodo('2024-01-01', '2024-12-31')).toHaveLength(0);

      const res = await listar(
        '?dataInicio=2024-01-01&dataFim=2024-12-31',
      ).expect(200);

      expect(res.body).toEqual({
        items: [],
        page: 1,
        pageSize: 10,
        total: 0,
        totalPages: 0,
      });
    });

    const invalidos: [string, string][] = [
      ['sem zeros à esquerda', '2025-7-1'],
      ['formato brasileiro', '01%2F07%2F2025'],
      ['ISO com hora', '2025-07-01T00:00:00Z'],
      ['timestamp', '1751328000000'],
      ['vazio', ''],
      ['só espaços', '%20%20'],
      ['espaços nas pontas', '%202025-07-01%20'],
      ['texto', 'ontem'],
      ['dia inexistente', '2025-02-30'],
      ['mês inexistente', '2025-13-01'],
    ];

    it.each(
      invalidos.flatMap(([caso, valor]) =>
        ['dataInicio', 'dataFim'].map((campo) => [campo, caso, valor]),
      ),
    )('400: %s %s (%s)', async (campo, _caso, valor) => {
      const res = await listar(`?${campo}=${valor}`).expect(400);

      expect((res.body as Erro).message).toEqual(
        expect.arrayContaining([mensagemFormato(campo)]),
      );
    });

    it.each(['2024-02-29', '2025-04-30', '2025-12-31'])(
      '200: data de borda válida (%s) como dataInicio = dataFim',
      async (data) => {
        const res = await listar(`?dataInicio=${data}&dataFim=${data}`).expect(
          200,
        );

        expect((res.body as PaginaComunicacoesDto).total).toBe(
          noPeriodo(data, data).length,
        );
      },
    );

    it('400: data inválida não dispara a verificação de ordem', async () => {
      const res = await listar(
        '?dataInicio=2025-13-01&dataFim=2025-07-01',
      ).expect(400);
      const { message } = res.body as Erro;

      expect(message).toEqual(
        expect.arrayContaining([mensagemFormato('dataInicio')]),
      );
      expect(message).not.toContain(mensagemOrdem);
    });

    it('400: dataInicio posterior a dataFim', async () => {
      const res = await listar(
        '?dataInicio=2025-08-01&dataFim=2025-07-01',
      ).expect(400);

      expect((res.body as Erro).message).toEqual([mensagemOrdem]);
    });

    it.each(['dataInicio', 'dataFim'])(
      '400: parâmetro repetido (%s)',
      async (campo) => {
        const res = await listar(
          `?${campo}=2025-07-01&${campo}=2025-07-31`,
        ).expect(400);

        expect((res.body as Erro).message).toEqual(
          expect.arrayContaining([mensagemFormato(campo)]),
        );
      },
    );
  });

  it('401: sem token', async () => {
    await request(app.getHttpServer()).get('/comunicacoes').expect(401);
  });

  it('401: token inválido', async () => {
    await request(app.getHttpServer())
      .get('/comunicacoes')
      .set('Authorization', 'Bearer token.invalido.aqui')
      .expect(401);
  });
});
