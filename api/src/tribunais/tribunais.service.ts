import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface TribunalDto {
  sigla: string;
  nome: string;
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
