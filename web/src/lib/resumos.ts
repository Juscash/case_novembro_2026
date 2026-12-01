import { requisitar } from './api';

export interface Resumo {
  comunicacaoId: number;
  resumo: string;
  estrategia: 'ia' | 'extrativo';
}

export const chaveResumo = (comunicacaoId: number) =>
  ['resumo', comunicacaoId] as const;

export async function buscarResumo(
  comunicacaoId: number,
  signal?: AbortSignal,
): Promise<Resumo> {
  const resposta = await requisitar<Resumo>(
    `comunicacoes/${comunicacaoId}/resumo`,
    { method: 'POST', signal },
  );
  if (
    !resposta ||
    typeof resposta.resumo !== 'string' ||
    (resposta.estrategia !== 'ia' && resposta.estrategia !== 'extrativo')
  ) {
    throw new Error('Resposta inesperada de POST /comunicacoes/:id/resumo');
  }
  return resposta;
}
