import { lerToken } from './sessao';

export const API_URL_PADRAO = 'http://localhost:3000';

export function obterApiUrl(): string {
  const configurada = import.meta.env.VITE_API_URL?.trim();
  return (configurada || API_URL_PADRAO).replace(/\/+$/, '');
}

export class ApiError extends Error {
  readonly status: number;
  readonly corpo: unknown;

  constructor(status: number, corpo: unknown, opcoes?: ErrorOptions) {
    super(
      status === 0
        ? 'Não foi possível conectar à API'
        : `A API respondeu ${status}`,
      opcoes,
    );
    this.name = 'ApiError';
    this.status = status;
    this.corpo = corpo;
  }

  get erroDeRede(): boolean {
    return this.status === 0;
  }
}

export interface OpcoesRequisicao extends Omit<RequestInit, 'body'> {
  corpo?: unknown;
  publica?: boolean;
}

export type Tratador401 = (tokenEnviado: string) => void;

let tratador401: Tratador401 | null = null;

export function registrarTratador401(tratador: Tratador401): () => void {
  tratador401 = tratador;
  return () => {
    if (tratador401 === tratador) tratador401 = null;
  };
}

export function montarUrl(caminho: string): string {
  return `${obterApiUrl()}/${caminho.replace(/^\/+/, '')}`;
}

export async function requisitar<T>(
  caminho: string,
  { corpo, headers, publica = false, ...opcoes }: OpcoesRequisicao = {},
): Promise<T | undefined> {
  const cabecalhos = new Headers(headers);
  if (!cabecalhos.has('Accept')) cabecalhos.set('Accept', 'application/json');
  if (corpo !== undefined) cabecalhos.set('Content-Type', 'application/json');
  const body = corpo === undefined ? undefined : JSON.stringify(corpo);

  let tokenEnviado: string | null = null;
  if (!publica && !cabecalhos.has('Authorization')) {
    const token = lerToken();
    if (token) {
      cabecalhos.set('Authorization', `Bearer ${token}`);
      tokenEnviado = token;
    }
  }

  let resposta: Response;
  try {
    resposta = await fetch(montarUrl(caminho), {
      ...opcoes,
      headers: cabecalhos,
      body,
    });
  } catch (erro) {
    throw new ApiError(0, erro, { cause: erro });
  }

  if (resposta.status === 401 && tokenEnviado !== null) {
    tratador401?.(tokenEnviado);
  }

  let texto: string;
  try {
    texto = await resposta.text();
  } catch (erro) {
    throw new ApiError(resposta.status, erro, { cause: erro });
  }

  if (!texto) {
    if (!resposta.ok) throw new ApiError(resposta.status, undefined);
    return undefined;
  }

  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch (erro) {
    throw new ApiError(resposta.status, texto, { cause: erro });
  }
  if (!resposta.ok) throw new ApiError(resposta.status, dados);
  return dados as T;
}
