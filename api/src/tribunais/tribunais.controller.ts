import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ESQUEMA_BEARER } from '../app.setup';
import { ErroResponse, EXEMPLO_401_TOKEN } from '../comum/erro.response';
import { TribunalDto, TribunaisService } from './tribunais.service';

@ApiTags('Tribunais')
@ApiBearerAuth(ESQUEMA_BEARER)
@Controller('tribunais')
export class TribunaisController {
  constructor(private readonly tribunais: TribunaisService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar tribunais',
    description:
      'Devolve todos os tribunais com sigla e nome, ordenados por sigla. Alimenta o filtro de tribunal.',
  })
  @ApiOkResponse({ description: 'Lista de tribunais.', type: [TribunalDto] })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ErroResponse,
    example: EXEMPLO_401_TOKEN,
  })
  listar(): Promise<TribunalDto[]> {
    return this.tribunais.listar();
  }
}
