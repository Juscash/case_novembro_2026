import { Controller, Get, Param, Query } from '@nestjs/common';
import { PaginacaoQuery } from '../comum/paginacao.query';
import { DetalheProcessoParams } from './dto/detalhe-processo.params';
import { DetalheProcessoDto, ProcessosService } from './processos.service';

@Controller('processos')
export class ProcessosController {
  constructor(private readonly processos: ProcessosService) {}

  @Get(':numero')
  detalhar(
    @Param() params: DetalheProcessoParams,
    @Query() query: PaginacaoQuery,
  ): Promise<DetalheProcessoDto> {
    return this.processos.detalhar(params.numero, query);
  }
}
