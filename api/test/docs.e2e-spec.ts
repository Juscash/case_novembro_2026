import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

type Parametro = {
  name: string;
  in: string;
  required?: boolean;
  schema?: Record<string, unknown>;
};
type Operacao = {
  summary?: string;
  security?: Record<string, string[]>[];
  parameters?: Parametro[];
  requestBody?: { content: Record<string, { schema: { $ref: string } }> };
  responses: Record<string, unknown>;
};
type Esquema = { properties?: Record<string, unknown> };
type DocumentoOpenApi = {
  openapi: string;
  info: { title: string };
  paths: Record<string, Record<string, Operacao>>;
  components: {
    securitySchemes: Record<string, Record<string, string>>;
    schemas: Record<string, Esquema>;
  };
};

describe('Documentação OpenAPI (e2e)', () => {
  let app: INestApplication<App>;
  let doc: DocumentoOpenApi;

  const operacao = (path: string, metodo: string): Operacao =>
    doc.paths[path][metodo];

  const parametro = (op: Operacao, nome: string): Parametro => {
    const p = op.parameters?.find((x) => x.name === nome);
    if (!p) throw new Error(`parâmetro ${nome} ausente`);
    return p;
  };

  const propriedades = (esquema: string): string[] =>
    Object.keys(doc.components.schemas[esquema]?.properties ?? {}).sort();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const res = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    doc = res.body as DocumentoOpenApi;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /docs é público e serve o Swagger UI', async () => {
    const res = await request(app.getHttpServer()).get('/docs').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('swagger-ui');
  });

  it('GET /docs-json é público e é um documento OpenAPI 3', () => {
    expect(doc.openapi).toMatch(/^3\./);
    expect(doc.info.title).toBe('JusCash Comunicações API');
  });

  it('documenta exatamente as 5 rotas do contrato e a rota bônus de resumo', () => {
    const rotas = Object.entries(doc.paths)
      .flatMap(([path, metodos]) =>
        Object.keys(metodos).map((m) => `${m.toUpperCase()} ${path}`),
      )
      .sort();
    expect(rotas).toEqual(
      [
        'POST /auth/cadastro',
        'POST /auth/login',
        'GET /tribunais',
        'GET /comunicacoes',
        'GET /processos/{numero}',
        'POST /comunicacoes/{id}/resumo',
      ].sort(),
    );
  });

  it('todas as rotas têm resumo', () => {
    for (const metodos of Object.values(doc.paths)) {
      for (const op of Object.values(metodos)) {
        expect(op.summary).toBeTruthy();
      }
    }
  });

  it('declara o esquema Bearer JWT e o exige só nas rotas protegidas', () => {
    const esquemas = Object.entries(doc.components.securitySchemes);
    expect(esquemas).toHaveLength(1);
    const [nome, esquema] = esquemas[0];
    expect(esquema).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });

    for (const [path, metodo] of [
      ['/tribunais', 'get'],
      ['/comunicacoes', 'get'],
      ['/processos/{numero}', 'get'],
      ['/comunicacoes/{id}/resumo', 'post'],
    ]) {
      expect(operacao(path, metodo).security).toEqual([{ [nome]: [] }]);
    }
    for (const path of ['/auth/cadastro', '/auth/login']) {
      expect(operacao(path, 'post').security).toBeUndefined();
    }
  });

  it('GET /comunicacoes: query page, pageSize (máximo 50) e filtros, todos opcionais', () => {
    const op = operacao('/comunicacoes', 'get');
    const nomes = (op.parameters ?? []).map((p) => p.name).sort();
    expect(nomes).toEqual(
      [
        'page',
        'pageSize',
        'numeroProcesso',
        'tribunal',
        'dataInicio',
        'dataFim',
      ].sort(),
    );
    for (const p of op.parameters ?? []) {
      expect(p.in).toBe('query');
      expect(p.required).toBe(false);
    }
    expect(parametro(op, 'pageSize').schema).toMatchObject({
      maximum: 50,
      minimum: 1,
      default: 10,
    });
    expect(parametro(op, 'page').schema).toMatchObject({
      minimum: 1,
      default: 1,
    });
    expect(parametro(op, 'dataInicio').schema).toMatchObject({
      format: 'date',
    });
    expect(parametro(op, 'dataFim').schema).toMatchObject({ format: 'date' });
    expect(Object.keys(op.responses).sort()).toEqual(['200', '400', '401']);
  });

  it('GET /processos/{numero}: path obrigatório, paginação e respostas 200/400/401/404', () => {
    const op = operacao('/processos/{numero}', 'get');
    const numero = parametro(op, 'numero');
    expect(numero.in).toBe('path');
    expect(numero.required).toBe(true);

    for (const nome of ['page', 'pageSize']) {
      const p = parametro(op, nome);
      expect(p.in).toBe('query');
      expect(p.required).toBe(false);
    }
    expect(Object.keys(op.responses).sort()).toEqual([
      '200',
      '400',
      '401',
      '404',
    ]);
  });

  it('rotas de /auth: corpo da requisição e respostas de erro do contrato', () => {
    const cadastro = operacao('/auth/cadastro', 'post');
    expect(
      cadastro.requestBody?.content['application/json'].schema.$ref,
    ).toMatch(/CadastroDto$/);
    expect(Object.keys(cadastro.responses).sort()).toEqual([
      '201',
      '400',
      '409',
    ]);

    const login = operacao('/auth/login', 'post');
    expect(login.requestBody?.content['application/json'].schema.$ref).toMatch(
      /LoginDto$/,
    );
    expect(Object.keys(login.responses).sort()).toEqual(['200', '400', '401']);

    expect(propriedades('CadastroDto')).toEqual(['email', 'nome', 'senha']);
    expect(propriedades('LoginDto')).toEqual(['email', 'senha']);
  });

  it('GET /tribunais: respostas 200 e 401', () => {
    expect(Object.keys(operacao('/tribunais', 'get').responses).sort()).toEqual(
      ['200', '401'],
    );
  });

  it('os padrões documentados de numeroProcesso, numero e tribunal aceitam e rejeitam o esperado', () => {
    const padrao = (op: Operacao, nome: string): RegExp =>
      new RegExp(parametro(op, nome).schema?.pattern as string);
    const comunicacoes = operacao('/comunicacoes', 'get');
    const cnjs = [
      padrao(comunicacoes, 'numeroProcesso'),
      padrao(operacao('/processos/{numero}', 'get'), 'numero'),
    ];
    for (const cnj of cnjs) {
      expect(cnj.test('5449024-33.2021.8.12.0119')).toBe(true);
      expect(cnj.test('54490243320218120119')).toBe(true);
      expect(cnj.test('5449024')).toBe(false);
      expect(cnj.test(' 5449024-33.2021.8.12.0119 ')).toBe(true);
      expect(cnj.test(' 54490243320218120119 ')).toBe(true);
      expect(cnj.test('5449024-33.2021.8.12. 0119')).toBe(false);
    }
    const tribunal = padrao(comunicacoes, 'tribunal');
    expect(tribunal.test('TJMS')).toBe(true);
    expect(tribunal.test('tjms')).toBe(true);
    expect(tribunal.test(' tjsp ')).toBe(true);
    expect(tribunal.test('TJ-SP')).toBe(false);
    expect(tribunal.test('TJ SP')).toBe(false);
  });

  it('cada resposta de erro traz exemplo com o seu status e a mensagem real', () => {
    type Resposta = { content: Record<string, { example?: unknown }> };
    const exemplo = (path: string, metodo: string, status: string): unknown =>
      (operacao(path, metodo).responses[status] as Resposta).content[
        'application/json'
      ].example;

    const token401 = {
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Token de acesso ausente.',
    };
    for (const [path, metodo] of [
      ['/tribunais', 'get'],
      ['/comunicacoes', 'get'],
      ['/processos/{numero}', 'get'],
    ]) {
      expect(exemplo(path, metodo, '401')).toEqual(token401);
    }
    expect(exemplo('/auth/login', 'post', '401')).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'E-mail ou senha incorretos.',
    });
    expect(exemplo('/auth/cadastro', 'post', '409')).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'E-mail já cadastrado.',
    });
    expect(exemplo('/processos/{numero}', 'get', '404')).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'Processo não encontrado.',
    });
    for (const [path, metodo] of [
      ['/auth/cadastro', 'post'],
      ['/auth/login', 'post'],
      ['/comunicacoes', 'get'],
      ['/processos/{numero}', 'get'],
    ]) {
      expect(exemplo(path, metodo, '400')).toMatchObject({
        statusCode: 400,
        error: 'Bad Request',
        message: expect.any(Array) as unknown,
      });
    }
  });

  it('ErroResponse.message é string ou lista de strings, sem type conflitante', () => {
    const message = doc.components.schemas.ErroResponse.properties?.message as {
      type?: string;
      oneOf?: unknown[];
    };
    expect(message.type).toBeUndefined();
    expect(message.oneOf).toEqual([
      { type: 'string' },
      { type: 'array', items: { type: 'string' } },
    ]);
  });

  it('campos inteiros documentados como integer e polo com enum', () => {
    const tipo = (esquema: string, prop: string): unknown =>
      (doc.components.schemas[esquema].properties?.[prop] as { type: string })
        .type;
    for (const esquema of ['PaginaComunicacoesDto', 'PaginaMovimentacoesDto']) {
      for (const prop of ['page', 'pageSize', 'total', 'totalPages']) {
        expect(tipo(esquema, prop)).toBe('integer');
      }
    }
    for (const esquema of ['ComunicacaoItemDto', 'MovimentacaoDto']) {
      expect(tipo(esquema, 'id')).toBe('integer');
    }
    expect(tipo('DetalheProcessoDto', 'totalMovimentacoes')).toBe('integer');
    expect(
      (
        doc.components.schemas.DestinatarioDto.properties?.polo as {
          enum: string[];
        }
      ).enum,
    ).toEqual(['A', 'P']);
  });

  it('expõe os esquemas de resposta com as propriedades', () => {
    expect(propriedades('TribunalDto')).toEqual(['nome', 'sigla']);
    expect(propriedades('PaginaComunicacoesDto')).toEqual(
      ['items', 'page', 'pageSize', 'total', 'totalPages'].sort(),
    );
    expect(propriedades('ComunicacaoItemDto')).toEqual(
      expect.arrayContaining([
        'id',
        'dataDisponibilizacao',
        'tipoComunicacao',
        'nomeOrgao',
        'texto',
        'siglaTribunal',
        'processo',
        'destinatarios',
        'advogados',
      ]),
    );
    expect(propriedades('DetalheProcessoDto')).toEqual(
      [
        'numero',
        'numeroMascara',
        'classe',
        'tribunal',
        'destinatarios',
        'totalMovimentacoes',
        'transitouEmJulgado',
        'movimentacoes',
      ].sort(),
    );
    expect(propriedades('MovimentacaoDto')).toEqual(
      expect.arrayContaining(['id', 'texto', 'transitouEmJulgado']),
    );
    expect(propriedades('UsuarioCriado')).toEqual(['email', 'id', 'nome']);
    expect(propriedades('LoginResponse')).toEqual(['accessToken']);
  });
});
