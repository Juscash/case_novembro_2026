import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaginacaoQuery } from '../comum/paginacao.query';
import {
  ComunicacaoSemProcessoDto,
  ORDEM,
  paraItemSemProcesso,
  SELECT_ITEM_SEM_PROCESSO,
} from '../comunicacoes/comunicacoes.service';
import { PrismaService } from '../prisma/prisma.service';
import { contemTransitoEmJulgado } from './transito-em-julgado';

export interface MovimentacaoDto extends ComunicacaoSemProcessoDto {
  transitouEmJulgado: boolean;
}

export interface DetalheProcessoDto {
  numero: string;
  numeroMascara: string;
  classe: string;
  tribunal: { sigla: string; nome: string };
  destinatarios: { nome: string; polo: string }[];
  totalMovimentacoes: number;
  transitouEmJulgado: boolean;
  movimentacoes: {
    items: MovimentacaoDto[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

const SELECT_CABECALHO = {
  numero: true,
  numeroMascara: true,
  classe: true,
  tribunal: { select: { sigla: true, nome: true } },
  comunicacoes: {
    select: {
      texto: true,
      destinatarios: {
        select: { nome: true, polo: true },
        orderBy: { ordem: 'asc' },
      },
    },
    orderBy: ORDEM,
  },
} satisfies Prisma.ProcessoSelect;

@Injectable()
export class ProcessosService {
  constructor(private readonly prisma: PrismaService) {}

  async detalhar(
    numero: string,
    { page, pageSize }: PaginacaoQuery,
  ): Promise<DetalheProcessoDto> {
    const skip = (page - 1) * pageSize;

    const resultado = await this.prisma.$transaction(
      async (tx) => {
        const processo = await tx.processo.findUnique({
          where: { numero },
          select: SELECT_CABECALHO,
        });
        if (processo === null) return null;

        const total = processo.comunicacoes.length;
        const linhas =
          skip >= total
            ? []
            : await tx.comunicacao.findMany({
                where: { processoNumero: numero },
                select: SELECT_ITEM_SEM_PROCESSO,
                orderBy: ORDEM,
                skip,
                take: pageSize,
              });
        return { processo, linhas, total };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

    if (resultado === null) {
      throw new NotFoundException('Processo não encontrado.');
    }

    const { processo, linhas, total } = resultado;

    return {
      numero: processo.numero,
      numeroMascara: processo.numeroMascara,
      classe: processo.classe,
      tribunal: processo.tribunal,
      destinatarios: unirDestinatarios(processo.comunicacoes),
      totalMovimentacoes: total,
      transitouEmJulgado: processo.comunicacoes.some((c) =>
        contemTransitoEmJulgado(c.texto),
      ),
      movimentacoes: {
        items: linhas.map((c) => ({
          ...paraItemSemProcesso(c),
          transitouEmJulgado: contemTransitoEmJulgado(c.texto),
        })),
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }
}

function unirDestinatarios(
  comunicacoes: { destinatarios: { nome: string; polo: string }[] }[],
): { nome: string; polo: string }[] {
  const porNome = new Map<string, { nome: string; polo: string }>();
  for (const c of comunicacoes) {
    for (const d of c.destinatarios) {
      if (!porNome.has(d.nome)) porNome.set(d.nome, d);
    }
  }
  return [...porNome.values()];
}
