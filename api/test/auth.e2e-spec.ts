import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { JwtPayload } from '../src/auth/jwt-payload';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Autenticação (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const valido = {
    nome: 'Carla Nunes',
    email: 'carla@example.com',
    senha: 'senhaSegura1',
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
  });

  beforeEach(async () => {
    await prisma.usuario.deleteMany();
  });

  afterAll(async () => {
    await prisma.usuario.deleteMany();
    await app.close();
  });

  const cadastrar = (body: object) =>
    request(app.getHttpServer()).post('/auth/cadastro').send(body);
  const login = (body: object) =>
    request(app.getHttpServer()).post('/auth/login').send(body);

  describe('POST /auth/cadastro', () => {
    it('201: cria a conta e não devolve a senha nem o hash', async () => {
      const res = await cadastrar(valido).expect(201);
      expect(res.body).toEqual({
        id: expect.any(String),
        nome: 'Carla Nunes',
        email: 'carla@example.com',
      });
      expect(JSON.stringify(res.body)).not.toMatch(/senha/i);
    });

    it('guarda a senha com hash bcrypt (nunca em texto puro)', async () => {
      await cadastrar(valido).expect(201);
      const u = await prisma.usuario.findUniqueOrThrow({
        where: { email: valido.email },
      });
      expect(u.senhaHash).not.toBe(valido.senha);
      expect(u.senhaHash).toMatch(/^\$2[aby]\$12\$/);
      await expect(bcrypt.compare(valido.senha, u.senhaHash)).resolves.toBe(
        true,
      );
    });

    it('normaliza o e-mail (trim + minúsculas) e o nome (trim)', async () => {
      const res = await cadastrar({
        ...valido,
        nome: '  Carla Nunes ',
        email: '  Carla@Example.COM ',
      }).expect(201);
      expect(res.body).toMatchObject({
        nome: 'Carla Nunes',
        email: 'carla@example.com',
      });
    });

    it.each([
      [
        'e-mail inválido',
        { email: 'email@email' },
        'Informe um e-mail válido.',
      ],
      ['e-mail ausente', { email: undefined }, 'Informe um e-mail válido.'],
      [
        'senha com 7 caracteres',
        { senha: '1234567' },
        'A senha deve ter no mínimo 8 caracteres.',
      ],
      [
        'senha ausente',
        { senha: undefined },
        'A senha deve ter no mínimo 8 caracteres.',
      ],
      ['nome ausente', { nome: undefined }, 'Informe o nome completo.'],
      ['nome só com espaços', { nome: '   ' }, 'Informe o nome completo.'],
      [
        'campo não previsto',
        { admin: true },
        'property admin should not exist',
      ],
    ])('400: %s', async (_caso, override, mensagem) => {
      const res = await cadastrar({ ...valido, ...override }).expect(400);
      expect(res.body.message).toContain(mensagem);
      await expect(prisma.usuario.count()).resolves.toBe(0);
    });

    it('aceita senha com exatamente 8 caracteres', async () => {
      await cadastrar({ ...valido, senha: '12345678' }).expect(201);
    });

    it('409: e-mail já cadastrado, inclusive com caixa diferente', async () => {
      await cadastrar(valido).expect(201);
      const res = await cadastrar({
        ...valido,
        email: 'CARLA@example.com',
      }).expect(409);
      expect(res.body.message).toBe('E-mail já cadastrado.');
      await expect(prisma.usuario.count()).resolves.toBe(1);
    });

    it('409 também em cadastros simultâneos (unicidade garantida pelo banco)', async () => {
      const respostas = await Promise.all([
        cadastrar(valido),
        cadastrar(valido),
        cadastrar(valido),
      ]);
      expect(respostas.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      await cadastrar(valido).expect(201);
    });

    it('200: devolve { accessToken } com um JWT válido', async () => {
      const res = await login({
        email: valido.email,
        senha: valido.senha,
      }).expect(200);
      expect(Object.keys(res.body)).toEqual(['accessToken']);

      const payload = await jwt.verifyAsync<JwtPayload>(res.body.accessToken);
      expect(payload).toMatchObject({
        sub: expect.any(String),
        email: valido.email,
        nome: valido.nome,
      });
    });

    it('aceita o e-mail com caixa/espaços diferentes', async () => {
      await login({ email: ' CARLA@example.com ', senha: valido.senha }).expect(
        200,
      );
    });

    it('401: senha incorreta', async () => {
      const res = await login({
        email: valido.email,
        senha: 'senhaErrada1',
      }).expect(401);
      expect(res.body.message).toBe('E-mail ou senha incorretos.');
    });

    it('401: e-mail não cadastrado, com a mesma mensagem (não revela contas)', async () => {
      const res = await login({
        email: 'naoexiste@example.com',
        senha: valido.senha,
      }).expect(401);
      expect(res.body.message).toBe('E-mail ou senha incorretos.');
    });

    it.each([
      ['e-mail inválido', { email: 'invalido', senha: 'qualquer123' }],
      ['senha ausente', { email: valido.email }],
      ['corpo vazio', {}],
    ])('400: %s', async (_caso, body) => {
      await login(body).expect(400);
    });
  });
});
