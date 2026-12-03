import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { resumoExtrativo } from '../src/comunicacoes/resumo/resumo-extrativo';
import { prepararImportacao } from '../src/database/importacao';

const dir = resolve(__dirname, '../../dados');
const ler = (arquivo: string): unknown =>
  JSON.parse(readFileSync(resolve(dir, arquivo), 'utf-8'));
const { comunicacoes } = prepararImportacao(
  ler('tribunais.json'),
  ler('comunicacoes.json'),
);

describe('POST /comunicacoes/:id/resumo (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  const alvo = comunicacoes[0];

  const resumir = (id: string | number) =>
    request(app.getHttpServer())
      .post(`/comunicacoes/${id}/resumo`)
      .set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    token = await app
      .get(JwtService)
      .signAsync({ sub: 'teste', email: 'teste@example.com', nome: 'Teste' });
  });

  afterAll(async () => {
    await app.close();
  });

  it('200: sem chave configurada, devolve o resumo extrativo do texto', async () => {
    const resposta = await resumir(alvo.id).expect(200);
    expect(resposta.body).toEqual({
      comunicacaoId: alvo.id,
      resumo: resumoExtrativo(alvo.texto),
      estrategia: 'extrativo',
    });
    expect(resposta.body.resumo.length).toBeGreaterThan(0);
  });

  it('404: comunicação inexistente', async () => {
    const resposta = await resumir(999999999).expect(404);
    expect(resposta.body).toMatchObject({
      statusCode: 404,
      message: 'Comunicação não encontrada.',
    });
  });

  it('400: id que não é inteiro', async () => {
    await resumir('abc').expect(400);
  });

  it('401: sem token e com token inválido', async () => {
    await request(app.getHttpServer())
      .post(`/comunicacoes/${alvo.id}/resumo`)
      .expect(401);
    await request(app.getHttpServer())
      .post(`/comunicacoes/${alvo.id}/resumo`)
      .set('Authorization', 'Bearer token-invalido')
      .expect(401);
  });
});
