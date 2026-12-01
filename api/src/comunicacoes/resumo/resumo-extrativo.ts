const STOPWORDS = new Set(
  (
    'a o as os de da do das dos e é em no na nos nas um uma uns umas por para com sem que se ' +
    'ao aos à às ou como mais menos foi ser são está estão pelo pela pelos pelas seu sua seus suas ' +
    'este esta estes estas esse essa isso isto aquele aquela não sim já também quando onde qual ' +
    'quais the of art lei nº n'
  ).split(' '),
);

const MAX_FRASES = 3;
const MIN_CARACTERES_FRASE = 25;

function palavras(texto: string): string[] {
  return (texto.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (palavra) => palavra.length > 2 && !STOPWORDS.has(palavra),
  );
}

export function dividirFrases(texto: string): string[] {
  const normalizado = texto.replace(/\s+/g, ' ').trim();
  if (!normalizado) return [];
  return (
    normalizado
      // Só divide antes de maiúscula, aspas ou parêntese: "art. 523" e "fls. 12" não são fim de frase.
      .split(/(?<=[.!?;])\s+(?=[\p{Lu}"“(])/u)
      .map((frase) => frase.trim())
      .filter(Boolean)
  );
}

/**
 * Resumo extrativo determinístico: as frases com mais palavras frequentes no
 * próprio texto, na ordem em que aparecem. Não usa rede nem chave.
 */
export function resumoExtrativo(texto: string): string {
  const frases = dividirFrases(texto);
  if (frases.length <= MAX_FRASES) return frases.join(' ');

  const frequencia = new Map<string, number>();
  for (const palavra of palavras(texto)) {
    frequencia.set(palavra, (frequencia.get(palavra) ?? 0) + 1);
  }

  const pontuadas = frases.map((frase, indice) => {
    const termos = palavras(frase);
    const soma = termos.reduce(
      (total, termo) => total + (frequencia.get(termo) ?? 0),
      0,
    );
    const curta = frase.length < MIN_CARACTERES_FRASE;
    const pontuacao = curta ? 0 : soma / Math.sqrt(Math.max(termos.length, 1));
    return { frase, indice, pontuacao };
  });

  return [...pontuadas]
    .sort((a, b) => b.pontuacao - a.pontuacao || a.indice - b.indice)
    .slice(0, MAX_FRASES)
    .sort((a, b) => a.indice - b.indice)
    .map((item) => item.frase)
    .join(' ');
}
