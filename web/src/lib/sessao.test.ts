import { beforeEach, describe, expect, it } from 'vitest';
import { criarToken, tokenValido } from '../test/token';
import {
  CHAVE_TOKEN,
  iniciais,
  lerSessao,
  lerToken,
  limparToken,
  salvarToken,
  validarToken,
} from './sessao';

describe('sessão', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('devolve null quando não há token', () => {
    expect(lerToken()).toBeNull();
  });

  it('salva o token no sessionStorage e o lê de volta', () => {
    salvarToken('abc.def.ghi');
    expect(sessionStorage.getItem(CHAVE_TOKEN)).toBe('abc.def.ghi');
    expect(lerToken()).toBe('abc.def.ghi');
  });

  it('limpa o token', () => {
    salvarToken('abc.def.ghi');
    limparToken();
    expect(lerToken()).toBeNull();
    expect(sessionStorage.getItem(CHAVE_TOKEN)).toBeNull();
  });
});

describe('validarToken', () => {
  const agora = Date.UTC(2026, 10, 30, 12);
  const emSegundos = (ms: number) => Math.floor(ms / 1000);

  it('decodifica o nome do payload', () => {
    const token = criarToken({
      nome: 'Carla Nunes',
      exp: emSegundos(agora) + 60,
    });
    expect(validarToken(token, agora)).toEqual({ token, nome: 'Carla Nunes' });
  });

  it('decodifica nomes com acento (UTF-8) e caracteres que viram - e _ no base64url', () => {
    const nome = 'João Antônio Çaçá ~~~??? >>>';
    const token = criarToken({ nome, exp: emSegundos(agora) + 60 });
    expect(token.split('.')[1]).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.split('.')[1]).toMatch(/[-_]/);
    expect(validarToken(token, agora)?.nome).toBe(nome);
  });

  it('aceita payload sem exp (a API decide a validade)', () => {
    expect(validarToken(criarToken({ nome: 'Ana' }), agora)?.nome).toBe('Ana');
  });

  it('recusa token vencido, inclusive no segundo exato do exp', () => {
    expect(
      validarToken(
        criarToken({ nome: 'Ana', exp: emSegundos(agora) - 1 }),
        agora,
      ),
    ).toBeNull();
    expect(
      validarToken(criarToken({ nome: 'Ana', exp: emSegundos(agora) }), agora),
    ).toBeNull();
  });

  it.each([
    ['sem três partes', 'abc.def'],
    ['payload vazio', 'abc..ghi'],
    ['payload que não é base64', 'abc.@@@.ghi'],
    ['payload que não é JSON', `abc.${btoa('oi')}.ghi`],
    ['payload que não é UTF-8', `abc.${btoa('\xff\xfe')}.ghi`],
    [
      'payload que é lista',
      criarToken([] as unknown as Record<string, unknown>),
    ],
    ['sem nome', criarToken({ sub: '1' })],
    ['nome vazio', criarToken({ nome: '   ' })],
    ['nome que não é texto', criarToken({ nome: 42 })],
    ['exp que não é número', criarToken({ nome: 'Ana', exp: 'amanhã' })],
  ])('recusa token %s', (_caso, token) => {
    expect(validarToken(token, agora)).toBeNull();
  });
});

describe('lerSessao', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('sem token, devolve null', () => {
    expect(lerSessao()).toBeNull();
  });

  it('com token válido, devolve a sessão e mantém o token', () => {
    const token = tokenValido();
    salvarToken(token);
    expect(lerSessao()).toEqual({ token, nome: 'Carla Nunes' });
    expect(lerToken()).toBe(token);
  });

  it.each([
    ['ilegível', 'nao-e-um-jwt'],
    ['sem nome', criarToken({ sub: '1', exp: 9999999999 })],
    ['vencido', criarToken({ nome: 'Ana', exp: 1 })],
  ])('com token %s, devolve null e apaga o token', (_caso, token) => {
    salvarToken(token);
    expect(lerSessao()).toBeNull();
    expect(lerToken()).toBeNull();
  });
});

describe('iniciais', () => {
  it.each([
    ['Carla Nunes', 'CN'],
    ['carla de souza nunes', 'CN'],
    ['  Carla   Nunes  ', 'CN'],
    ['Carla', 'C'],
    ['élida ávila', 'ÉÁ'],
    ['E\u0301lida A\u0301vila', 'ÉÁ'],
    ['', ''],
  ])('%j -> %j', (nome, esperado) => {
    expect(iniciais(nome)).toBe(esperado);
  });
});
