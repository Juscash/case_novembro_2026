export const DESTINO_PADRAO = '/comunicacoes';

const ROTAS_PUBLICAS = new Set(['/login', '/cadastro']);

function temCaractereDeControle(texto: string): boolean {
  for (let i = 0; i < texto.length; i++) {
    const codigo = texto.charCodeAt(i);
    if (codigo <= 0x1f || (codigo >= 0x7f && codigo <= 0x9f)) return true;
  }
  return false;
}

function normalizarCaminho(pathname: string): string {
  let caminho: string;
  try {
    caminho = decodeURIComponent(pathname);
  } catch {
    caminho = pathname;
  }
  return caminho.toLowerCase().replace(/\/+$/, '') || '/';
}

export function resolverDestino(destino: unknown): string {
  if (typeof destino !== 'string') return DESTINO_PADRAO;
  if (!destino.startsWith('/')) return DESTINO_PADRAO;
  if (destino.startsWith('//')) return DESTINO_PADRAO;
  if (destino.includes('\\')) return DESTINO_PADRAO;
  if (temCaractereDeControle(destino)) return DESTINO_PADRAO;

  try {
    const origem = window.location.origin;
    const url = new URL(destino, origem);
    if (url.origin !== origem) return DESTINO_PADRAO;
    if (ROTAS_PUBLICAS.has(normalizarCaminho(url.pathname)))
      return DESTINO_PADRAO;
    return url.pathname + url.search + url.hash;
  } catch {
    return DESTINO_PADRAO;
  }
}
