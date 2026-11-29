import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { prepararImportacao } from '../src/database/importacao';
import type {
  DetalheProcessoDto,
  MovimentacaoDto,
} from '../src/processos/processos.service';

type Erro = { statusCode: number; message: string | string[]; error: string };

const dir = resolve(__dirname, '../../dados');
const ler = (arquivo: string): unknown =>
  JSON.parse(readFileSync(resolve(dir, arquivo), 'utf-8'));

const dados = prepararImportacao(
  ler('tribunais.json'),
  ler('comunicacoes.json'),
);

const temTransito = (texto: string) =>
  texto.toLowerCase().includes('transitou em julgado');

const movimentacoesDe = (numero: string): MovimentacaoDto[] =>
  dados.comunicacoes
    .filter((c) => c.processoNumero === numero)
    .map((c) => ({
      id: c.id,
      dataDisponibilizacao: c.dataDisponibilizacao.toISOString().slice(0, 10),
      tipoComunicacao: c.tipoComunicacao,
      nomeOrgao: c.nomeOrgao,
      texto: c.texto,
      siglaTribunal: c.siglaTribunal,
      destinatarios: c.destinatarios.map(({ nome, polo }) => ({ nome, polo })),
      advogados: c.advogados.map(({ nome, numeroOab, ufOab }) => ({
        nome,
        numeroOab,
        ufOab,
      })),
      transitouEmJulgado: temTransito(c.texto),
    }))
    .sort((a, b) =>
      a.dataDisponibilizacao !== b.dataDisponibilizacao
        ? a.dataDisponibilizacao < b.dataDisponibilizacao
          ? 1
          : -1
        : b.id - a.id,
    );

const cabecalhoDe = (numero: string) => {
  const p = dados.processos.find((x) => x.numero === numero);
  const t = dados.tribunais.find((x) => x.sigla === p?.siglaTribunal);
  if (!p || !t) throw new Error(`Processo ${numero} ausente nos dados`);
  const movs = movimentacoesDe(numero);
  const destinatarios: { nome: string; polo: string }[] = [];
  for (const m of movs) {
    for (const d of m.destinatarios) {
      if (!destinatarios.some((x) => x.nome === d.nome)) destinatarios.push(d);
    }
  }
  return {
    numero: p.numero,
    numeroMascara: p.numeroMascara,
    classe: p.classe,
    tribunal: { sigla: t.sigla, nome: t.nome },
    destinatarios,
    totalMovimentacoes: movs.length,
    transitouEmJulgado: movs.some((m) => m.transitouEmJulgado),
  };
};

const comTransito = [
  ...new Set(
    dados.comunicacoes
      .filter((c) => temTransito(c.texto))
      .map((c) => c.processoNumero),
  ),
];

