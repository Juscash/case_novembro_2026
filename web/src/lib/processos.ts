import { requisitar } from './api';
import type { Destinatario } from './comunicacoes';

export interface Movimentacao {
  id: number;
  dataDisponibilizacao: string;
  tipoComunicacao: string;
  texto: string;
  siglaTribunal: string;
  destinatarios: Destinatario[];
  transitouEmJulgado: boolean;
}

export interface DetalheProcesso {
  numero: string;
  numeroMascara: string;
  classe: string;
  tribunal: { sigla: string; nome: string };
  destinatarios: Destinatario[];
  totalMovimentacoes: number;
  transitouEmJulgado: boolean;
  movimentacoes: {
    items: Movimentacao[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export function chaveProcesso(numero: string, pagina: number) {
  return ['processo', numero, { page: pagina }] as const;
}

export async function buscarProcesso(
  numero: string,
  pagina: number,
  signal?: AbortSignal,
): Promise<DetalheProcesso> {
  const resposta = await requisitar<DetalheProcesso>(
    `processos/${encodeURIComponent(numero)}?${new URLSearchParams({ page: String(pagina) })}`,
    { signal },
  );
  if (!resposta || !Array.isArray(resposta.movimentacoes?.items)) {
    throw new Error('Resposta inesperada de GET /processos/:numero');
  }
  return resposta;
}

export function textoAtualizacoes(total: number): string {
  return total === 1 ? '1 atualização' : `${total} atualizações`;
}

export function trechosDeTransito(
  texto: string,
): { texto: string; destaque: boolean }[] {
  return texto
    .split(/(transitou\s+em\s+julgado)/i)
    .filter((parte) => parte !== '')
    .map((parte) => ({
      texto: parte,
      destaque: /^transitou\s+em\s+julgado$/i.test(parte),
    }));
}
