import { Injectable, NotFoundException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PaginacaoQuery } from '../comum/paginacao.query';
import {
  ComunicacaoSemProcessoDto,
  DestinatarioDto,
  ORDEM,
  paraItemSemProcesso,
  SELECT_ITEM_SEM_PROCESSO,
} from '../comunicacoes/comunicacoes.service';
import { PrismaService } from '../prisma/prisma.service';
import { TribunalDto } from '../tribunais/tribunais.service';
import { contemTransitoEmJulgado } from './transito-em-julgado';

export class MovimentacaoDto extends ComunicacaoSemProcessoDto {
  @ApiProperty({
    description:
      'Indica se o texto desta movimentação contém "transitou em julgado".',
    example: false,
  })
  transitouEmJulgado!: boolean;
}

export class PaginaMovimentacoesDto {
  @ApiProperty({
    description: 'Movimentações da página, da mais recente para a mais antiga.',
    type: [MovimentacaoDto],
  })
  items!: MovimentacaoDto[];

  @ApiProperty({ description: 'Página atual.', type: 'integer', example: 1 })
  page!: number;

  @ApiProperty({
    description: 'Itens por página.',
    type: 'integer',
    example: 10,
  })
  pageSize!: number;

  @ApiProperty({
    description: 'Total de movimentações do processo.',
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

export class DetalheProcessoDto {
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

  @ApiProperty({ description: 'Tribunal do processo.', type: TribunalDto })
  tribunal!: TribunalDto;

  @ApiProperty({
    description:
      'Destinatários de todas as movimentações, sem repetição por nome, da movimentação mais recente para a mais antiga.',
    type: [DestinatarioDto],
  })
  destinatarios!: DestinatarioDto[];

  @ApiProperty({
    description: 'Quantidade total de movimentações (independe da página).',
    type: 'integer',
    example: 7,
  })
  totalMovimentacoes!: number;

  @ApiProperty({
    description:
      'Verdadeiro se alguma movimentação do processo transitou em julgado.',
    example: true,
  })
  transitouEmJulgado!: boolean;

  @ApiProperty({
    description: 'Página das movimentações do processo.',
    type: PaginaMovimentacoesDto,
  })
  movimentacoes!: PaginaMovimentacoesDto;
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
