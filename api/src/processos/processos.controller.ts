import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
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
import { mensagemCnjInvalido } from '../comum/numero-cnj';
import { PaginacaoQuery } from '../comum/paginacao.query';
import { DetalheProcessoParams } from './dto/detalhe-processo.params';
import { DetalheProcessoDto, ProcessosService } from './processos.service';

@ApiTags('Processos')
@ApiBearerAuth(ESQUEMA_BEARER)
@Controller('processos')
export class ProcessosController {
  constructor(private readonly processos: ProcessosService) {}

  @Get(':numero')
  @ApiOperation({
    summary: 'Detalhar processo',
    description:
      'Cabeçalho do processo (número, classe, tribunal, destinatários, total de movimentações e indicador de trânsito em julgado) ' +
      'e a página das movimentações, da mais recente para a mais antiga. O cabeçalho considera o processo completo, ' +
      'independentemente da página.',
  })
  @ApiOkResponse({
    description: 'Detalhe do processo.',
    type: DetalheProcessoDto,
  })
  @ApiBadRequestResponse({
    description:
      'Número CNJ em formato inválido, paginação fora das regras ou parâmetro desconhecido.',
    type: ErroResponse,
    example: exemploErro(400, 'Bad Request', [mensagemCnjInvalido('numero')]),
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ErroResponse,
    example: EXEMPLO_401_TOKEN,
  })
  @ApiNotFoundResponse({
    description: 'Processo não encontrado.',
    type: ErroResponse,
    example: exemploErro(404, 'Not Found', 'Processo não encontrado.'),
  })
  detalhar(
    @Param() params: DetalheProcessoParams,
    @Query() query: PaginacaoQuery,
  ): Promise<DetalheProcessoDto> {
    return this.processos.detalhar(params.numero, query);
  }
}
