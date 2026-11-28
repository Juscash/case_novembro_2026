import { Controller, Get } from '@nestjs/common';
import { TribunalDto, TribunaisService } from './tribunais.service';

@Controller('tribunais')
export class TribunaisController {
  constructor(private readonly tribunais: TribunaisService) {}

  @Get()
  listar(): Promise<TribunalDto[]> {
    return this.tribunais.listar();
  }
}
