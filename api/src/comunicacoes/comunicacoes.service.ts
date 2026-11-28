import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parseDataIso } from '../database/importacao';
import { PrismaService } from '../prisma/prisma.service';
import { ListarComunicacoesQuery } from './dto/listar-comunicacoes.query';

export interface ComunicacaoItemDto {
  id: number;
  dataDisponibilizacao: string;
  tipoComunicacao: string;
  nomeOrgao: string;
  texto: string;
  siglaTribunal: string;
  processo: { numero: string; numeroMascara: string; classe: string };
  destinatarios: { nome: string; polo: string }[];
  advogados: { nome: string; numeroOab: string; ufOab: string }[];
}

export interface PaginaComunicacoesDto {
  items: ComunicacaoItemDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const SELECT_ITEM = {
  id: true,
  dataDisponibilizacao: true,
  tipoComunicacao: true,
  nomeOrgao: true,
  texto: true,
  siglaTribunal: true,
  processo: { select: { numero: true, numeroMascara: true, classe: true } },
  destinatarios: {
    select: { nome: true, polo: true },
    orderBy: { ordem: 'asc' },
  },
  advogados: {
    select: { nome: true, numeroOab: true, ufOab: true },
    orderBy: { ordem: 'asc' },
  },
} satisfies Prisma.ComunicacaoSelect;

type ComunicacaoSelecionada = Prisma.ComunicacaoGetPayload<{
  select: typeof SELECT_ITEM;
}>;

const ORDEM: Prisma.ComunicacaoOrderByWithRelationInput[] = [
  { dataDisponibilizacao: 'desc' },
  { id: 'desc' },
];

@Injectable()
export class ComunicacoesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(query: ListarComunicacoesQuery): Promise<PaginaComunicacoesDto> {
    const { page, pageSize } = query;
    const skip = (page - 1) * pageSize;
    const where = montarFiltro(query);

    const [total, linhas] = await this.prisma.$transaction(
      async (tx) => {
        const total = await tx.comunicacao.count({ where });

        if (skip >= total) return [total, []] as const;

        const linhas = await tx.comunicacao.findMany({
          where,
          select: SELECT_ITEM,
          orderBy: ORDEM,
          skip,
          take: pageSize,
        });
        return [total, linhas] as const;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

    return {
      items: linhas.map(paraItem),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  }
}

function montarFiltro(
  query: ListarComunicacoesQuery,
): Prisma.ComunicacaoWhereInput {
  const where: Prisma.ComunicacaoWhereInput = {};
  if (query.numeroProcesso !== undefined) {
    where.processoNumero = query.numeroProcesso;
  }
  if (query.tribunal !== undefined) {
    where.siglaTribunal = query.tribunal;
  }
  const inicio = parseDataIso(query.dataInicio);
  const fim = parseDataIso(query.dataFim);
  if (inicio !== null || fim !== null) {
    where.dataDisponibilizacao = {
      ...(inicio !== null && { gte: inicio }),
      ...(fim !== null && { lte: fim }),
    };
  }
  return where;
}

function paraItem(c: ComunicacaoSelecionada): ComunicacaoItemDto {
  return {
    id: c.id,
    dataDisponibilizacao: c.dataDisponibilizacao.toISOString().slice(0, 10),
    tipoComunicacao: c.tipoComunicacao,
    nomeOrgao: c.nomeOrgao,
    texto: c.texto,
    siglaTribunal: c.siglaTribunal,
    processo: c.processo,
    destinatarios: c.destinatarios,
    advogados: c.advogados,
  };
}
