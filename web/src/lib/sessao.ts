export const CHAVE_TOKEN = 'juscash.token';

export interface Sessao {
  token: string;
  nome: string;
}

export function salvarToken(token: string): void {
  sessionStorage.setItem(CHAVE_TOKEN, token);
}

export function lerToken(): string | null {
  return sessionStorage.getItem(CHAVE_TOKEN);
}

export function limparToken(): void {
  sessionStorage.removeItem(CHAVE_TOKEN);
}

function decodificarBase64Url(parte: string): string {
  const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
  const preenchido = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binario = atob(preenchido);
  const bytes = Uint8Array.from(binario, (caractere) =>
    caractere.charCodeAt(0),
  );
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function validarToken(
  token: string,
  agora: number = Date.now(),
): Sessao | null {
  const partes = token.split('.');
  if (partes.length !== 3 || !partes[1]) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(decodificarBase64Url(partes[1]));
  } catch {
    return null;
  }
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload))
    return null;

  const { nome, exp } = payload as { nome?: unknown; exp?: unknown };
  if (typeof nome !== 'string' || nome.trim() === '') return null;
  if (exp !== undefined) {
    if (typeof exp !== 'number' || !Number.isFinite(exp)) return null;
    if (exp * 1000 <= agora) return null;
  }

  return { token, nome: nome.trim() };
}

export function lerSessao(agora: number = Date.now()): Sessao | null {
  const token = lerToken();
  if (token === null) return null;
  const sessao = validarToken(token, agora);
  if (!sessao) limparToken();
  return sessao;
}

export function iniciais(nome: string): string {
  const palavras = nome.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return '';
  const primeiraLetra = (palavra: string) =>
    (Array.from(palavra)[0] ?? '').toLocaleUpperCase('pt-BR');
  const primeira = primeiraLetra(palavras[0]);
  if (palavras.length === 1) return primeira;
  return primeira + primeiraLetra(palavras[palavras.length - 1]);
}
