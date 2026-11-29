import { contemTransitoEmJulgado } from './transito-em-julgado';

describe('contemTransitoEmJulgado', () => {
  it.each([
    ['minúsculas', 'Certifico que a sentença transitou em julgado em 01/07.'],
    ['maiúsculas', 'CERTIFICO QUE A SENTENÇA TRANSITOU EM JULGADO.'],
    ['caixa mista', 'A decisão Transitou Em Julgado.'],
    ['com acento', 'A sentença transitóu em julgado.'],
    ['maiúsculas com acento', 'TRANSITÓU EM JULGÁDO'],
    ['acento já decomposto (NFD)', 'transitóu em julgado'.normalize('NFD')],
    ['quebra de linha entre as palavras', 'transitou\nem julgado'],
    ['espaço duplo entre as palavras', 'transitou  em julgado'],
    ['NBSP entre as palavras', 'transitou\u00a0em\u00a0julgado'],
  ])('detecta a expressão: %s', (_caso, texto) => {
    expect(contemTransitoEmJulgado(texto)).toBe(true);
  });

  it.each([
    ['texto sem a expressão', 'Intimação para manifestação em 15 dias.'],
    ['expressão incompleta', 'transitou em'],
    ['palavras separadas', 'transitou no prazo; julgado depois'],
    ['texto vazio', ''],
  ])('não detecta: %s', (_caso, texto) => {
    expect(contemTransitoEmJulgado(texto)).toBe(false);
  });

  it('limitação documentada: negação também dá true', () => {
    expect(contemTransitoEmJulgado('não transitou em julgado')).toBe(true);
  });
});
