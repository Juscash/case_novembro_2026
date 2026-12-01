function base64Url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function criarToken(payload: Record<string, unknown>): string {
  const cabecalho = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  return `${cabecalho}.${base64Url(JSON.stringify(payload))}.assinatura`;
}

export function tokenValido(nome = 'Carla Nunes'): string {
  return criarToken({
    sub: '1',
    email: 'carla@exemplo.com',
    nome,
    exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60,
  });
}
