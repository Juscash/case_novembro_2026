import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

type Tribunal = { sigla: string; nome: string };

const tribunaisEsperados = (
  JSON.parse(
    readFileSync(resolve(__dirname, '../../dados/tribunais.json'), 'utf-8'),
  ) as Tribunal[]
)
  .map(({ sigla, nome }) => ({ sigla, nome }))
  .sort((a, b) => (a.sigla < b.sigla ? -1 : a.sigla > b.sigla ? 1 : 0));

describe('GET /tribunais (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  const payload = { sub: 'teste', email: 'teste@example.com', nome: 'Teste' };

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

  it('200: devolve os 10 tribunais com sigla e nome, ordenados por sigla', async () => {
    const res = await request(app.getHttpServer())
      .get('/tribunais')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const tribunais = res.body as Tribunal[];

    expect(tribunais).toHaveLength(10);
    expect(tribunais).toEqual(tribunaisEsperados);
  });

  it('401: sem token', async () => {
    await request(app.getHttpServer()).get('/tribunais').expect(401);
  });

  it('401: token inválido', async () => {
    await request(app.getHttpServer())
      .get('/tribunais')
      .set('Authorization', 'Bearer token.invalido.aqui')
      .expect(401);
  });

  it('401: token expirado', async () => {
    const expirado = await app
      .get(JwtService)
      .signAsync(payload, { expiresIn: -10 });

    await request(app.getHttpServer())
      .get('/tribunais')
      .set('Authorization', `Bearer ${expirado}`)
      .expect(401);
  });

  it('401: token assinado com outro segredo', async () => {
    const forjado = await new JwtService({
      secret: 'outro-segredo-que-nao-e-o-da-aplicacao-0123456789',
    }).signAsync(payload);

    await request(app.getHttpServer())
      .get('/tribunais')
      .set('Authorization', `Bearer ${forjado}`)
      .expect(401);
  });
});
