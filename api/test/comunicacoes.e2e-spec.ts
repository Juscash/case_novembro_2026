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

  it.each(['?foo=1', '?numeroProcesso=1', '?tribunal=TJSP'])(
    '400: parâmetro não permitido %s',
    async (query) => {
      await listar(query).expect(400);
    },
  );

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
