import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  API_URL_PADRAO,
  ApiError,
  montarUrl,
  obterApiUrl,
  registrarTratador401,
  requisitar,
} from './api';
import { salvarToken } from './sessao';

function responderCom(resposta: Response) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta);
}

async function capturar(promessa: Promise<unknown>): Promise<unknown> {
  return promessa.catch((e: unknown) => e);
}

describe('cliente HTTP', () => {
  it('usa http://localhost:3000 quando VITE_API_URL não está definida', () => {
    vi.stubEnv('VITE_API_URL', undefined);
    expect(obterApiUrl()).toBe(API_URL_PADRAO);
    expect(API_URL_PADRAO).toBe('http://localhost:3000');
  });

  it.each([[''], ['   ']])(
    'usa http://localhost:3000 quando VITE_API_URL é %j',
    (valor) => {
      vi.stubEnv('VITE_API_URL', valor);
      expect(obterApiUrl()).toBe('http://localhost:3000');
    },
  );

  it('usa VITE_API_URL sem a barra final', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.exemplo.com/');
    expect(obterApiUrl()).toBe('https://api.exemplo.com');
    expect(montarUrl('/auth/login')).toBe('https://api.exemplo.com/auth/login');
  });

  it('envia JSON e devolve o corpo da resposta', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const fetchMock = responderCom(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    const dados = await requisitar<{ ok: boolean }>('auth/login', {
      method: 'POST',
      corpo: { email: 'a@b.com' },
    });

    expect(dados).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3000/auth/login');
    expect(init?.body).toBe('{"email":"a@b.com"}');
    expect(new Headers(init?.headers).get('Content-Type')).toBe(
      'application/json',
    );
  });

  it('GET sem corpo: sem body e sem Content-Type, com Accept e o Authorization de quem chamou', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const fetchMock = responderCom(new Response('[]', { status: 200 }));

    await requisitar('comunicacoes', {
      headers: { Authorization: 'Bearer abc' },
    });

    const [, init] = fetchMock.mock.calls[0];
    const cabecalhos = new Headers(init?.headers);
    expect(init?.body).toBeUndefined();
    expect(cabecalhos.has('Content-Type')).toBe(false);
    expect(cabecalhos.get('Accept')).toBe('application/json');
    expect(cabecalhos.get('Authorization')).toBe('Bearer abc');
  });

  it('preserva o Accept enviado por quem chamou', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const fetchMock = responderCom(new Response('{}', { status: 200 }));

    await requisitar('docs-json', { headers: { Accept: 'text/plain' } });

    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init?.headers).get('Accept')).toBe('text/plain');
  });

  it('resolve undefined em 204 sem corpo', async () => {
    vi.stubEnv('VITE_API_URL', '');
    responderCom(new Response(null, { status: 204 }));

    await expect(requisitar('auth/logout')).resolves.toBeUndefined();
  });

  it('lança ApiError com status e corpo em resposta não 2xx', async () => {
    vi.stubEnv('VITE_API_URL', '');
    responderCom(
      new Response(JSON.stringify({ message: 'Não autorizado' }), {
        status: 401,
      }),
    );

    const erro = await capturar(requisitar('comunicacoes'));
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(401);
    expect((erro as ApiError).corpo).toEqual({ message: 'Não autorizado' });
  });

  it('lança ApiError em resposta não 2xx sem corpo (ex.: 401 vazio)', async () => {
    vi.stubEnv('VITE_API_URL', '');
    responderCom(new Response(null, { status: 401 }));

    const erro = await capturar(requisitar('comunicacoes'));
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(401);
    expect((erro as ApiError).corpo).toBeUndefined();
    expect((erro as ApiError).erroDeRede).toBe(false);
  });

  it('lança ApiError com o texto como corpo em resposta não 2xx em texto puro', async () => {
    vi.stubEnv('VITE_API_URL', '');
    responderCom(new Response('Bad Gateway', { status: 502 }));

    const erro = await capturar(requisitar('comunicacoes'));
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(502);
    expect((erro as ApiError).corpo).toBe('Bad Gateway');
  });

  it('lança ApiError em resposta 2xx com corpo que não é JSON', async () => {
    vi.stubEnv('VITE_API_URL', '');
    responderCom(new Response('<html></html>', { status: 200 }));

    const erro = await capturar(requisitar('comunicacoes'));
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(200);
    expect((erro as ApiError).corpo).toBe('<html></html>');
  });

  it('lança ApiError com status 0 quando o fetch falha (rede, CORS, abort)', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const falha = new TypeError('Failed to fetch');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(falha);

    const erro = await capturar(requisitar('comunicacoes'));
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(0);
    expect((erro as ApiError).erroDeRede).toBe(true);
    expect((erro as ApiError).corpo).toBe(falha);
    expect((erro as ApiError).cause).toBe(falha);
  });

  it.each([[200], [503]])(
    'preserva o status %i quando a conexão cai durante a leitura do corpo',
    async (status) => {
      vi.stubEnv('VITE_API_URL', '');
      const falha = new TypeError('network error');
      const resposta = new Response('{}', { status });
      vi.spyOn(resposta, 'text').mockRejectedValue(falha);
      responderCom(resposta);

      const erro = await capturar(requisitar('comunicacoes'));
      expect(erro).toBeInstanceOf(ApiError);
      expect((erro as ApiError).status).toBe(status);
      expect((erro as ApiError).erroDeRede).toBe(false);
      expect((erro as ApiError).corpo).toBe(falha);
      expect((erro as ApiError).cause).toBe(falha);
    },
  );
});

