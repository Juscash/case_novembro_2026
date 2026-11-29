import { Module } from '@nestjs/common';
import { ComunicacoesController } from './comunicacoes.controller';
import { ComunicacoesService } from './comunicacoes.service';

@Module({
  controllers: [ComunicacoesController],
  providers: [ComunicacoesService],
})
export class ComunicacoesModule {}
