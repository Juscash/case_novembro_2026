import { Controller, Get, Query } from '@nestjs/common';
import {
  ComunicacoesService,
  PaginaComunicacoesDto,
} from './comunicacoes.service';
import { ListarComunicacoesQuery } from './dto/listar-comunicacoes.query';

@Controller('comunicacoes')
export class ComunicacoesController {
  constructor(private readonly comunicacoes: ComunicacoesService) {}

  @Get()
  listar(
    @Query() query: ListarComunicacoesQuery,
  ): Promise<PaginaComunicacoesDto> {
    return this.comunicacoes.listar(query);
  }
}