describe('cliente HTTP — Bearer e 401', () => {
  let desfazer: (() => void) | undefined;

  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', '');
  });

  afterEach(() => {
    desfazer?.();
    desfazer = undefined;
  });

  function autorizacaoEnviada(fetchMock: ReturnType<typeof responderCom>) {
    const [, init] = fetchMock.mock.calls[0];
    return new Headers(init?.headers).get('Authorization');
  }

  it('injeta o Bearer do token guardado nas chamadas protegidas', async () => {
    salvarToken('tok.en.1');
    const fetchMock = responderCom(new Response('[]', { status: 200 }));

    await requisitar('comunicacoes');
    expect(autorizacaoEnviada(fetchMock)).toBe('Bearer tok.en.1');
  });

  it('sem token guardado, não envia Authorization', async () => {
    const fetchMock = responderCom(new Response('[]', { status: 200 }));

    await requisitar('comunicacoes');
    expect(autorizacaoEnviada(fetchMock)).toBeNull();
  });

  it('chamada pública sai sem Authorization mesmo com token guardado', async () => {
    salvarToken('tok.en.antigo');
    const fetchMock = responderCom(new Response('{}', { status: 200 }));

    await requisitar('auth/login', {
      method: 'POST',
      publica: true,
      corpo: { email: 'a@b.com', senha: 'x' },
    });

    expect(autorizacaoEnviada(fetchMock)).toBeNull();
    const [, init] = fetchMock.mock.calls[0];
    expect(init).not.toHaveProperty('publica');
  });

  it('com token guardado, o Authorization de quem chama é mantido e o 401 dele não chama o tratador', async () => {
    salvarToken('tok.en.1');
    const tratador = vi.fn();
    desfazer = registrarTratador401(tratador);
    const fetchMock = responderCom(new Response(null, { status: 401 }));

    const erro = await capturar(
      requisitar('comunicacoes', { headers: { Authorization: 'Bearer abc' } }),
    );
    expect((erro as ApiError).status).toBe(401);
    expect(autorizacaoEnviada(fetchMock)).toBe('Bearer abc');
    expect(tratador).not.toHaveBeenCalled();
  });

  it('401 de uma requisição com Bearer chama o tratador com o token enviado', async () => {
    salvarToken('tok.en.1');
    const tratador = vi.fn();
    desfazer = registrarTratador401(tratador);
    responderCom(new Response(null, { status: 401 }));

    const erro = await capturar(requisitar('comunicacoes'));
    expect((erro as ApiError).status).toBe(401);
    expect(tratador).toHaveBeenCalledTimes(1);
    expect(tratador).toHaveBeenCalledWith('tok.en.1');
  });

  it('401 com falha na leitura do corpo também chama o tratador e preserva o status', async () => {
    salvarToken('tok.en.1');
    const tratador = vi.fn();
    desfazer = registrarTratador401(tratador);
    const resposta = new Response('{}', { status: 401 });
    vi.spyOn(resposta, 'text').mockRejectedValue(new TypeError('network'));
    responderCom(resposta);

    const erro = await capturar(requisitar('comunicacoes'));
    expect((erro as ApiError).status).toBe(401);
    expect(tratador).toHaveBeenCalledTimes(1);
  });

  it('401 de uma requisição sem Bearer (pública ou sem token) não chama o tratador', async () => {
    const tratador = vi.fn();
    desfazer = registrarTratador401(tratador);
    responderCom(new Response(null, { status: 401 }));

    await capturar(requisitar('comunicacoes'));
    salvarToken('tok.en.antigo');
    await capturar(requisitar('auth/login', { method: 'POST', publica: true }));

    expect(tratador).not.toHaveBeenCalled();
  });

  it('outros status com Bearer não chamam o tratador', async () => {
    salvarToken('tok.en.1');
    const tratador = vi.fn();
    desfazer = registrarTratador401(tratador);
    responderCom(new Response(null, { status: 403 }));

    await capturar(requisitar('comunicacoes'));
    expect(tratador).not.toHaveBeenCalled();
  });

  it('desfazer o registro desliga o tratador', async () => {
    salvarToken('tok.en.1');
    const tratador = vi.fn();
    registrarTratador401(tratador)();
    responderCom(new Response(null, { status: 401 }));

    await capturar(requisitar('comunicacoes'));
    expect(tratador).not.toHaveBeenCalled();
  });
});
