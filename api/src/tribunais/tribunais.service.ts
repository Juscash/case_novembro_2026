import { Injectable } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

export class TribunalDto {
  @ApiProperty({ description: 'Sigla do tribunal.', example: 'TJMS' })
  sigla!: string;

  @ApiProperty({
    description: 'Nome do tribunal.',
    example: 'Tribunal de Justiça de Mato Grosso do Sul',
  })
  nome!: string;
}

@Injectable()
export class TribunaisService {
  constructor(private readonly prisma: PrismaService) {}

  listar(): Promise<TribunalDto[]> {
    return this.prisma.tribunal.findMany({
      select: { sigla: true, nome: true },
      orderBy: { sigla: 'asc' },
    });
  }
}
