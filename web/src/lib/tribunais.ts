import { requisitar } from './api';

export interface Tribunal {
  sigla: string;
  nome: string;
}

export async function buscarTribunais(
  signal?: AbortSignal,
): Promise<Tribunal[]> {
  const resposta = await requisitar<Tribunal[]>('tribunais', { signal });
  if (!Array.isArray(resposta)) {
    throw new Error('Resposta inesperada de GET /tribunais');
  }
  return resposta;
}
