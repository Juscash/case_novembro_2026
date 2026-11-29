import { Injectable } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { parseDataIso } from '../database/importacao';
import { PrismaService } from '../prisma/prisma.service';
import { ListarComunicacoesQuery } from './dto/listar-comunicacoes.query';

export class ProcessoResumoDto {
  @ApiProperty({
    description: 'Número CNJ com 20 dígitos, sem máscara.',
    example: '54490243320218120119',
  })
  numero!: string;

  @ApiProperty({
    description: 'Número CNJ com máscara.',
    example: '5449024-33.2021.8.12.0119',
  })
  numeroMascara!: string;

  @ApiProperty({
    description: 'Classe processual.',
    example: 'Cumprimento de sentença contra a Fazenda Pública',
  })
  classe!: string;
}

export class DestinatarioDto {
  @ApiProperty({
    description: 'Nome do destinatário.',
    example: 'Gustavo Ribeiro',
  })
  nome!: string;

  @ApiProperty({
    description: 'Polo do destinatário: A (ativo) ou P (passivo).',
    enum: ['A', 'P'],
    example: 'P',
  })
  polo!: string;
}

export class AdvogadoDto {
  @ApiProperty({ description: 'Nome do advogado.', example: 'Lavínia Barbosa' })
  nome!: string;

  @ApiProperty({
    description: 'Número de inscrição na OAB.',
    example: '433565',
  })
  numeroOab!: string;

  @ApiProperty({ description: 'UF da inscrição na OAB.', example: 'RJ' })
  ufOab!: string;
}

export class ComunicacaoSemProcessoDto {
  @ApiProperty({
    description: 'Identificador da comunicação.',
    type: 'integer',
    example: 418230064,
  })
  id!: number;

  @ApiProperty({
    description: 'Data de disponibilização (YYYY-MM-DD, sem hora).',
    format: 'date',
    example: '2025-06-10',
  })
  dataDisponibilizacao!: string;

  @ApiProperty({ description: 'Tipo da comunicação.', example: 'Citação' })
  tipoComunicacao!: string;

  @ApiProperty({
    description: 'Órgão julgador.',
    example: '11ª Vara - Comarca de Campo Grande',
  })
  nomeOrgao!: string;

  @ApiProperty({
    description: 'Texto integral da comunicação.',
    example:
      'Cite-se a parte ré para, querendo, apresentar contestação no prazo legal...',
  })
  texto!: string;

  @ApiProperty({ description: 'Sigla do tribunal.', example: 'TJMS' })
  siglaTribunal!: string;

  @ApiProperty({
    description: 'Destinatários, na ordem da comunicação.',
    type: [DestinatarioDto],
  })
  destinatarios!: DestinatarioDto[];

  @ApiProperty({
    description: 'Advogados, na ordem da comunicação.',
    type: [AdvogadoDto],
  })
  advogados!: AdvogadoDto[];
}

export class ComunicacaoItemDto extends ComunicacaoSemProcessoDto {
  @ApiProperty({
    description: 'Processo da comunicação.',
    type: ProcessoResumoDto,
  })
  processo!: ProcessoResumoDto;
}

export class PaginaComunicacoesDto {
  @ApiProperty({
    description: 'Comunicações da página, da mais recente para a mais antiga.',
    type: [ComunicacaoItemDto],
  })
  items!: ComunicacaoItemDto[];

  @ApiProperty({ description: 'Página atual.', type: 'integer', example: 1 })
  page!: number;

  @ApiProperty({
    description: 'Itens por página.',
    type: 'integer',
    example: 10,
  })
  pageSize!: number;

  @ApiProperty({
    description: 'Total de itens com os filtros aplicados.',
    type: 'integer',
    example: 7,
  })
  total!: number;

  @ApiProperty({
    description: 'Total de páginas.',
    type: 'integer',
    example: 1,
  })
  totalPages!: number;
}

export const SELECT_ITEM_SEM_PROCESSO = {
  id: true,
  dataDisponibilizacao: true,
  tipoComunicacao: true,
  nomeOrgao: true,
  texto: true,
  siglaTribunal: true,
  destinatarios: {
    select: { nome: true, polo: true },
    orderBy: { ordem: 'asc' },
  },
  advogados: {
    select: { nome: true, numeroOab: true, ufOab: true },
    orderBy: { ordem: 'asc' },
  },
} satisfies Prisma.ComunicacaoSelect;

const SELECT_ITEM = {
  ...SELECT_ITEM_SEM_PROCESSO,
  processo: { select: { numero: true, numeroMascara: true, classe: true } },
} satisfies Prisma.ComunicacaoSelect;

type ComunicacaoSemProcessoSelecionada = Prisma.ComunicacaoGetPayload<{
  select: typeof SELECT_ITEM_SEM_PROCESSO;
}>;

type ComunicacaoSelecionada = Prisma.ComunicacaoGetPayload<{
  select: typeof SELECT_ITEM;
}>;

export const ORDEM: Prisma.ComunicacaoOrderByWithRelationInput[] = [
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

export function paraItemSemProcesso(
  c: ComunicacaoSemProcessoSelecionada,
): ComunicacaoSemProcessoDto {
  return {
    id: c.id,
    dataDisponibilizacao: c.dataDisponibilizacao.toISOString().slice(0, 10),
    tipoComunicacao: c.tipoComunicacao,
    nomeOrgao: c.nomeOrgao,
    texto: c.texto,
    siglaTribunal: c.siglaTribunal,
    destinatarios: c.destinatarios,
    advogados: c.advogados,
  };
}

function paraItem(c: ComunicacaoSelecionada): ComunicacaoItemDto {
  const { destinatarios, advogados, ...resto } = paraItemSemProcesso(c);
  return { ...resto, processo: c.processo, destinatarios, advogados };
}
