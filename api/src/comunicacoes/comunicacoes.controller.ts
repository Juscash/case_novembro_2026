import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ESQUEMA_BEARER } from '../app.setup';
import {
  ErroResponse,
  EXEMPLO_401_TOKEN,
  exemploErro,
} from '../comum/erro.response';
import {
  ComunicacoesService,
  PaginaComunicacoesDto,
} from './comunicacoes.service';
import { PAGE_SIZE_MAXIMO } from '../comum/paginacao.query';
import { ListarComunicacoesQuery } from './dto/listar-comunicacoes.query';

@ApiTags('Comunicações')
@ApiBearerAuth(ESQUEMA_BEARER)
@Controller('comunicacoes')
export class ComunicacoesController {
  constructor(private readonly comunicacoes: ComunicacoesService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar comunicações',
    description:
      'Lista paginada das comunicações, da mais recente para a mais antiga (desempate por id decrescente). ' +
      'Os filtros são opcionais e combinam por E lógico: número do processo, tribunal e período inclusivo ' +
      '(dataInicio e dataFim). Sem page e pageSize, devolve a página 1 com 10 itens. ' +
      'Parâmetros desconhecidos → 400.',
  })
  @ApiOkResponse({
    description: 'Página de comunicações.',
    type: PaginaComunicacoesDto,
  })
  @ApiBadRequestResponse({
    description:
      'Parâmetro inválido: paginação fora das regras, número CNJ parcial, sigla mal formada, data fora do formato YYYY-MM-DD, dataInicio posterior a dataFim ou parâmetro desconhecido.',
    type: ErroResponse,
    example: exemploErro(400, 'Bad Request', [
      `pageSize deve ser no máximo ${PAGE_SIZE_MAXIMO}.`,
    ]),
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ErroResponse,
    example: EXEMPLO_401_TOKEN,
  })
  listar(
    @Query() query: ListarComunicacoesQuery,
  ): Promise<PaginaComunicacoesDto> {
    return this.comunicacoes.listar(query);
  }
}
