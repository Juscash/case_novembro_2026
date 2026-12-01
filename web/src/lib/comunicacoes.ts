import { requisitar } from './api';

export interface Destinatario {
  nome: string;
  polo: string;
}

export interface Comunicacao {
  id: number;
  dataDisponibilizacao: string;
  tipoComunicacao: string;
  texto: string;
  siglaTribunal: string;
  destinatarios: Destinatario[];
  processo: {
    numero: string;
    numeroMascara: string;
    classe: string;
  };
}

export interface PaginaComunicacoes {
  items: Comunicacao[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function lerPagina(parametros: URLSearchParams): number {
  const valor = parametros.get('page');
  if (valor === null || !/^\d+$/.test(valor)) return 1;
  const pagina = Number(valor);
  return Number.isSafeInteger(pagina) && pagina >= 1 ? pagina : 1;
}

export function buscaDaPagina(
  parametros: URLSearchParams,
  pagina: number,
): string {
  const nova = new URLSearchParams(parametros);
  if (pagina === 1) nova.delete('page');
  else nova.set('page', String(pagina));
  const texto = nova.toString();
  return texto ? `?${texto}` : '';
}

export function chaveComunicacoes(pagina: number) {
  return ['comunicacoes', { page: pagina }] as const;
}

export async function buscarComunicacoes(
  pagina: number,
  signal?: AbortSignal,
): Promise<PaginaComunicacoes> {
  const resposta = await requisitar<PaginaComunicacoes>(
    `comunicacoes?${new URLSearchParams({ page: String(pagina) })}`,
    { signal },
  );
  if (!resposta || !Array.isArray(resposta.items)) {
    throw new Error('Resposta inesperada de GET /comunicacoes');
  }
  return resposta;
}

export function formatarData(data: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!partes) return data;
  const [, ano, mes, dia] = partes;
  return `${dia}/${mes}/${ano}`;
}

export type ItemPaginacao = number | 'reticencias';

export function itensDaPaginacao(
  atual: number,
  totalPaginas: number,
): ItemPaginacao[] {
  if (totalPaginas <= 7) {
    return Array.from({ length: totalPaginas }, (_, i) => i + 1);
  }
  const visiveis = [1, atual - 1, atual, atual + 1, totalPaginas]
    .filter((pagina) => pagina >= 1 && pagina <= totalPaginas)
    .filter((pagina, i, lista) => lista.indexOf(pagina) === i)
    .sort((a, b) => a - b);

  const itens: ItemPaginacao[] = [];
  let anterior = 0;
  for (const pagina of visiveis) {
    if (pagina - anterior === 2) itens.push(anterior + 1);
    else if (pagina - anterior > 2) itens.push('reticencias');
    itens.push(pagina);
    anterior = pagina;
  }
  return itens;
}