describe('GET /processos/:numero (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  const payload = { sub: 'teste', email: 'teste@example.com', nome: 'Teste' };

  const detalhar = (caminho: string) =>
    request(app.getHttpServer())
      .get(`/processos/${caminho}`)
      .set('Authorization', `Bearer ${token}`);

  const numero = '54490243320218120119';
  const mascara = '5449024-33.2021.8.12.0119';
  const movs = movimentacoesDe(numero);
  const cabecalho = cabecalhoDe(numero);
  const mensagemCnj =
    'numero deve ser um número CNJ completo, com máscara (0000000-00.0000.0.00.0000) ou com 20 dígitos.';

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

  it('pré-condição: 7 movimentações, 3 destinatários, só a 418230088 com trânsito; 8 processos com trânsito', () => {
    expect(movs).toHaveLength(7);
    expect(cabecalho.destinatarios).toHaveLength(3);
    expect(cabecalho.tribunal.sigla).toBe('TJMS');
    expect(cabecalho.numeroMascara).toBe(mascara);
    expect(movs.filter((m) => m.transitouEmJulgado).map((m) => m.id)).toEqual([
      418230088,
    ]);
    expect(comTransito).toHaveLength(8);
  });

  it('200: com máscara devolve o cabeçalho e as movimentações em ordem', async () => {
    const res = await detalhar(mascara).expect(200);

    expect(res.body).toEqual({
      ...cabecalho,
      movimentacoes: {
        items: movs,
        page: 1,
        pageSize: 10,
        total: 7,
        totalPages: 1,
      },
    });
    const corpo = res.body as DetalheProcessoDto;
    expect(corpo.numero).toBe(numero);
    expect(corpo.tribunal.nome).toBeTruthy();
    expect(corpo.totalMovimentacoes).toBe(7);
    expect(corpo.transitouEmJulgado).toBe(true);
  });

  it('200: sem máscara devolve corpo idêntico ao com máscara', async () => {
    const comMascara = await detalhar(mascara).expect(200);
    const semMascara = await detalhar(numero).expect(200);

    expect(semMascara.body).toEqual(comMascara.body);
  });

  it('200: ignora espaços nas pontas', async () => {
    const comMascara = await detalhar(mascara).expect(200);
    const comEspacos = await detalhar(`%20${numero}%20`).expect(200);

    expect(comEspacos.body).toEqual(comMascara.body);
  });

  it('200: só a movimentação 418230088 tem transitouEmJulgado true', async () => {
    const res = await detalhar(numero).expect(200);
    const corpo = res.body as DetalheProcessoDto;

    expect(
      corpo.movimentacoes.items
        .filter((m) => m.transitouEmJulgado)
        .map((m) => m.id),
    ).toEqual([418230088]);
  });

  it('200: as movimentações não repetem o processo', async () => {
    const res = await detalhar(numero).expect(200);
    const corpo = res.body as DetalheProcessoDto;

    for (const m of corpo.movimentacoes.items) {
      expect(m).not.toHaveProperty('processo');
      expect(m).not.toHaveProperty('meio');
    }
  });

  it('200: processo sem trânsito vem false no processo e em todas as movimentações', async () => {
    const semTransito = dados.processos.find(
      (p) => !comTransito.includes(p.numero),
    );
    if (!semTransito) throw new Error('Nenhum processo sem trânsito nos dados');

    const res = await detalhar(semTransito.numeroMascara).expect(200);
    const corpo = res.body as DetalheProcessoDto;

    expect(corpo.transitouEmJulgado).toBe(false);
    expect(corpo.movimentacoes.items.length).toBeGreaterThan(0);
    expect(
      corpo.movimentacoes.items.every((m) => m.transitouEmJulgado === false),
    ).toBe(true);
  });

  it.each(comTransito)(
    '200: o processo %s, com trânsito nos dados, vem com transitouEmJulgado true',
    async (n) => {
      const res = await detalhar(n).expect(200);
      const corpo = res.body as DetalheProcessoDto;

      expect(corpo.transitouEmJulgado).toBe(true);
      expect(corpo).toEqual(expect.objectContaining(cabecalhoDe(n)));
    },
  );

  describe('paginação das movimentações', () => {
    const semMovimentacoes = (corpo: DetalheProcessoDto) => {
      const { movimentacoes, ...resto } = corpo;
      void movimentacoes;
      return resto;
    };

    it('200: pageSize=5&page=2 devolve a 6ª e a 7ª, com o cabeçalho completo', async () => {
      const pagina1 = await detalhar(`${numero}?pageSize=5`).expect(200);
      const res = await detalhar(`${numero}?pageSize=5&page=2`).expect(200);
      const corpo = res.body as DetalheProcessoDto;

      expect(corpo.movimentacoes).toEqual({
        items: movs.slice(5, 7),
        page: 2,
        pageSize: 5,
        total: 7,
        totalPages: 2,
      });
      expect(semMovimentacoes(corpo)).toEqual(
        semMovimentacoes(pagina1.body as DetalheProcessoDto),
      );
      expect(semMovimentacoes(corpo)).toEqual(cabecalho);
    });

    it('200: uma página sem a movimentação com trânsito mantém o agregado do processo', async () => {
      const posicao = movs.findIndex((m) => m.transitouEmJulgado);
      const outra = posicao === 0 ? 2 : 1;
      const res = await detalhar(`${numero}?pageSize=1&page=${outra}`).expect(
        200,
      );
      const corpo = res.body as DetalheProcessoDto;

      expect(corpo.movimentacoes.items).toHaveLength(1);
      expect(corpo.movimentacoes.items[0].transitouEmJulgado).toBe(false);
      expect(semMovimentacoes(corpo)).toEqual(cabecalho);
    });

    it('200: sem page/pageSize usa page 1 e pageSize 10', async () => {
      const res = await detalhar(numero).expect(200);
      const corpo = res.body as DetalheProcessoDto;

      expect(corpo.movimentacoes.page).toBe(1);
      expect(corpo.movimentacoes.pageSize).toBe(10);
    });

    it('200: página além da última devolve items vazio e o cabeçalho completo', async () => {
      const res = await detalhar(`${numero}?page=9`).expect(200);

      expect(res.body).toEqual({
        ...cabecalho,
        movimentacoes: {
          items: [],
          page: 9,
          pageSize: 10,
          total: 7,
          totalPages: 1,
        },
      });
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
      const res = await detalhar(`${numero}${query}`).expect(400);

      expect((res.body as Erro).message).toContain(mensagem);
    });

    it('400: parâmetro de query não permitido', async () => {
      await detalhar(`${numero}?foo=1`).expect(400);
    });
  });

  it('404: CNJ bem formado sem dados', async () => {
    const res = await detalhar('00000000000000000000').expect(404);

    expect((res.body as Erro).message).toBe('Processo não encontrado.');
  });

  it('404: inexistente também com máscara', async () => {
    const res = await detalhar('0000000-00.0000.0.00.0000').expect(404);

    expect((res.body as Erro).message).toBe('Processo não encontrado.');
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
    ['só espaços', '%20%20'],
  ])('400: %s (%s)', async (_caso, valor) => {
    const res = await detalhar(valor).expect(400);

    expect((res.body as Erro).message).toEqual([mensagemCnj]);
  });

  it('401: sem token', async () => {
    await request(app.getHttpServer()).get(`/processos/${numero}`).expect(401);
  });

  it('401: token inválido', async () => {
    await request(app.getHttpServer())
      .get(`/processos/${numero}`)
      .set('Authorization', 'Bearer token-invalido')
      .expect(401);
  });
});
