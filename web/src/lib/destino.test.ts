import { describe, expect, it } from 'vitest';
import { DESTINO_PADRAO, resolverDestino } from './destino';

function emCadaPosicao(trecho: string): [string, string][] {
  return [
    ['início', `/${trecho}processos/123`],
    ['meio', `/processos/${trecho}123`],
    ['fim', `/processos/123${trecho}`],
  ];
}

const CONTROLES: [string, string][] = [
  ['U+0000', '\u0000'],
  ['U+0009 (tabulação)', '\t'],
  ['U+000A (quebra de linha)', '\n'],
  ['U+000D', '\r'],
  ['U+001F', '\u001f'],
  ['U+007F', '\u007f'],
  ['U+0080', '\u0080'],
  ['U+009F', '\u009f'],
];

describe('resolverDestino', () => {
  it.each([
    ['/comunicacoes', '/comunicacoes'],
    ['/processos/123', '/processos/123'],
    ['/processos/123?pagina=2#mov', '/processos/123?pagina=2#mov'],
    [
      '/comunicacoes?tribunal=TJSP&pagina=3',
      '/comunicacoes?tribunal=TJSP&pagina=3',
    ],
    ['/comunicacoes#topo', '/comunicacoes#topo'],
    ['/a/../processos/1', '/processos/1'],
    ['/processos/ação', '/processos/a%C3%A7%C3%A3o'],
  ])('aceita o caminho interno %j', (destino, esperado) => {
    expect(resolverDestino(destino)).toBe(esperado);
  });

  it.each([
    ['ausente', undefined],
    ['null', null],
    ['número', 123],
    ['objeto', { pathname: '/processos/1' }],
    ['lista', ['/processos/1']],
    ['booleano', true],
  ])('recusa valor que não é texto (%s)', (_caso, destino) => {
    expect(resolverDestino(destino)).toBe(DESTINO_PADRAO);
  });

  it.each([
    ['vazio', ''],
    ['relativo', 'processos/1'],
    ['esquema https', 'https://externo.com'],
    ['esquema javascript', 'javascript:alert(1)'],
    ['esquema data', 'data:text/html,oi'],
    ['ponto', './processos/1'],
    ['espaço inicial', ' /processos/1'],
  ])('recusa o que não começa com "/" (%s)', (_caso, destino) => {
    expect(resolverDestino(destino)).toBe(DESTINO_PADRAO);
  });

  it.each([['//externo.com'], ['//externo.com/processos'], ['///externo.com']])(
    'recusa o que começa com "//" (%j)',
    (destino) => {
      expect(resolverDestino(destino)).toBe(DESTINO_PADRAO);
    },
  );

  it.each([
    ['/\\externo.com'],
    ['/a\\b'],
    ...emCadaPosicao('\\').map(([, d]) => [d]),
  ])('recusa "\\" em qualquer posição (%j)', (destino) => {
    expect(resolverDestino(destino)).toBe(DESTINO_PADRAO);
  });

  describe.each(CONTROLES)('recusa o caractere de controle %s', (_nome, c) => {
    it.each([...emCadaPosicao(c), ['logo após //', `/${c}/externo.com`]])(
      'no %s',
      (_posicao, destino) => {
        expect(resolverDestino(destino)).toBe(DESTINO_PADRAO);
      },
    );
  });

  it('recusa toda a faixa C0, DEL e C1, no início, no meio e no fim', () => {
    const codigos = [
      ...Array.from({ length: 0x20 }, (_, i) => i),
      ...Array.from({ length: 0x21 }, (_, i) => 0x7f + i),
    ];
    for (const codigo of codigos) {
      const c = String.fromCharCode(codigo);
      for (const [, destino] of emCadaPosicao(c)) {
        expect(resolverDestino(destino), `U+${codigo.toString(16)}`).toBe(
          DESTINO_PADRAO,
        );
      }
    }
  });

  it.each([
    ['/login'],
    ['/login?x=1'],
    ['/login#a'],
    ['/login/'],
    ['/LOGIN'],
    ['/cadastro'],
    ['/cadastro?x=1'],
    ['/cadastro/'],
    ['/%6Cogin'],
    ['/a/../login'],
    ['/%2e%2e/login'],
    ['/%2E%2E/cadastro'],
    ['/x/%2e%2e/login'],
  ])('recusa as rotas públicas (%j)', (destino) => {
    expect(resolverDestino(destino)).toBe(DESTINO_PADRAO);
  });

  it.each([
    ['/%2F%2Fexterno.com', '/%2F%2Fexterno.com'],
    ['/%5Cexterno', '/%5Cexterno'],
  ])(
    'barra e contrabarra codificadas continuam caminho interno (%j)',
    (destino, esperado) => {
      expect(resolverDestino(destino)).toBe(esperado);
    },
  );

  it('não confunde rotas que só começam com o nome de uma pública', () => {
    expect(resolverDestino('/login-antigo')).toBe('/login-antigo');
    expect(resolverDestino('/cadastros')).toBe('/cadastros');
  });
});
