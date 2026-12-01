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

export interface Filtros {
  numeroProcesso?: string;
  tribunal?: string;
  dataInicio?: string;
  dataFim?: string;
}

const CHAVES_FILTRO = [
  'numeroProcesso',
  'tribunal',
  'dataInicio',
  'dataFim',
] as const;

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

export function normalizarNumeroProcesso(texto: string): string | null {
  const limpo = texto.trim();
  if (!/^[\d.-]+$/.test(limpo)) return null;
  const d = limpo.replace(/\D/g, '');
  if (d.length !== 20) return null;
  return `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d.slice(13, 14)}.${d.slice(14, 16)}.${d.slice(16)}`;
}

export function dataIsoValida(texto: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!partes) return false;
  const [ano, mes, dia] = partes.slice(1).map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}

export function lerFiltros(parametros: URLSearchParams): Filtros {
  const filtros: Filtros = {};
  const numero = parametros.get('numeroProcesso');
  const normalizado = numero ? normalizarNumeroProcesso(numero) : null;
  if (normalizado) filtros.numeroProcesso = normalizado;

  const tribunal = parametros.get('tribunal')?.trim();
  if (tribunal && /^[A-Za-z0-9]{2,10}$/.test(tribunal)) {
    filtros.tribunal = tribunal.toUpperCase();
  }

  const inicio = parametros.get('dataInicio');
  const fim = parametros.get('dataFim');
  if (
    inicio &&
    fim &&
    dataIsoValida(inicio) &&
    dataIsoValida(fim) &&
    inicio <= fim
  ) {
    filtros.dataInicio = inicio;
    filtros.dataFim = fim;
  }
  return filtros;
}

export function buscaComFiltros(
  parametros: URLSearchParams,
  filtros: Filtros,
): string {
  const nova = new URLSearchParams(parametros);
  for (const chave of CHAVES_FILTRO) {
    const valor = filtros[chave];
    if (valor) nova.set(chave, valor);
    else nova.delete(chave);
  }
  nova.delete('page');
  const texto = nova.toString();
  return texto ? `?${texto}` : '';
}

export function chaveComunicacoes(pagina: number, filtros: Filtros = {}) {
  return ['comunicacoes', { page: pagina, ...filtros }] as const;
}

export async function buscarComunicacoes(
  pagina: number,
  filtros: Filtros = {},
  signal?: AbortSignal,
): Promise<PaginaComunicacoes> {
  const parametros = new URLSearchParams({ page: String(pagina) });
  for (const chave of CHAVES_FILTRO) {
    const valor = filtros[chave];
    if (valor) parametros.set(chave, valor);
  }
  const resposta = await requisitar<PaginaComunicacoes>(
    `comunicacoes?${parametros}`,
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

export function dataParaIso(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mes}-${dia}`;
}

export function isoParaData(iso: string): Date {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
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
