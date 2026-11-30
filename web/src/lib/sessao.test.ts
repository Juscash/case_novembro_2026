import { beforeEach, describe, expect, it } from 'vitest';
import { CHAVE_TOKEN, lerToken, limparToken, salvarToken } from './sessao';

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
