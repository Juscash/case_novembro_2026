import { dividirFrases, resumoExtrativo } from './resumo-extrativo';

const TEXTO = [
  'Intimação da parte autora para manifestação sobre o laudo pericial.',
  'O laudo pericial foi juntado aos autos em 10/08/2025.',
  'Fica a parte autora intimada a se manifestar sobre o laudo pericial no prazo de 15 dias.',
  'Publique-se.',
  'Cumpra-se.',
  'São Paulo, 15 de agosto de 2025.',
].join(' ');

describe('resumoExtrativo', () => {
  it('escolhe até 3 frases, as mais relevantes, na ordem do texto', () => {
    const resumo = resumoExtrativo(TEXTO);
    const frases = dividirFrases(resumo);
    expect(frases).toHaveLength(3);
    expect(resumo).toContain('no prazo de 15 dias');
    expect(resumo).not.toContain('Publique-se');
    const posicoes = frases.map((frase) => TEXTO.indexOf(frase));
    expect([...posicoes].sort((a, b) => a - b)).toEqual(posicoes);
  });

  it('texto com até 3 frases volta inteiro, com os espaços normalizados', () => {
    expect(resumoExtrativo('  Primeira frase.\n\nSegunda   frase. ')).toBe(
      'Primeira frase. Segunda frase.',
    );
  });

  it('é determinístico e lida com texto vazio', () => {
    expect(resumoExtrativo(TEXTO)).toBe(resumoExtrativo(TEXTO));
    expect(resumoExtrativo('   ')).toBe('');
  });

  it('não quebra a frase em abreviações seguidas de minúscula ou número de artigo', () => {
    expect(
      dividirFrases('Nos termos do art. 523 do CPC, pague. Prazo de 15 dias.'),
    ).toEqual(['Nos termos do art. 523 do CPC, pague.', 'Prazo de 15 dias.']);
  });
});
